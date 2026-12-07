import { isPerson } from "@outlayr/money/account-kind";
import { deviceCalendar } from "@outlayr/money/calendar";
import { decimalsFor, isUsdValued } from "@outlayr/money/currency";
import { utcDateString } from "@outlayr/money/dates";
import { roundMoney } from "@outlayr/money/round";
import { legColumns } from "@outlayr/money/transfer-row";
import type { TransferInput } from "@outlayr/money/transfer-row";
import { uuidV5 } from "@outlayr/money/uuid5";
import { and, asc, eq, isNull } from "drizzle-orm";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { Database } from "@/db/client";
import { transfers } from "@/db/schema";
import { usdAtEntryRate } from "@/domain/fee-purchase";

import { getAccountById } from "./accounts-core";
import type { Account } from "./accounts-core";
import { Meta } from "./app-meta-core";
import { localRateLookup } from "./rates";
import { restoreStamp } from "./sync-engine-core";
import { getTransactionById } from "./transactions-core";

export interface ExpenseShare {
    /** In the entry's currency. */
    amount: number;
    personId: string;
}

export interface SavedExpenseShare extends ExpenseShare {
    transferId: string;
}

type ExpenseShareReason = "no-account" | "no-person" | "no-rate";

export class ExpenseSharesError extends Schema.TaggedError<ExpenseSharesError>()("ExpenseSharesError", {
    cause: Schema.optional(Schema.Defect()),
    operation: Schema.Literals(["write"]),
    reason: Schema.optional(Schema.Literals(["no-account", "no-person", "no-rate"])),
}) {
    override get message(): string {
        return this.reason === undefined ? `Expense shares ${this.operation} failed` : `Expense shares ${this.reason}`;
    }
}

const USD_DECIMALS = 6;

const LOAN_NAMESPACE = "0f4d7eb2-5c81-4a3d-9e64-b2a1c8f07935";

// Two devices splitting the same expense with the same person must write one loan, so its id comes from the pair.
const loanId = (entryId: string, personId: string): string => uuidV5(`${entryId}:${personId}`, LOAN_NAMESPACE);

const read = <A>(run: () => A) =>
    Effect.try({ catch: (cause) => new ExpenseSharesError({ cause, operation: "write" }), try: run });

const write = <A>(run: () => PromiseLike<A>) =>
    Effect.tryPromise({ catch: (cause) => new ExpenseSharesError({ cause, operation: "write" }), try: run });

const failure = (reason: ExpenseShareReason) => new ExpenseSharesError({ operation: "write", reason });

function liveLinkedLoans(db: Database, entryId: string) {
    return db
        .select()
        .from(transfers)
        .where(and(eq(transfers.splitForId, entryId), isNull(transfers.deletedAt)))
        .orderBy(asc(transfers.id))
        .all();
}

/** Synchronous, for a caller already inside the entry's own write. */
export function expenseSharesOf(db: Database, entryId: string): ExpenseShare[] {
    return liveLinkedLoans(db, entryId).map((row) => ({ amount: row.fromAmount, personId: row.toAccountId }));
}

const personLeg = Effect.fn("ExpenseShares.personLeg")(function* personLeg(
    db: Database,
    entry: { currency: string; date: Date },
    person: Account,
    amount: number,
    fromAmountUsd: number | null
) {
    if (person.currency === entry.currency) {
        return { exchangeRate: 1, exchangeRateType: null, toAmount: amount, toAmountUsd: fromAmountUsd };
    }
    if (fromAmountUsd === null) {
        return yield* failure("no-rate");
    }
    if (isUsdValued(person.currency)) {
        const toAmount = roundMoney(fromAmountUsd, decimalsFor(person.currency));
        return toAmount === 0
            ? yield* failure("no-rate")
            : { exchangeRate: toAmount / amount, exchangeRateType: "custom", toAmount, toAmountUsd: toAmount };
    }
    const day = utcDateString(entry.date.getTime());
    const rate = yield* localRateLookup(db)(person.currency, "official", day).pipe(
        Effect.mapError((cause) => new ExpenseSharesError({ cause, operation: "write" }))
    );
    if (rate === null) {
        return yield* failure("no-rate");
    }
    const toAmount = roundMoney(fromAmountUsd * rate.rate, decimalsFor(person.currency));
    return toAmount === 0
        ? yield* failure("no-rate")
        : {
              exchangeRate: toAmount / amount,
              exchangeRateType: "custom",
              toAmount,
              toAmountUsd: roundMoney(toAmount / rate.rate, USD_DECIMALS),
          };
});

function sameLeg(row: typeof transfers.$inferSelect, next: ReturnType<typeof legColumns>): boolean {
    return (
        row.date.getTime() === next.date.getTime() &&
        row.day.getTime() === next.day.getTime() &&
        row.month.getTime() === next.month.getTime() &&
        row.exchangeRate === next.exchangeRate &&
        row.exchangeRateType === next.exchangeRateType &&
        row.fromAccountId === next.fromAccountId &&
        row.fromAmount === next.fromAmount &&
        row.fromAmountUsd === next.fromAmountUsd &&
        row.fromCurrency === next.fromCurrency &&
        row.note === next.note &&
        row.toAccountId === next.toAccountId &&
        row.toAmount === next.toAmount &&
        row.toAmountUsd === next.toAmountUsd &&
        row.toCurrency === next.toCurrency
    );
}

/**
 * Writes the loans behind a split entry. Statements only: the caller's transaction owns the rollback, since
 * `withTransactionAsync` does not nest.
 */
export const writeShares = Effect.fn("ExpenseShares.write")(function* writeShares(
    db: Database,
    entryId: string,
    shares: readonly ExpenseShare[]
) {
    const entry = yield* read(() => getTransactionById(db, entryId));
    if (entry === null || entry.deletedAt !== null) {
        return;
    }
    const current = yield* read(() => liveLinkedLoans(db, entryId));
    if (shares.length === 0) {
        if (current.length === 0) {
            return;
        }
        const now = yield* DateTime.nowAsDate;
        yield* write(() =>
            db
                .update(transfers)
                .set({ deletedAt: now, updatedAt: now })
                .where(and(eq(transfers.splitForId, entryId), isNull(transfers.deletedAt)))
        );
        return;
    }

    const { accountId } = entry;
    const account = accountId === null ? null : yield* read(() => getAccountById(db, accountId));
    if (account === null || isPerson(account)) {
        return yield* failure("no-account");
    }

    const entryCurrency = entry.currency ?? (yield* read(() => Meta.getSync(db, "currency")));
    const byPerson = new Map<string, (typeof transfers.$inferSelect)[]>();
    for (const row of current) {
        const rows = byPerson.get(row.toAccountId) ?? [];
        rows.push(row);
        byPerson.set(row.toAccountId, rows);
    }

    const now = yield* DateTime.nowAsDate;
    const wanted = new Map(shares.map((share) => [share.personId, share.amount]));

    for (const [personId, amount] of wanted) {
        const person = yield* read(() => getAccountById(db, personId));
        if (person === null || !isPerson(person)) {
            return yield* failure("no-person");
        }
        // The expense's own rate, so the loans and the share always add up to what it cost.
        const fromAmountUsd = usdAtEntryRate(entry, amount);
        const [kept] = byPerson.get(personId) ?? [];
        const moneyKept =
            kept !== undefined &&
            kept.toAccountId === personId &&
            kept.fromAmount === amount &&
            kept.fromCurrency === entryCurrency &&
            kept.toCurrency === person.currency &&
            kept.date.getTime() === entry.date.getTime() &&
            kept.fromAmountUsd === fromAmountUsd;
        // A rename must not reprice the loan, or a missing rate would stop it and a new rate would change what is owed.
        const leg = moneyKept
            ? {
                  exchangeRate: kept.exchangeRate,
                  exchangeRateType: kept.exchangeRateType,
                  toAmount: kept.toAmount,
                  toAmountUsd: kept.toAmountUsd,
              }
            : yield* personLeg(db, { currency: entryCurrency, date: entry.date }, person, amount, fromAmountUsd);
        const input: TransferInput = {
            date: entry.date,
            exchangeRate: leg.exchangeRate,
            exchangeRateType: leg.exchangeRateType,
            fromAccountId: account.id,
            fromAmount: amount,
            fromCurrency: entryCurrency,
            note: entry.note,
            splitForId: entryId,
            toAccountId: personId,
            toAmount: leg.toAmount,
            toCurrency: person.currency,
        };
        const next = legColumns(input, fromAmountUsd, leg.toAmountUsd, { calendar: deviceCalendar, now });
        if (kept === undefined) {
            const id = loanId(entryId, personId);
            const [retired] = yield* read(() =>
                db
                    .select({ deletedAt: transfers.deletedAt, restoredAt: transfers.restoredAt })
                    .from(transfers)
                    .where(eq(transfers.id, id))
                    .limit(1)
                    .all()
            );
            if (retired === undefined) {
                yield* write(() =>
                    db.insert(transfers).values({
                        ...next,
                        dateCreated: now,
                        deletedAt: null,
                        id,
                    })
                );
                continue;
            }
            yield* write(() =>
                db
                    .update(transfers)
                    .set({ ...next, deletedAt: null, restoredAt: restoreStamp(retired, now) })
                    .where(eq(transfers.id, id))
            );
            continue;
        }
        if (!sameLeg(kept, next)) {
            yield* write(() => db.update(transfers).set(next).where(eq(transfers.id, kept.id)));
        }
    }

    for (const row of current) {
        const [kept] = byPerson.get(row.toAccountId) ?? [];
        const gone = !wanted.has(row.toAccountId) || row.id !== kept?.id;
        if (gone) {
            yield* write(() =>
                db.update(transfers).set({ deletedAt: now, updatedAt: now }).where(eq(transfers.id, row.id))
            );
        }
    }
});
