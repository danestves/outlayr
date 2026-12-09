import { toAccountKind } from "@outlayr/money/account-kind";
import { frozenUsd } from "@outlayr/money/canonical-usd";
import { decimalsFor, isPickableCurrency } from "@outlayr/money/currency";
import { isoDay, zoneCalendar } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { roundMoney } from "@outlayr/money/round";
import { freezeTransfer, legColumns } from "@outlayr/money/transfer-row";
import * as Clock from "effect/Clock";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import type { AccountsDoc, TransfersDoc } from "./_generated/docs";
import { FunctionImpl } from "./_generated/server";
import { DatabaseReader, DatabaseWriter } from "./_generated/services";
import accountsTable from "./_generated/tables/accounts";
import transfersTable from "./_generated/tables/transfers";
import { scheduleBudgetAlertCheck } from "./lib/budgetAlerts";
import { scheduleCellRefresh } from "./lib/ledgerCells";
import { handleErrors, managementError, requirePro, writeRates } from "./lib/mcpManagement";
import { MAX_AMOUNT } from "./lib/sanitizeLimits";
import { seqCounter } from "./lib/syncGuards";
import { entryInstant, fold, keyedLocalId, MCP_DEVICE_ID } from "./mcpEntries";
import { zoneOffset } from "./mcpLedger.impl";
import spec from "./mcpManagement.spec";

const MAX_NAME_LENGTH = 120;

const accountRows = Effect.fn("McpAccounts.rows")(function* accountRows(userId: string) {
    const reader = yield* DatabaseReader;
    return yield* reader
        .table(accountsTable)
        .index("by_user_and_seq", (q) => q.eq("userId", userId))
        .collect();
});

const liveAccounts = (rows: readonly AccountsDoc[]) => rows.filter((row) => row.deletedAt === null);

const accountView = (row: AccountsDoc) => ({
    archived: (row.archivedAt ?? null) !== null,
    currency: row.currency,
    id: row.localId,
    initialBalance: row.initialBalance,
    kind: toAccountKind(row.kind),
    name: row.name,
    version: row.seq,
});

const createdAccountView = (row: AccountsDoc) => {
    const { archived: _archived, ...account } = accountView(row);
    return account;
};

function nameProblem(rows: readonly AccountsDoc[], id: string | null, name: string) {
    if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
        return `Account names must have 1 to ${MAX_NAME_LENGTH} characters.`;
    }
    if (rows.some((row) => row.localId !== id && row.name !== null && fold(row.name) === fold(name))) {
        return "An account with that name already exists.";
    }
    return null;
}

const positiveAmount = Effect.fn("McpAccounts.positiveAmount")(function* positiveAmount(
    amount: number,
    currency: string,
    label: string
) {
    if (!Number.isFinite(amount)) {
        return yield* managementError(`Use a finite ${label}.`);
    }
    const rounded = roundMoney(amount, decimalsFor(currency));
    if (rounded <= 0) {
        return yield* managementError(`The ${label} must be positive.`);
    }
    if (rounded > MAX_AMOUNT) {
        return yield* managementError(`The ${label} is too large.`);
    }
    return rounded;
});

const transferView = (row: TransfersDoc, offsetAt: OffsetAt) => ({
    amount: row.fromAmount,
    currency: row.fromCurrency,
    date: isoDay(row.date, offsetAt(row.date)),
    id: row.localId,
    note: row.note,
    toAmount: row.toAmount,
    toCurrency: row.toCurrency,
    version: row.seq,
});

function transferMatches(
    row: TransfersDoc,
    values: {
        fromAccountId: string;
        fromAmount: number;
        fromCurrency: string;
        toAccountId: string;
        toAmount: number;
        toCurrency: string;
    }
) {
    return (
        row.fromAccountId === values.fromAccountId &&
        row.toAccountId === values.toAccountId &&
        row.fromAmount === values.fromAmount &&
        row.toAmount === values.toAmount &&
        row.fromCurrency === values.fromCurrency &&
        row.toCurrency === values.toCurrency
    );
}

export const createAccount = FunctionImpl.make(spec, "createAccount", (args) =>
    Effect.gen(function* run() {
        const {
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const name = args.name.trim();
        const { kind } = args;
        const currency = args.currency.trim().toUpperCase();
        if (!isPickableCurrency(currency)) {
            return yield* managementError("Use an ISO 4217 currency code such as USD, or USDT or USDC.");
        }
        if (!Number.isFinite(args.initialBalance ?? 0)) {
            return yield* managementError("Use a finite opening balance.");
        }
        const initialBalance = roundMoney(args.initialBalance ?? 0, decimalsFor(currency));
        if (Math.abs(initialBalance) > MAX_AMOUNT) {
            return yield* managementError("The opening balance is too large.");
        }
        const localId = args.idempotencyKey
            ? yield* keyedLocalId(userId, args.idempotencyKey)
            : SecureRandom.uuidV4Unsafe();
        const rows = yield* accountRows(userId);
        const existing = rows.find((row) => row.localId === localId);
        if (existing) {
            if (existing.deletedAt !== null) {
                return yield* managementError("This account was deleted.");
            }
            if (
                existing.name !== name ||
                toAccountKind(existing.kind) !== kind ||
                existing.currency !== currency ||
                existing.initialBalance !== initialBalance
            ) {
                return yield* managementError("This idempotencyKey was already used for a different account.");
            }
            return createdAccountView(existing);
        }
        const live = liveAccounts(rows);
        const problem = nameProblem(live, null, name);
        if (problem !== null) {
            return yield* managementError(problem);
        }
        const now = yield* Clock.currentTimeMillis;
        const lookup = yield* writeRates();
        const opening = yield* frozenUsd(lookup, initialBalance, currency, DateTime.toDate(DateTime.makeUnsafe(now)));
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        yield* writer.table(accountsTable).insert({
            archivedAt: null,
            checkedAt: null,
            creditLimit: null,
            currency,
            customColor: null,
            dateCreated: now,
            deletedAt: null,
            deviceId: MCP_DEVICE_ID,
            emoji: null,
            icon: null,
            imageColor: null,
            imageKey: null,
            initialBalance,
            initialBalanceDate: now,
            initialBalanceUsd: opening.amountUsd,
            kind,
            localId,
            name,
            paymentDay: null,
            seq: counter.nextSeq,
            sortOrder: live.reduce((next, row) => Math.max(next, row.sortOrder + 1), 0),
            statementDay: null,
            updatedAt: now,
            userId,
        });
        yield* counter.advanceTo(counter.nextSeq + 1);
        return {
            currency,
            id: localId,
            initialBalance,
            kind,
            name,
            version: counter.nextSeq,
        };
    }).pipe(handleErrors, Effect.orDie)
);

export const updateAccount = FunctionImpl.make(spec, "updateAccount", (args) =>
    Effect.gen(function* run() {
        const {
            accountId,
            archived,
            expectedVersion,
            name: requestedName,
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const live = liveAccounts(yield* accountRows(userId));
        const row = live.find((item) => item.localId === accountId);
        if (!row) {
            return yield* managementError("Account not found.");
        }
        if (toAccountKind(row.kind) === "person") {
            return yield* managementError("Person accounts cannot be changed here.");
        }
        if (row.seq !== expectedVersion) {
            return yield* managementError("Account changed. Read its current version and try again.");
        }
        const name = requestedName === undefined ? row.name : requestedName.trim();
        const isArchived = archived === undefined ? (row.archivedAt ?? null) !== null : archived;
        if (name === row.name && isArchived === ((row.archivedAt ?? null) !== null)) {
            return accountView(row);
        }
        if (name !== row.name) {
            const problem = nameProblem(live, accountId, name);
            if (problem !== null) {
                return yield* managementError(problem);
            }
        }
        const now = yield* Clock.currentTimeMillis;
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        const change = {
            archivedAt: isArchived ? (row.archivedAt ?? now) : null,
            deviceId: MCP_DEVICE_ID,
            name,
            seq: counter.nextSeq,
            updatedAt: Math.max(now, row.updatedAt + 1),
        };
        yield* writer.table(accountsTable).patch(row._id, change);
        yield* counter.advanceTo(counter.nextSeq + 1);
        return accountView({ ...row, ...change });
    }).pipe(handleErrors, Effect.orDie)
);

export const logTransfer = FunctionImpl.make(spec, "logTransfer", (args) =>
    Effect.gen(function* run() {
        const {
            user: { userId },
        } = args;
        yield* requirePro(userId);
        const rows = yield* accountRows(userId);
        const live = liveAccounts(rows);
        const from = live.find((row) => row.localId === args.fromAccountId);
        const to = live.find((row) => row.localId === args.toAccountId);
        if (!from) {
            return yield* managementError("From account not found.");
        }
        if (!to) {
            return yield* managementError("To account not found.");
        }
        if ((from.archivedAt ?? null) !== null) {
            return yield* managementError(`${from.name} is archived. Unarchive it before transferring.`);
        }
        if ((to.archivedAt ?? null) !== null) {
            return yield* managementError(`${to.name} is archived. Unarchive it before transferring.`);
        }
        if (from.localId === to.localId) {
            return yield* managementError("Choose two different accounts for a transfer.");
        }
        const fromCurrency = from.currency;
        const toCurrency = to.currency;
        const crossed = fromCurrency !== toCurrency;
        const amount = yield* positiveAmount(args.amount, fromCurrency, "amount");
        let toAmount = amount;
        if (crossed) {
            if (args.toAmount === undefined) {
                return yield* managementError(
                    `toAmount is required because ${from.name} uses ${fromCurrency} and ${to.name} uses ${toCurrency}.`
                );
            }
            toAmount = yield* positiveAmount(args.toAmount, toCurrency, "toAmount");
        } else if (args.toAmount !== undefined && roundMoney(args.toAmount, decimalsFor(toCurrency)) !== amount) {
            return yield* managementError("Omit toAmount when both accounts use the same currency.");
        }
        const now = yield* Clock.currentTimeMillis;
        const offsetAt = yield* zoneOffset(userId, now);
        const date = yield* entryInstant(args.date, now, offsetAt);
        const note = args.note?.trim() ?? "";
        const localId = args.idempotencyKey
            ? yield* keyedLocalId(userId, args.idempotencyKey)
            : SecureRandom.uuidV4Unsafe();
        const logged = yield* (yield* DatabaseReader)
            .table(transfersTable)
            .get("by_user_and_localId", userId, localId)
            .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
        const values = {
            fromAccountId: args.fromAccountId,
            fromAmount: amount,
            fromCurrency,
            toAccountId: args.toAccountId,
            toAmount,
            toCurrency,
        };
        if (logged) {
            if (logged.deletedAt !== null) {
                return yield* managementError("The transfer saved with this idempotency key was deleted.");
            }
            if (!transferMatches(logged, values)) {
                return yield* managementError("This idempotencyKey was already used for a different transfer.");
            }
            return { ...transferView(logged, offsetAt), from: from.name, to: to.name };
        }
        const lookup = yield* writeRates();
        const input = {
            date: DateTime.toDate(DateTime.makeUnsafe(date)),
            exchangeRate: crossed ? toAmount / amount : 1,
            exchangeRateType: crossed ? "custom" : null,
            fees: {},
            fromAccountId: from.localId,
            fromAmount: amount,
            fromCurrency,
            note,
            toAccountId: to.localId,
            toAmount,
            toCurrency,
        };
        const { fromAmountUsd, toAmountUsd } = yield* freezeTransfer(lookup, input);
        const legs = legColumns(input, fromAmountUsd, toAmountUsd, {
            calendar: zoneCalendar(offsetAt),
            now: DateTime.toDate(DateTime.makeUnsafe(now)),
        });
        const counter = yield* seqCounter(userId);
        const writer = yield* DatabaseWriter;
        yield* writer.table(transfersTable).insert({
            ...legs,
            createdBy: userId,
            date,
            dateCreated: now,
            day: legs.day.getTime(),
            deletedAt: null,
            deviceId: MCP_DEVICE_ID,
            localId,
            month: legs.month.getTime(),
            seq: counter.nextSeq,
            updatedAt: now,
            userId,
        });
        yield* counter.advanceTo(counter.nextSeq + 1);
        yield* scheduleCellRefresh(userId, counter.cells, [date]);
        yield* scheduleBudgetAlertCheck(userId);
        return {
            amount,
            currency: fromCurrency,
            date: isoDay(date, offsetAt(date)),
            from: from.name,
            id: localId,
            note,
            to: to.name,
            toAmount,
            toCurrency,
            version: counter.nextSeq,
        };
    }).pipe(handleErrors, Effect.orDie)
);
