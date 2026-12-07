import { and, eq, isNull } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import { describe, expect, it, vi } from "vite-plus/test";

import type { Database } from "@/db/client";
import { accounts, exchangeRates, outbox, transactions, transfers } from "@/db/schema";
import { transactionalDatabase } from "@/db/test-database";
import { writeEntry } from "@/state/entry-commit";
import type { EntryDraft } from "@/state/entry-commit";

import { writeShares } from "./expense-shares-core";
import { getTransactionById } from "./transactions-core";

const AT = new Date(Date.UTC(2026, 10, 8, 12));
const DAY = "2026-11-08";

vi.mock("expo-notifications", () => ({}));

const DRAFT: EntryDraft = {
    accountId: "checking",
    amount: 20,
    categoryId: null,
    currency: "USD",
    date: AT,
    details: null,
    income: false,
    merchant: "Dinner",
    schedule: null,
};

async function ledger(): Promise<Database> {
    const db = transactionalDatabase();
    await db.insert(accounts).values([
        {
            currency: "USD",
            dateCreated: AT,
            id: "checking",
            initialBalanceDate: AT,
            name: "Checking",
            updatedAt: AT,
        },
        {
            currency: "USD",
            dateCreated: AT,
            id: "ana",
            initialBalanceDate: AT,
            kind: "person",
            name: "Ana",
            updatedAt: AT,
        },
        {
            currency: "USD",
            dateCreated: AT,
            id: "luis",
            initialBalanceDate: AT,
            kind: "person",
            name: "Luis",
            updatedAt: AT,
        },
        {
            currency: "EUR",
            dateCreated: AT,
            id: "euro",
            initialBalanceDate: AT,
            kind: "person",
            name: "Euro",
            updatedAt: AT,
        },
    ]);
    return db;
}

async function created(db: Database): Promise<string> {
    return Effect.runPromise(writeEntry<never>({ db, draft: DRAFT, source: "form" }));
}

function liveLoans(db: Database, entryId: string) {
    return db
        .select()
        .from(transfers)
        .where(and(eq(transfers.splitForId, entryId), isNull(transfers.deletedAt)));
}

describe("writeShares", () => {
    it("writes one loan per friend from the paying account", async () => {
        const db = await ledger();
        const id = await created(db);

        await Effect.runPromise(
            writeShares(db, id, [
                { amount: 20, personId: "ana" },
                { amount: 20, personId: "luis" },
            ])
        );

        const loans = await liveLoans(db, id);
        expect(loans).toHaveLength(2);
        expect(loans.find((loan) => loan.toAccountId === "ana")).toMatchObject({
            exchangeRate: 1,
            exchangeRateType: null,
            fromAccountId: "checking",
            fromAmount: 20,
            fromAmountUsd: 20,
            fromCurrency: "USD",
            note: "Dinner",
            splitForId: id,
            toAccountId: "ana",
            toAmount: 20,
            toAmountUsd: 20,
            toCurrency: "USD",
        });
    });

    it("edits an existing friend's loan in place", async () => {
        const db = await ledger();
        const id = await created(db);
        await Effect.runPromise(
            writeShares(db, id, [
                { amount: 20, personId: "ana" },
                { amount: 20, personId: "luis" },
            ])
        );
        const before = await liveLoans(db, id);
        const anaId = before.find((loan) => loan.toAccountId === "ana")?.id;

        await Effect.runPromise(
            writeShares(db, id, [
                { amount: 25, personId: "ana" },
                { amount: 20, personId: "luis" },
            ])
        );

        const after = await liveLoans(db, id);
        const ana = after.find((loan) => loan.toAccountId === "ana");
        expect(ana?.id).toBe(anaId);
        expect(ana).toMatchObject({ fromAmount: 25, fromAmountUsd: 25, toAmount: 25, toAmountUsd: 25 });
    });

    it("tombstones the loan of a friend no longer in the split", async () => {
        const db = await ledger();
        const id = await created(db);
        await Effect.runPromise(
            writeShares(db, id, [
                { amount: 20, personId: "ana" },
                { amount: 20, personId: "luis" },
            ])
        );

        await Effect.runPromise(writeShares(db, id, [{ amount: 20, personId: "ana" }]));

        const all = await db.select().from(transfers).where(eq(transfers.splitForId, id));
        expect(all.find((loan) => loan.toAccountId === "luis")?.deletedAt).not.toBeNull();
        expect(all.find((loan) => loan.toAccountId === "ana")?.deletedAt).toBeNull();
    });

    it("revives the same loan when a removed friend is added back", async () => {
        const db = await ledger();
        const id = await created(db);
        await Effect.runPromise(writeShares(db, id, [{ amount: 20, personId: "ana" }]));
        const [first] = await liveLoans(db, id);

        await Effect.runPromise(writeShares(db, id, []));
        const [tombstoned] = await db.select().from(transfers).where(eq(transfers.splitForId, id));
        await Effect.runPromise(writeShares(db, id, [{ amount: 20, personId: "ana" }]));

        const all = await db.select().from(transfers).where(eq(transfers.splitForId, id));
        expect(all).toHaveLength(1);
        expect(all[0]).toMatchObject({ deletedAt: null, id: first?.id, restoredAt: expect.any(Date) });
        expect(all[0]?.restoredAt?.getTime()).toBeGreaterThan(tombstoned?.deletedAt?.getTime() ?? 0);
    });

    it("mints the same loan id on two devices splitting the same expense", async () => {
        const first = await ledger();
        const second = await ledger();
        const id = await created(first);
        const [entry] = await first.select().from(transactions).where(eq(transactions.id, id));
        if (entry === undefined) {
            throw new Error("no entry");
        }
        await second.insert(transactions).values(entry);

        await Effect.runPromise(writeShares(first, id, [{ amount: 10, personId: "ana" }]));
        await Effect.runPromise(writeShares(second, id, [{ amount: 10, personId: "ana" }]));

        const [a] = await liveLoans(first, id);
        const [b] = await liveLoans(second, id);
        expect(a?.id).toBe(b?.id);
    });

    it("writes nothing when the same shares are saved again", async () => {
        const db = await ledger();
        const id = await created(db);
        const shares = [
            { amount: 20, personId: "ana" },
            { amount: 20, personId: "luis" },
        ];
        await Effect.runPromise(writeShares(db, id, shares));
        await db.delete(outbox);
        const before = await liveLoans(db, id);

        await Effect.runPromise(writeShares(db, id, shares));

        const after = await liveLoans(db, id);
        expect(after.map((loan) => [loan.id, loan.updatedAt.getTime()])).toStrictEqual(
            before.map((loan) => [loan.id, loan.updatedAt.getTime()])
        );
        await expect(db.select().from(outbox)).resolves.toStrictEqual([]);
    });

    it("values a cross-currency loan at the expense's own frozen rate", async () => {
        const db = await ledger();
        await db.insert(exchangeRates).values({
            date: DAY,
            fetchedAt: 0,
            quote: "VES",
            rate: 60,
            rateType: "official",
            source: "test",
        });
        await db.insert(transactions).values({
            accountId: "checking",
            amount: 20,
            amountUsd: 0.25,
            currency: "VES",
            date: AT,
            day: AT,
            exchangeRate: 80,
            exchangeRateType: "official",
            id: "dinner",
            income: false,
            month: AT,
            note: "Dinner",
            updatedAt: AT,
        });

        await Effect.runPromise(writeShares(db, "dinner", [{ amount: 40, personId: "ana" }]));

        const [loan] = await liveLoans(db, "dinner");
        expect(loan).toMatchObject({
            exchangeRate: 0.0125,
            exchangeRateType: "custom",
            fromAmount: 40,
            fromAmountUsd: 0.5,
            fromCurrency: "VES",
            toAmount: 0.5,
            toAmountUsd: 0.5,
            toCurrency: "USD",
        });
    });

    it("keeps a kept loan's stored leg through a rename, even without the rate", async () => {
        const db = await ledger();
        await db.insert(exchangeRates).values({
            date: DAY,
            fetchedAt: 0,
            quote: "EUR",
            rate: 0.9,
            rateType: "official",
            source: "test",
        });
        await db.insert(transactions).values({
            accountId: "checking",
            amount: 20,
            amountUsd: 0.25,
            currency: "VES",
            date: AT,
            day: AT,
            exchangeRate: 80,
            exchangeRateType: "official",
            id: "dinner",
            income: false,
            month: AT,
            note: "Dinner",
            updatedAt: AT,
        });
        await Effect.runPromise(writeShares(db, "dinner", [{ amount: 40, personId: "euro" }]));
        const [before] = await liveLoans(db, "dinner");

        await db.delete(exchangeRates);
        await db.update(transactions).set({ note: "Dinner with Ana", updatedAt: new Date() });

        const exit = await Effect.runPromiseExit(writeShares(db, "dinner", [{ amount: 40, personId: "euro" }]));

        expect(Exit.isSuccess(exit)).toBe(true);
        const [after] = await liveLoans(db, "dinner");
        expect(after).toMatchObject({
            exchangeRate: before?.exchangeRate,
            exchangeRateType: before?.exchangeRateType,
            fromAmount: 40,
            note: "Dinner with Ana",
            toAmount: before?.toAmount,
            toAmountUsd: before?.toAmountUsd,
        });
    });

    it("rolls the whole entry back when a loan has no rate", async () => {
        const db = await ledger();

        const exit = await Effect.runPromiseExit(
            writeEntry<never>({
                db,
                draft: { ...DRAFT, amount: 20, currency: "VES", date: AT },
                shares: [{ amount: 10, personId: "euro" }],
                source: "form",
            })
        );

        expect(Exit.isFailure(exit)).toBe(true);
        await expect(db.select().from(transactions)).resolves.toStrictEqual([]);
        await expect(db.select().from(transfers)).resolves.toStrictEqual([]);
    });

    it("charges a percent card fee on the whole amount paid", async () => {
        const db = await ledger();
        const id = await Effect.runPromise(
            writeEntry<never>({
                db,
                draft: {
                    ...DRAFT,
                    fee: () => ({ amount: null, categoryId: null, currency: "USD", note: "Card fee", rate: 0.03 }),
                },
                shares: [
                    { amount: 20, personId: "ana" },
                    { amount: 20, personId: "luis" },
                ],
                source: "form",
            })
        );
        const [fee] = await db.select().from(transactions).where(eq(transactions.feeForId, id));
        expect(fee?.amount).toBe(1.8);

        const initial = getTransactionById(db, id) ?? undefined;
        await Effect.runPromise(
            writeEntry<never>({
                db,
                draft: {
                    ...DRAFT,
                    fee: () => ({ amount: null, categoryId: null, currency: "USD", note: "Card fee", rate: 0.03 }),
                },
                initial,
                shares: [
                    { amount: 30, personId: "ana" },
                    { amount: 30, personId: "luis" },
                ],
                source: "form",
            })
        );
        const [repriced] = await db.select().from(transactions).where(eq(transactions.feeForId, id));
        expect(repriced?.amount).toBe(2.4);
    });

    it("reprices a percent card fee when everyone leaves the split and the total drops", async () => {
        const db = await ledger();
        const fee = () => ({ amount: null, categoryId: null, currency: "USD", note: "Card fee", rate: 0.03 });
        const id = await Effect.runPromise(
            writeEntry<never>({
                db,
                draft: { ...DRAFT, fee },
                shares: [{ amount: 40, personId: "ana" }],
                source: "form",
            })
        );
        const initial = getTransactionById(db, id) ?? undefined;

        await Effect.runPromise(
            writeEntry<never>({ db, draft: { ...DRAFT, fee }, initial, shares: [], source: "form" })
        );

        const [repriced] = await db.select().from(transactions).where(eq(transactions.feeForId, id));
        expect(repriced?.amount).toBe(0.6);
    });

    it("splits an old foreign purchase at its frozen rate once the quote is gone", async () => {
        const db = await ledger();
        await db.insert(exchangeRates).values({
            date: DAY,
            fetchedAt: 0,
            quote: "VES",
            rate: 80,
            rateType: "official",
            source: "test",
        });
        const draft: EntryDraft = {
            ...DRAFT,
            currency: "VES",
            fee: () => ({ amount: null, categoryId: null, currency: "USD", note: "Card fee", rate: 0.03 }),
        };
        const id = await Effect.runPromise(
            writeEntry<never>({ db, draft: { ...draft, amount: 8000 }, source: "form" })
        );
        await db.delete(exchangeRates);
        const initial = getTransactionById(db, id) ?? undefined;

        await Effect.runPromise(
            writeEntry<never>({
                db,
                draft: { ...draft, amount: 2000 },
                initial,
                shares: [{ amount: 6000, personId: "ana" }],
                source: "form",
            })
        );

        expect(getTransactionById(db, id)).toMatchObject({ amountUsd: 25, exchangeRate: 80 });
        const [fee] = await db.select().from(transactions).where(eq(transactions.feeForId, id));
        expect(fee?.amount).toBe(3);
        await expect(liveLoans(db, id)).resolves.toMatchObject([{ fromAmountUsd: 75, toAmount: 75 }]);
    });

    it("keeps the settled fee of a dollar purchase on a foreign card that is split later", async () => {
        const db = await ledger();
        await db.insert(exchangeRates).values({
            date: DAY,
            fetchedAt: 0,
            quote: "VES",
            rate: 80,
            rateType: "official",
            source: "test",
        });
        const draft: EntryDraft = {
            ...DRAFT,
            exchangeRate: null,
            exchangeRateType: null,
            fee: () => ({ amount: null, categoryId: null, currency: "VES", note: "Card fee", rate: 0.03 }),
        };
        const id = await Effect.runPromise(writeEntry<never>({ db, draft: { ...draft, amount: 60 }, source: "form" }));
        await db.delete(exchangeRates);
        const initial = getTransactionById(db, id) ?? undefined;

        await Effect.runPromise(
            writeEntry<never>({ db, draft, initial, shares: [{ amount: 40, personId: "ana" }], source: "form" })
        );

        const [fee] = await db.select().from(transactions).where(eq(transactions.feeForId, id));
        expect(fee?.amount).toBe(144);
    });
});
