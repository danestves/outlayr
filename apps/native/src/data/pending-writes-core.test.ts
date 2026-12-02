import { occurrenceId } from "@outlayr/money/occurrence";
import { eq, isNull, ne, sql } from "drizzle-orm";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import { afterEach, beforeEach, describe, expect, it, test, vi } from "vite-plus/test";

import type { Database } from "@/db/client";
import { accounts, categories, transactions } from "@/db/schema";
import { migratedDatabase, transactionalDatabase } from "@/db/test-database";
import { withAutologEntry } from "@/domain/autolog-cap";
import type { AutologUsage } from "@/domain/meta-values";
import { DEFAULT_CURRENCY } from "@/domain/money";
import type { ClaimedWrites, PendingWrite } from "@/lib/queue-file";

import { Meta } from "./app-meta-core";
import { readAutologWaiting, writeAutologAccess } from "./autolog-cap-core";
import { cardFeeFor } from "./card-fees-core";
import { inboundEntryId } from "./inbound-entry-id";
import { WALLET_DEDUPE_WINDOW_MS } from "./pending-write-decision";
import {
    appliedWriteIds,
    applyPendingWrites,
    closeDrains,
    dismissPendingWrite,
    drainPendingWrites,
    pendingWriteTxId,
    reopenDrains,
    restoreDismissedPurchase,
    settleHeldCaptures,
} from "./pending-writes-core";
import { backfillRecurring } from "./recurrence-backfill";
import { transactionsRepo } from "./transactions-core";
import { fileWaitingPurchases, pickCardAccount, takeRepriced } from "./wallet-state-core";

const makeDb = migratedDatabase;

const NOW = new Date("2026-03-04T09:00:00Z");
const PURCHASE = "wallet:expense:blue bottle:640";

async function seedCategories(db: Database): Promise<void> {
    await db.insert(categories).values([
        {
            id: "cat-expense",
            income: false,
            name: "Coffee",
            sortOrder: 0,
            updatedAt: NOW,
        },
        {
            id: "cat-income",
            income: true,
            name: "Salary",
            sortOrder: 0,
            updatedAt: NOW,
        },
    ]);
}

function walletWrite(id: string, overrides: Partial<PendingWrite> = {}): PendingWrite {
    return {
        amount: 6.4,
        amountText: "$6.40",
        category: null,
        date: NOW.getTime(),
        dedupeKey: PURCHASE,
        id,
        income: false,
        note: "Blue Bottle",
        ...overrides,
    };
}

function claiming(jobs: PendingWrite[], names: string[] = []): ClaimedWrites {
    return { jobs, names };
}

const HOUR = 60 * 60 * 1000;

async function seedAccounts(db: Database): Promise<void> {
    await db.insert(accounts).values([
        {
            currency: "MXN",
            dateCreated: NOW,
            id: "acc-chase",
            initialBalanceDate: NOW,
            name: "Chase Sapphire",
            updatedAt: NOW,
        },
        {
            currency: "EUR",
            dateCreated: NOW,
            id: "acc-n26",
            initialBalanceDate: NOW,
            name: "N26",
            updatedAt: NOW,
        },
    ]);
}

async function liveRows(db: Database) {
    return db.select({ id: transactions.id, note: transactions.note }).from(transactions);
}

/** {@link liveRows} without the tombstones, which is what the name suggests. */
async function undeleted(db: Database) {
    return db.select({ id: transactions.id }).from(transactions).where(isNull(transactions.deletedAt));
}

describe("applyPendingWrites", () => {
    let db: Database;

    beforeEach(async () => {
        db = makeDb();
        await seedCategories(db);
        // The baseline is someone who allowed the AI providers, so an unseen merchant waits on the lookup.
        await Effect.runPromise(Meta.set(db, "aiConsentV2", true));
    });

    it("counts the expenses Wallet and bank pushes logged on their own, not entries made on purpose or replays", async () => {
        const wallet = walletWrite("wallet-1");
        const push = walletWrite("push-1", {
            amount: 12,
            amountText: "$12.00",
            dedupeKey: "notification:expense:coffee lab",
            date: NOW.getTime() + HOUR,
            note: "Coffee Lab",
        });
        const shortcut = walletWrite("shortcut-1", { dedupeKey: null, note: "Kiosk" });
        const watch = walletWrite("watch-1", { categoryId: "cat-expense", dedupeKey: null, note: "Tea" });
        const salary = walletWrite("salary-1", {
            amount: 900,
            amountText: "$900.00",
            dedupeKey: "notification:income:acme",
            income: true,
            note: "Acme",
        });

        const first = await Effect.runPromise(applyPendingWrites(db, [wallet, push, shortcut, watch, salary], NOW));
        const replay = await Effect.runPromise(applyPendingWrites(db, [wallet, push], NOW));

        expect(first).toStrictEqual({ applied: 5, autologged: 2 });
        expect(replay).toStrictEqual({ applied: 0, autologged: 0 });
    });

    it("files a captured Wallet purchase under its capture id, where the server keeps the answer", async () => {
        const captured = walletWrite("tap", { captureId: "cap-1" });

        await Effect.runPromise(applyPendingWrites(db, [captured], NOW, undefined, undefined, new Set(["cap-1"])));

        const [row] = await db.select({ categoryId: transactions.categoryId, id: transactions.id }).from(transactions);
        expect(row).toStrictEqual({ categoryId: null, id: "cap-1" });
        await expect(Effect.runPromise(Meta.get(db, "enrichmentOutbox"))).resolves.toStrictEqual([]);
    });

    it("files an inbox row under one id on every device, and skips it once another device's copy synced in", async () => {
        const inbound = walletWrite("inbound:row-1", { category: "Food", dedupeKey: null, note: "Lunch" });

        await Effect.runPromise(applyPendingWrites(db, [inbound], NOW));
        const [filed] = await liveRows(db);
        expect(filed?.id).toBe(inboundEntryId("inbound:row-1"));

        // A second device has no ledger entry for the write, only the synced row, deleted there or not.
        await Effect.runPromise(Meta.set(db, "pendingWriteLedger", []));
        await db.update(transactions).set({ deletedAt: NOW });
        await Effect.runPromise(applyPendingWrites(db, [inbound], NOW));

        await expect(liveRows(db)).resolves.toHaveLength(1);
        await expect(undeleted(db)).resolves.toStrictEqual([]);
    });

    it("reads a notification job's amount and merchant, and files it by account", async () => {
        await seedAccounts(db);
        const job = walletWrite("push", {
            amount: 0,
            amountText: null,
            card: "Chase",
            dedupeKey: "notification:expense:x",
            note: "",
            text: "Purchase alert\nYou made a $12.40 purchase at STARBUCKS with your card ending in 4321.",
        });

        const { applied } = await Effect.runPromise(applyPendingWrites(db, [job], NOW));

        expect(applied).toBe(1);
        const [row] = await db
            .select({
                accountId: transactions.accountId,
                amount: transactions.amount,
                currency: transactions.currency,
                note: transactions.note,
            })
            .from(transactions);
        expect(row).toStrictEqual({ accountId: "acc-chase", amount: 12.4, currency: "USD", note: "STARBUCKS" });
    });

    it("lands nothing for a dismissed write while a sibling in the same batch still lands", async () => {
        const dropped = walletWrite("dismissed-1", {
            dedupeKey: "wallet:expense:dismissed:640",
            note: "Dropped",
        });
        const kept = walletWrite("kept-1", { dedupeKey: "wallet:expense:kept:640", note: "Kept" });

        dismissPendingWrite("dismissed-1");
        const { applied } = await Effect.runPromise(applyPendingWrites(db, [dropped, kept], NOW));

        expect(applied).toBe(1);
        await expect(liveRows(db)).resolves.toMatchObject([{ note: "Kept" }]);
    });

    it("keeps a dismissed purchase's sibling copy from landing too", async () => {
        const copy = walletWrite("twin-copy", { dedupeKey: "wallet:expense:twin:640", note: "Twin" });
        const dismissedCopy = walletWrite("twin-dismissed", {
            date: NOW.getTime() + 30_000,
            dedupeKey: "wallet:expense:twin:640",
            note: "Twin again",
        });

        dismissPendingWrite("twin-dismissed");
        const { applied } = await Effect.runPromise(applyPendingWrites(db, [copy, dismissedCopy], NOW));

        expect(applied).toBe(0);
        await expect(liveRows(db)).resolves.toStrictEqual([]);
    });

    it("restores a persisted purchase dismissal so a settlement from an earlier launch is not filed", async () => {
        const settlement = walletWrite("late-settlement", {
            dedupeKey: "wallet:expense:relaunch:640",
            note: "Relaunched",
        });
        restoreDismissedPurchase("wallet:expense:relaunch:640", NOW.getTime());

        const { applied } = await Effect.runPromise(applyPendingWrites(db, [settlement], NOW));

        expect(applied).toBe(0);
        await expect(undeleted(db)).resolves.toStrictEqual([]);
    });

    it("keeps every restored date for one purchase key, so the older day's settlement is not filed", async () => {
        const key = "wallet:expense:two-days:640";
        const older = walletWrite("older-day", { date: NOW.getTime() - 48 * HOUR, dedupeKey: key, note: "Older" });
        restoreDismissedPurchase(key, older.date);
        restoreDismissedPurchase(key, NOW.getTime());

        const { applied } = await Effect.runPromise(applyPendingWrites(db, [older], NOW));

        expect(applied).toBe(0);
        await expect(undeleted(db)).resolves.toStrictEqual([]);
    });

    it("drafts a debt from a push instead of filing it, once, and keeps a dismissed draft dismissed", async () => {
        const job = walletWrite("iou", {
            amount: 0,
            amountText: null,
            card: "Pago Móvil",
            dedupeKey: "notification:expense:juan",
            note: "",
            text: "Juan Pérez: me debes $30 de la pizza",
        });

        const first = await Effect.runPromise(applyPendingWrites(db, [job], NOW));
        await Effect.runPromise(applyPendingWrites(db, [job], NOW));
        const drafts = await Effect.runPromise(Meta.get(db, "notificationDebts"));
        await Effect.runPromise(Meta.set(db, "notificationDebts", []));
        await Effect.runPromise(applyPendingWrites(db, [job], NOW));
        const copy = { ...job, id: "iou-copy", text: "Juan Pérez: $30 de la pizza" };
        await Effect.runPromise(applyPendingWrites(db, [copy], NOW));

        expect(first).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(db.select().from(transactions)).resolves.toStrictEqual([]);
        expect(drafts).toStrictEqual([
            {
                amount: 30,
                amountText: "$30",
                counterparty: "Juan Pérez",
                currency: null,
                date: NOW.getTime(),
                id: "iou",
                installment: null,
                planId: null,
                source: "Pago Móvil",
                text: "Juan Pérez: me debes $30 de la pizza",
                verb: "borrowed",
            },
        ]);
        await expect(Effect.runPromise(Meta.get(db, "notificationDebts"))).resolves.toStrictEqual([]);
    });

    it("registers no logo candidate for a push filed under a placeholder name", async () => {
        const push = walletWrite("bare", {
            amount: 0,
            amountText: null,
            dedupeKey: "notification:expense:bare",
            note: "",
            text: "Your transaction was successful\nPayment of USD 9.99 approved on the card ending with 7909.",
        });

        await Effect.runPromise(applyPendingWrites(db, [push], NOW));

        await expect(liveRows(db)).resolves.toMatchObject([{ note: "Bank notification" }]);
        await expect(Effect.runPromise(Meta.get(db, "logoCandidates"))).resolves.toStrictEqual({});
    });

    it("marks the last entry as a push only when a notification logged it", async () => {
        const push = walletWrite("push", {
            amount: 0,
            amountText: null,
            dedupeKey: "notification:expense:x",
            note: "",
            text: "You paid $12.40 at STARBUCKS",
        });

        await Effect.runPromise(applyPendingWrites(db, [push], NOW));
        expect((await Effect.runPromise(Meta.get(db, "lastWalletEntry")))?.push).toBe(true);

        await Effect.runPromise(applyPendingWrites(db, [walletWrite("tap")], NOW));
        expect((await Effect.runPromise(Meta.get(db, "lastWalletEntry")))?.push).toBeUndefined();
    });

    it("folds the bank's push for a Wallet tap into the tap's row across currencies", async () => {
        await seedAccounts(db);
        const tap = walletWrite("tap", {
            amount: 22.6,
            amountText: "€22.60",
            card: "N26",
            dedupeKey: "wallet:expense:sumup *fantoni grazia:2260:n26",
            note: "SumUp *Fantoni Grazia",
        });
        const push = walletWrite("push", {
            amount: 0,
            amountText: null,
            card: "Payoneer",
            date: NOW.getTime() + 30_000,
            dedupeKey: "notification:expense:payoneer",
            note: "",
            text: "Card payment\nYou paid $24.10 at FANTONI GRAZIA, Florence",
        });

        await Effect.runPromise(applyPendingWrites(db, [tap, push], NOW));

        const rows = await db.select({ amount: transactions.amount, id: transactions.id }).from(transactions);
        expect(rows).toStrictEqual([{ amount: 22.6, id: rows[0]?.id }]);
        await expect(Effect.runPromise(pendingWriteTxId(db, "push"))).resolves.toBe(rows[0]?.id);
        expect((await Effect.runPromise(Meta.get(db, "walletCards"))).map((card) => card.text)).toContain("Payoneer");
    });

    it("gives the tap's row the account the bank push resolves", async () => {
        await seedAccounts(db);
        const push = walletWrite("push", {
            amount: 0,
            amountText: null,
            card: "N26",
            dedupeKey: "notification:expense:n26",
            note: "",
            text: "€6.40 at Blue Bottle",
        });

        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("tap", { amountText: "€6.40", card: "Visa 1234" }), push], NOW)
        );

        const rows = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(rows).toStrictEqual([{ accountId: "acc-n26" }]);
    });

    it("settles a subscription's occurrence instead of adding a twin, once", async () => {
        const push = (id: string) =>
            walletWrite(id, {
                amount: 0,
                amountText: null,
                dedupeKey: `notification:expense:${id}`,
                note: "",
                text: "Card payment\nPaid $9.99 to Netflix",
            });
        await db.insert(transactions).values({
            amount: 9.99,
            categoryId: "cat-expense",
            currency: DEFAULT_CURRENCY,
            date: new Date(NOW.getTime() + 2 * 24 * 60 * 60 * 1000),
            day: NOW,
            id: "sub-netflix",
            income: false,
            month: NOW,
            note: "Netflix",
            onceRecurring: true,
            recurringType: 1,
            updatedAt: NOW,
        });

        await Effect.runPromise(applyPendingWrites(db, [push("october")], NOW));

        await expect(liveRows(db)).resolves.toStrictEqual([{ id: "sub-netflix", note: "Netflix" }]);
        expect((await Effect.runPromise(Meta.get(db, "lastWalletEntry")))?.txId).toBe("sub-netflix");

        await Effect.runPromise(applyPendingWrites(db, [push("again")], NOW));

        await expect(liveRows(db)).resolves.toHaveLength(2);
    });

    it("writes the chain's next charge itself when the push lands before the sweep", async () => {
        await db.insert(transactions).values({
            amount: 9.99,
            categoryId: "cat-expense",
            currency: DEFAULT_CURRENCY,
            date: new Date("2026-02-04T09:00:00Z"),
            day: new Date("2026-02-04T09:00:00Z"),
            id: "sub-netflix",
            income: false,
            month: new Date("2026-02-01T09:00:00Z"),
            note: "Netflix",
            onceRecurring: true,
            recurringType: 3,
            updatedAt: NOW,
        });
        const job = walletWrite("march", {
            amount: 0,
            amountText: null,
            dedupeKey: "notification:expense:march",
            note: "",
            text: "Paid $12.99 to Netflix",
        });

        await Effect.runPromise(applyPendingWrites(db, [job], NOW));

        const rows = await db
            .select({ amount: transactions.amount, id: transactions.id, recurringType: transactions.recurringType })
            .from(transactions)
            .where(isNull(transactions.deletedAt));
        expect(rows).toHaveLength(2);
        const occurrence = rows.find((row) => row.id !== "sub-netflix");
        expect(occurrence).toMatchObject({ amount: 12.99, recurringType: 3 });
        expect((await Effect.runPromise(Meta.get(db, "lastWalletEntry")))?.txId).toBe(occurrence?.id);
    });

    it("dates a subscription's charge at its push, so it shows at once and the chain keeps the time", async () => {
        const written = new Date(2026, 2, 5, 12, 0);
        const charged = new Date(2026, 2, 4, 18, 42);
        await db.insert(transactions).values({
            amount: 9.99,
            categoryId: "cat-expense",
            currency: DEFAULT_CURRENCY,
            date: written,
            day: new Date(2026, 2, 5),
            id: "sub-netflix",
            income: false,
            month: new Date(2026, 2, 1),
            note: "Netflix",
            onceRecurring: true,
            recurringType: 3,
            updatedAt: NOW,
        });
        const job = walletWrite("march", {
            amount: 0,
            amountText: null,
            date: charged.getTime(),
            dedupeKey: "notification:expense:march",
            note: "",
            text: "Paid $9.99 to Netflix",
        });

        await Effect.runPromise(applyPendingWrites(db, [job], charged));
        await Effect.runPromise(backfillRecurring(db, "sub-netflix", new Date(2026, 3, 5, 8, 0)));

        const rows = await db
            .select({ date: transactions.date, id: transactions.id })
            .from(transactions)
            .orderBy(transactions.date);
        expect(rows).toStrictEqual([
            { date: charged, id: "sub-netflix" },
            { date: new Date(2026, 3, 5, 18, 42), id: occurrenceId("sub-netflix", new Date(2026, 3, 5, 18, 42)) },
        ]);
    });

    it("adopts a subscription's new price and remembers the change once", async () => {
        const raise = walletWrite("raise", {
            amount: 0,
            amountText: null,
            dedupeKey: "notification:expense:raise",
            note: "",
            text: "Paid $12.99 to Netflix",
        });
        await db.insert(transactions).values({
            amount: 9.99,
            categoryId: "cat-expense",
            currency: DEFAULT_CURRENCY,
            date: NOW,
            day: NOW,
            id: "sub-netflix",
            income: false,
            month: NOW,
            note: "Netflix",
            onceRecurring: true,
            recurringType: 1,
            updatedAt: NOW,
        });

        await Effect.runPromise(applyPendingWrites(db, [raise], NOW));

        const [row] = await db
            .select({ amount: transactions.amount, amountUsd: transactions.amountUsd })
            .from(transactions)
            .where(eq(transactions.id, "sub-netflix"));
        expect(row).toStrictEqual({ amount: 12.99, amountUsd: null });
        await expect(Effect.runPromise(takeRepriced(db))).resolves.toStrictEqual([
            { currency: DEFAULT_CURRENCY, from: 9.99, note: "Netflix", to: 12.99 },
        ]);
        await expect(Effect.runPromise(takeRepriced(db))).resolves.toStrictEqual([]);
    });

    it("keeps the last few notification texts, read or not, once per delivery", async () => {
        const push = (id: string, text: string, date = NOW.getTime()) =>
            walletWrite(id, {
                amount: 0,
                amountText: null,
                date,
                dedupeKey: `notification:expense:${id}`,
                note: "",
                text,
            });
        const jobs = [
            push("statement", "Your statement is ready"),
            push("coffee", "You spent $6.40 at Blue Bottle"),
            push("coffee-again", "You spent $6.40 at Blue Bottle"),
            ...Array.from({ length: 5 }, (_, index) =>
                push(`n${index}`, `You spent $${index + 1}.00 at Shop ${index}`)
            ),
        ];

        await Effect.runPromise(applyPendingWrites(db, jobs, NOW));

        const texts = await Effect.runPromise(Meta.get(db, "notificationTexts"));
        expect(texts).toHaveLength(5);
        expect(texts.map((entry) => entry.amountText)).toStrictEqual(["$1.00", "$2.00", "$3.00", "$4.00", "$5.00"]);
    });

    it("files nothing for a notification that names no amount, and records its text", async () => {
        const { applied } = await Effect.runPromise(
            applyPendingWrites(
                db,
                [walletWrite("statement", { amount: 0, note: "", text: "Your statement is ready" })],
                NOW
            )
        );

        expect(applied).toBe(0);
        await expect(liveRows(db)).resolves.toHaveLength(0);
        await expect(Effect.runPromise(Meta.get(db, "notificationTexts"))).resolves.toStrictEqual([
            { amountText: null, at: NOW.getTime(), text: "Your statement is ready" },
        ]);
    });

    it("keeps two purchases far apart that were queued while the app was closed", async () => {
        const evening = NOW.getTime() + WALLET_DEDUPE_WINDOW_MS * 50;

        const { applied } = await Effect.runPromise(
            applyPendingWrites(
                db,
                [walletWrite("morning"), walletWrite("evening", { date: evening })],
                new Date(evening + 1)
            )
        );

        expect(applied).toBe(2);
        await expect(liveRows(db)).resolves.toHaveLength(2);
    });

    it("does not re-commit a replayed queue file", async () => {
        const job = walletWrite("replayed", { dedupeKey: null });

        await Effect.runPromise(applyPendingWrites(db, [job], NOW));
        const { applied } = await Effect.runPromise(applyPendingWrites(db, [job], NOW));

        expect(applied).toBe(0);
        await expect(liveRows(db)).resolves.toHaveLength(1);
    });

    it("lets a purchase the user deleted be logged again", async () => {
        await Effect.runPromise(applyPendingWrites(db, [walletWrite("auth")], NOW));
        const [row] = await liveRows(db);
        if (row === undefined) {
            throw new Error("expected a transaction");
        }
        await Effect.runPromise(transactionsRepo.remove(db, row.id, NOW));

        const { applied } = await Effect.runPromise(applyPendingWrites(db, [walletWrite("again")], NOW));

        expect(applied).toBe(1);
        const live = await db.select({ id: transactions.id }).from(transactions).where(eq(transactions.deletedAt, NOW));
        expect(live).toHaveLength(1);
        await expect(liveRows(db)).resolves.toHaveLength(2);
    });

    it("files a merchant where it was filed last time", async () => {
        await db.insert(categories).values({
            id: "cat-eating-out",
            income: false,
            name: "Eating out",
            sortOrder: 1,
            updatedAt: NOW,
        });
        await db.insert(transactions).values({
            amount: 5,
            categoryId: "cat-eating-out",
            date: NOW,
            day: NOW,
            id: "old",
            income: false,
            month: NOW,
            note: "Blue Bottle",
            updatedAt: NOW,
        });

        await Effect.runPromise(applyPendingWrites(db, [walletWrite("a")], NOW));

        const [row] = await db
            .select({ categoryId: transactions.categoryId })
            .from(transactions)
            .where(ne(transactions.id, "old"));
        expect(row?.categoryId).toBe("cat-eating-out");
    });

    it("files a card's waiting and later purchases under the account picked for it", async () => {
        await seedAccounts(db);
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Binance Card", currency: "USD", dedupeKey: null })], NOW)
        );
        await Effect.runPromise(pickCardAccount(db, "Binance Card", "acc-n26"));
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("b", { card: "Binance Card", dedupeKey: null })], NOW)
        );

        const rows = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(rows.map((row) => String(row.accountId))).toStrictEqual(["acc-n26", "acc-n26"]);
    });

    it("keeps the account given by hand to a purchase that waited on its card", async () => {
        await seedAccounts(db);
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Binance Card", currency: "USD", dedupeKey: null })], NOW)
        );
        await db.update(transactions).set({ accountId: "acc-chase" });
        await Effect.runPromise(pickCardAccount(db, "Binance Card", "acc-n26"));

        const [row] = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(row?.accountId).toBe("acc-chase");
    });

    it("keeps a card's waiting purchases through a No account or gone-account pick", async () => {
        await seedAccounts(db);
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Binance Card", currency: "USD", dedupeKey: null })], NOW)
        );
        await Effect.runPromise(pickCardAccount(db, "Binance Card", "acc-deleted"));
        await Effect.runPromise(pickCardAccount(db, "Binance Card", null));
        await Effect.runPromise(pickCardAccount(db, "Binance Card", "acc-n26"));

        const [row] = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(row?.accountId).toBe("acc-n26");
    });

    it("files a card's waiting purchases once the card matches an account by name", async () => {
        await seedAccounts(db);
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Binance Card", currency: "USD", dedupeKey: null })], NOW)
        );
        await db.insert(accounts).values({
            currency: "USD",
            dateCreated: NOW,
            id: "acc-binance",
            initialBalanceDate: NOW,
            name: "Binance",
            updatedAt: NOW,
        });
        await Effect.runPromise(fileWaitingPurchases(db));

        const [row] = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(row?.accountId).toBe("acc-binance");
    });

    it("keeps a waiting purchase off a name-matched account in another currency", async () => {
        await seedAccounts(db);
        await db.insert(accounts).values(
            ["USD", "CAD"].map((currency) => ({
                currency,
                dateCreated: NOW,
                id: `acc-banorte-${currency}`,
                initialBalanceDate: NOW,
                name: `Banorte ${currency}`,
                updatedAt: NOW,
            }))
        );
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Banorte", currency: "MXN", dedupeKey: null })], NOW)
        );
        await db.update(accounts).set({ archivedAt: NOW }).where(eq(accounts.id, "acc-banorte-CAD"));
        await Effect.runPromise(fileWaitingPurchases(db));

        const [row] = await db.select({ accountId: transactions.accountId, id: transactions.id }).from(transactions);
        expect(row?.accountId).toBeNull();
        const cards = await Effect.runPromise(Meta.get(db, "walletCards"));
        expect(cards.find((card) => card.text === "Banorte")?.waiting).toStrictEqual([row?.id]);
    });

    it("leaves a waiting purchase that predates the account's opening balance", async () => {
        await seedAccounts(db);
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Binance Card", currency: "USD", dedupeKey: null })], NOW)
        );
        await db.insert(accounts).values({
            currency: "USD",
            dateCreated: NOW,
            id: "acc-binance",
            initialBalanceDate: new Date(NOW.getTime() + 60 * 60 * 1000),
            name: "Binance",
            updatedAt: NOW,
        });
        await Effect.runPromise(fileWaitingPurchases(db));

        const [row] = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(row?.accountId).toBeNull();
    });

    it("files a waiting purchase restored after its card got the account", async () => {
        await seedAccounts(db);
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Binance Card", currency: "USD", dedupeKey: null })], NOW)
        );
        const [queued] = await db.select({ id: transactions.id }).from(transactions);
        await Effect.runPromise(transactionsRepo.remove(db, queued?.id ?? ""));
        await Effect.runPromise(pickCardAccount(db, "Binance Card", "acc-n26"));
        await Effect.runPromise(transactionsRepo.restore(db, queued?.id ?? ""));
        await Effect.runPromise(fileWaitingPurchases(db));

        const [row] = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(row?.accountId).toBe("acc-n26");
    });

    it("does not stretch the dedupe window from a skipped duplicate", async () => {
        const minute = 60 * 1000;
        await Effect.runPromise(
            applyPendingWrites(
                db,
                [
                    walletWrite("a"),
                    walletWrite("b", { date: NOW.getTime() + 9 * minute }),
                    walletWrite("c", { date: NOW.getTime() + 18 * minute }),
                ],
                NOW
            )
        );

        await expect(db.select().from(transactions)).resolves.toHaveLength(2);
    });

    it("points a skipped duplicate's enqueue at the row its purchase landed in", async () => {
        await Effect.runPromise(applyPendingWrites(db, [walletWrite("a"), walletWrite("b")], NOW));

        const rows = await db.select({ id: transactions.id }).from(transactions);
        expect(rows).toHaveLength(1);
        await expect(Effect.runPromise(pendingWriteTxId(db, "b"))).resolves.toBe(rows[0]?.id);
    });

    it("leaves a card unattached when No account was picked over its name match", async () => {
        await seedAccounts(db);
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("a", { card: "Chase Sapphire", dedupeKey: null })], NOW)
        );
        await Effect.runPromise(pickCardAccount(db, "Chase Sapphire", null));
        await Effect.runPromise(
            applyPendingWrites(db, [walletWrite("b", { card: "Chase Sapphire", dedupeKey: null })], NOW)
        );

        const rows = await db.select({ accountId: transactions.accountId }).from(transactions);
        expect(rows.map((row) => String(row.accountId)).toSorted()).toStrictEqual(["acc-chase", "null"]);
    });

    it("leaves an unseen merchant's category to the merchant lookup", async () => {
        await Effect.runPromise(applyPendingWrites(db, [walletWrite("a")], NOW));

        const [row] = await db.select({ categoryId: transactions.categoryId, id: transactions.id }).from(transactions);
        expect(row?.categoryId).toBeNull();
        await expect(Effect.runPromise(Meta.get(db, "enrichmentOutbox"))).resolves.toStrictEqual([row?.id]);
    });

    it("files an unseen merchant under the first category until the AI providers are allowed", async () => {
        await Effect.runPromise(Meta.set(db, "aiConsentV2", false));

        await Effect.runPromise(applyPendingWrites(db, [walletWrite("a")], NOW));

        const [row] = await db.select({ categoryId: transactions.categoryId }).from(transactions);
        expect(row?.categoryId).toBe("cat-expense");
        await expect(Effect.runPromise(Meta.get(db, "enrichmentOutbox"))).resolves.toStrictEqual([]);
    });

    it("files an unseen merchant under the first category when lookups are off", async () => {
        await Effect.runPromise(Meta.set(db, "aiEnrichment", false));

        await Effect.runPromise(applyPendingWrites(db, [walletWrite("a")], NOW));

        const [row] = await db.select({ categoryId: transactions.categoryId }).from(transactions);
        expect(row?.categoryId).toBe("cat-expense");
        await expect(Effect.runPromise(Meta.get(db, "enrichmentOutbox"))).resolves.toStrictEqual([]);
    });

    it("does not re-write a replayed job again after the first replay landed", async () => {
        const job = walletWrite("j1");
        await Effect.runPromise(applyPendingWrites(db, [job], NOW));
        const [first] = await liveRows(db);

        await Effect.runPromise(transactionsRepo.remove(db, first?.id ?? "", NOW));
        const replay = new Date(NOW.getTime() + WALLET_DEDUPE_WINDOW_MS + 1);
        await Effect.runPromise(applyPendingWrites(db, [job], replay));
        await expect(undeleted(db)).resolves.toHaveLength(1);

        const later = new Date(replay.getTime() + WALLET_DEDUPE_WINDOW_MS + 1);
        await Effect.runPromise(applyPendingWrites(db, [job], later));
        await Effect.runPromise(applyPendingWrites(db, [job], new Date(later.getTime() + WALLET_DEDUPE_WINDOW_MS + 1)));

        await expect(undeleted(db)).resolves.toHaveLength(1);
    });
});

describe("drainPendingWrites", () => {
    let db: Database;

    beforeEach(async () => {
        db = makeDb();
        await seedCategories(db);
    });

    it("applies a job once when two drains overlap", async () => {
        const job = walletWrite("wallet-1");
        let released = 0;
        const claim = () => (released === 0 ? claiming([job], ["claimed-1.jsonl"]) : claiming([]));
        const release = () => {
            released += 1;
        };

        // Both catch-up paths at once: the effect body at mount, and the first AppState "active" just after.
        const [first, second] = await Promise.all([
            Effect.runPromise(drainPendingWrites(db, claim, release)),
            Effect.runPromise(drainPendingWrites(db, claim, release)),
        ]);

        await expect(db.select().from(transactions)).resolves.toHaveLength(1);
        expect(first).toStrictEqual({ applied: 1, autologged: 1 });
        expect(second).toStrictEqual(first);
        expect(released).toBe(1);
    });

    it("writes what the AI read from a push, and nothing for a push it reads as declined", async () => {
        const push = (id: string, text: string) =>
            walletWrite(id, { amount: 0, amountText: null, dedupeKey: `notification:expense:${id}`, note: "", text });
        const jobs = [
            push(
                "site",
                "Your transaction was successful\nPayment of USD 22.99 approved on the card ending with 7909."
            ),
            push("held", "Card alert\nA $40.00 charge at Hotel Sol could not be completed."),
        ];
        const claim = () => claiming(jobs, ["claimed-1.jsonl"]);
        const reader = () =>
            Effect.succeed(
                new Map([
                    [
                        "site",
                        {
                            amount: 22.99,
                            currency: "USD",
                            debt: null,
                            kind: "purchase" as const,
                            merchant: "SiteGround",
                        },
                    ],
                    [
                        "held",
                        { amount: 40, currency: "USD", debt: null, kind: "declined" as const, merchant: "Hotel Sol" },
                    ],
                ])
            );

        await Effect.runPromise(drainPendingWrites(db, claim, () => undefined, reader));

        await expect(
            db
                .select({ amount: transactions.amount, currency: transactions.currency, note: transactions.note })
                .from(transactions)
        ).resolves.toStrictEqual([{ amount: 22.99, currency: "USD", note: "SiteGround" }]);
    });

    it("runs another pass for a drain that arrives mid-pass", async () => {
        const claim = vi
            .fn<() => ClaimedWrites>()
            .mockReturnValueOnce(claiming([walletWrite("wallet-1")], ["a.jsonl"]))
            .mockReturnValueOnce(
                claiming([walletWrite("wallet-2", { dedupeKey: "wallet:expense:other:100" })], ["b.jsonl"])
            )
            .mockReturnValue(claiming([]));

        await Promise.all([
            Effect.runPromise(drainPendingWrites(db, claim, () => undefined)),
            Effect.runPromise(drainPendingWrites(db, claim, () => undefined)),
        ]);

        await expect(db.select().from(transactions)).resolves.toHaveLength(2);
    });

    it("drains again once the first pass has finished", async () => {
        const claim = vi
            .fn<() => ClaimedWrites>()
            .mockReturnValueOnce(claiming([walletWrite("wallet-1")], ["a.jsonl"]))
            .mockReturnValueOnce(
                claiming([walletWrite("wallet-2", { dedupeKey: "wallet:expense:other:100" })], ["b.jsonl"])
            );

        await Effect.runPromise(drainPendingWrites(db, claim, () => undefined));
        await Effect.runPromise(drainPendingWrites(db, claim, () => undefined));

        await expect(db.select().from(transactions)).resolves.toHaveLength(2);
    });

    it("runs its own claim instead of joining a pass that started first", async () => {
        const entered = Deferred.makeUnsafe<null>();
        const gate = Deferred.makeUnsafe<null>();
        const lenient = Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([walletWrite("wallet-1")], ["a.jsonl"]),
                () => undefined,
                () => Deferred.succeed(entered, null).pipe(Effect.andThen(Deferred.await(gate)), Effect.as(new Map()))
            )
        );
        await Effect.runPromise(Deferred.await(entered));

        const strict = vi.fn<() => ClaimedWrites>(() => {
            throw new Error("unreadable queue");
        });
        const own = Effect.runPromise(Effect.exit(drainPendingWrites(db, strict, () => undefined, undefined, "own")));
        await Effect.runPromise(Deferred.succeed(gate, null));

        expect(Exit.isFailure(await own)).toBe(true);
        expect(strict).toHaveBeenCalledOnce();
        await lenient;
    });
});

test("adds the card's usual fee to a foreign Wallet charge, inside the queue's own transaction", async () => {
    const db = transactionalDatabase();
    await seedCategories(db);
    await seedAccounts(db);
    await Effect.runPromise(
        transactionsRepo.create(db, {
            accountId: "acc-n26",
            amount: 10,
            categoryId: "cat-expense",
            currency: "USD",
            date: new Date("2026-03-01T09:00:00Z"),
            details: null,
            fee: { amount: null, categoryId: "cat-expense", currency: "EUR", note: "Fee · Grok", rate: 0.035 },
            income: false,
            note: "Grok",
        })
    );

    await Effect.runPromise(
        applyPendingWrites(db, [walletWrite("a", { amountText: "$6.40", card: "N26", currency: "USD" })], NOW)
    );

    const [charge] = await db.select().from(transactions).where(eq(transactions.note, "Blue Bottle"));
    expect(cardFeeFor(db, charge?.id ?? "")).toMatchObject({ currency: "EUR", feeRate: 0.035 });
});

test("adds the card's usual fee when a foreign charge that waited on its card gets the account", async () => {
    const db = transactionalDatabase();
    await seedCategories(db);
    await seedAccounts(db);
    await Effect.runPromise(
        transactionsRepo.create(db, {
            accountId: "acc-n26",
            amount: 10,
            categoryId: "cat-expense",
            currency: "USD",
            date: new Date("2026-03-01T09:00:00Z"),
            details: null,
            fee: { amount: null, categoryId: "cat-expense", currency: "EUR", note: "Fee · Grok", rate: 0.035 },
            income: false,
            note: "Grok",
        })
    );
    await Effect.runPromise(
        applyPendingWrites(db, [walletWrite("a", { amountText: "$6.40", card: "Work card", currency: "USD" })], NOW)
    );

    await Effect.runPromise(pickCardAccount(db, "Work card", "acc-n26"));

    const [charge] = await db.select().from(transactions).where(eq(transactions.note, "Blue Bottle"));
    expect(charge?.accountId).toBe("acc-n26");
    expect(cardFeeFor(db, charge?.id ?? "")).toMatchObject({ accountId: "acc-n26", currency: "EUR", feeRate: 0.035 });
});

test("keeps a fee typed on a waiting charge when its card gets the account", async () => {
    const db = transactionalDatabase();
    await seedCategories(db);
    await seedAccounts(db);
    await Effect.runPromise(
        transactionsRepo.create(db, {
            accountId: "acc-n26",
            amount: 10,
            categoryId: "cat-expense",
            currency: "USD",
            date: new Date("2026-03-01T09:00:00Z"),
            details: null,
            fee: { amount: null, categoryId: "cat-expense", currency: "EUR", note: "Fee · Grok", rate: 0.035 },
            income: false,
            note: "Grok",
        })
    );
    await Effect.runPromise(
        applyPendingWrites(db, [walletWrite("a", { amountText: "$6.40", card: "Work card", currency: "USD" })], NOW)
    );
    const [charge] = await db.select().from(transactions).where(eq(transactions.note, "Blue Bottle"));
    await db.insert(transactions).values({
        amount: 1.5,
        categoryId: "cat-expense",
        currency: "USD",
        date: NOW,
        day: charge?.day ?? NOW,
        feeForId: charge?.id ?? "",
        id: "typed-fee",
        income: false,
        month: charge?.month ?? NOW,
        note: "Fee · Blue Bottle",
        updatedAt: NOW,
    });

    await Effect.runPromise(pickCardAccount(db, "Work card", "acc-n26"));

    expect(cardFeeFor(db, charge?.id ?? "")).toMatchObject({ accountId: "acc-n26", amount: 1.5, id: "typed-fee" });
});

describe("appliedWriteIds", () => {
    it("lists only the writes applied since the given instant", async () => {
        const db = makeDb();
        await seedCategories(db);
        const watchWrite = (id: string, date: number): PendingWrite => ({
            amount: 4.5,
            category: "Coffee",
            categoryId: "cat-expense",
            date,
            id,
            income: false,
            note: "",
        });
        const later = new Date(NOW.getTime() + 2 * 86_400_000);

        await Effect.runPromise(applyPendingWrites(db, [watchWrite("old", NOW.getTime())], NOW));
        await Effect.runPromise(applyPendingWrites(db, [watchWrite("new", later.getTime())], later));

        await expect(Effect.runPromise(appliedWriteIds(db, later.getTime() - 86_400_000))).resolves.toStrictEqual([
            "new",
        ]);
    });
});

describe("the free auto-log cap", () => {
    let db: Database;

    const fullMonth = () => {
        let usage: AutologUsage = {};
        for (let entry = 0; entry < 30; entry += 1) {
            usage = withAutologEntry(usage, NOW.getTime(), "applied");
        }
        return usage;
    };

    const fare = (id: string, note: string, hoursLater: number) =>
        walletWrite(id, {
            date: NOW.getTime() + hoursLater * HOUR,
            dedupeKey: `wallet:expense:${note.toLowerCase()}:640`,
            note,
        });

    beforeEach(async () => {
        db = makeDb();
        reopenDrains();
        await seedCategories(db);
        await Effect.runPromise(writeAutologAccess(db, "free"));
        await Effect.runPromise(Meta.set(db, "autologUsage", fullMonth()));
    });

    it("holds a wallet entry over the cap whole, and still takes one the user made on purpose", async () => {
        const held = fare("w1", "Blue Bottle", 0);
        const shortcut = walletWrite("s1", { dedupeKey: null, note: "Kiosk" });

        await Effect.runPromise(applyPendingWrites(db, [held, shortcut], NOW));

        expect((await liveRows(db)).map((row) => row.note)).toStrictEqual(["Kiosk"]);
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toStrictEqual([held]);
    });

    it("holds a replayed entry once", async () => {
        const held = fare("w1", "Blue Bottle", 0);

        await Effect.runPromise(applyPendingWrites(db, [held], NOW));
        await Effect.runPromise(applyPendingWrites(db, [held], NOW));

        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toHaveLength(1);
    });

    it("holds a notification capture with the amount and merchant it parsed", async () => {
        const push = walletWrite("push", {
            amount: 0,
            amountText: null,
            dedupeKey: "notification:expense:starbucks",
            note: "",
            text: "Purchase alert\nYou made a $12.40 purchase at STARBUCKS with your card ending in 4321.",
        });

        await Effect.runPromise(applyPendingWrites(db, [push], NOW));

        const [held] = await Effect.runPromise(readAutologWaiting(db));
        expect(held).toMatchObject({ amount: 12.4, note: "STARBUCKS" });
    });

    it("does not file a held capture a claim replays after the hold committed", async () => {
        const held = fare("w1", "Blue Bottle", 0);
        await Effect.runPromise(applyPendingWrites(db, [held], NOW));
        await Effect.runPromise(writeAutologAccess(db, "open"));
        const release = vi.fn();

        const drained = await Effect.runPromise(
            drainPendingWrites(db, () => claiming([held], ["claimed-1.jsonl"]), release)
        );

        expect(drained).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toStrictEqual([held]);
        await expect(liveRows(db)).resolves.toStrictEqual([]);
        expect(release).toHaveBeenCalledOnce();
    });

    it("leaves what waited in place when the customer goes Pro, filing nothing until they choose", async () => {
        await Effect.runPromise(
            applyPendingWrites(db, [fare("w1", "Blue Bottle", 0), fare("w2", "Philz", 1), fare("w3", "Verve", 2)], NOW)
        );
        await Effect.runPromise(writeAutologAccess(db, "open"));

        const drained = await Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([]),
                () => undefined
            )
        );

        expect(drained).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toHaveLength(3);
        await expect(liveRows(db)).resolves.toStrictEqual([]);
    });

    it("sets the review flag for captures that arrive fresh, not for the ones left waiting", async () => {
        await Effect.runPromise(applyPendingWrites(db, [fare("w1", "Blue Bottle", 0)], NOW));
        await Effect.runPromise(writeAutologAccess(db, "open"));
        const fresh = fare("w2", "Philz", 1);

        const pending = () => Effect.runPromise(Meta.get(db, "reviewPending"));

        const idle = await Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([]),
                () => undefined
            )
        );
        expect(idle).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(pending()).resolves.toBe(false);

        const arrived = await Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([fresh], ["claimed-1.jsonl"]),
                () => undefined
            )
        );
        expect(arrived).toStrictEqual({ applied: 1, autologged: 1 });
        await expect(pending()).resolves.toBe(true);
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toHaveLength(1);
    });

    it("files only the chosen waiting captures, oldest first and unreviewed, and discards the rest", async () => {
        await Effect.runPromise(
            applyPendingWrites(
                db,
                [fare("w3", "Verve", 2), fare("w1", "Blue Bottle", 0), fare("skip-x", "Skip Shop", 1)],
                NOW
            )
        );
        await Effect.runPromise(writeAutologAccess(db, "open"));

        const filed = await Effect.runPromise(
            settleHeldCaptures(db, { add: new Set(["w1", "w3"]), shown: new Set(["w1", "skip-x", "w3"]) })
        );

        expect(filed).toStrictEqual({ applied: 2, autologged: 2 });
        const rows = await db
            .select({ note: transactions.note, unreviewed: transactions.unreviewed })
            .from(transactions)
            .orderBy(sql`rowid`);
        expect(rows).toStrictEqual([
            { note: "Blue Bottle", unreviewed: true },
            { note: "Verve", unreviewed: true },
        ]);
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toStrictEqual([]);
        await expect(Effect.runPromise(Meta.get(db, "reviewPending"))).resolves.toBe(true);
    });

    it("leaves a hold the sheet never showed waiting after a settle", async () => {
        await Effect.runPromise(
            applyPendingWrites(
                db,
                [fare("w1", "Blue Bottle", 0), fare("hidden-x", "Hidden Only", 1), fare("w3", "Verve", 2)],
                NOW
            )
        );
        await Effect.runPromise(writeAutologAccess(db, "open"));

        const filed = await Effect.runPromise(
            settleHeldCaptures(db, { add: new Set(["w1"]), shown: new Set(["w1", "hidden-x"]) })
        );

        expect(filed).toStrictEqual({ applied: 1, autologged: 1 });
        await expect(liveRows(db)).resolves.toMatchObject([{ note: "Blue Bottle" }]);
        const waiting = await Effect.runPromise(readAutologWaiting(db));
        expect(waiting.map((write) => write.id)).toStrictEqual(["w3"]);
    });

    it("keeps a skipped hold dismissed when its claim replays after the settle", async () => {
        const kept = fare("keep-1", "Blue Bottle", 0);
        const skipped = fare("skip-replay", "Verve Lane", 1);
        await Effect.runPromise(applyPendingWrites(db, [kept, skipped], NOW));
        await Effect.runPromise(writeAutologAccess(db, "open"));
        const discard = vi.fn();

        const settled = await Effect.runPromise(
            settleHeldCaptures(
                db,
                { add: new Set([kept.id]), shown: new Set([kept.id, skipped.id]) },
                undefined,
                discard
            )
        );
        const release = vi.fn();
        const drained = await Effect.runPromise(
            drainPendingWrites(db, () => claiming([skipped], ["replay.jsonl"]), release)
        );

        expect(settled).toStrictEqual({ applied: 1, autologged: 1 });
        expect(discard).toHaveBeenCalledWith([skipped]);
        expect(drained).toStrictEqual({ applied: 0, autologged: 0 });
        expect((await liveRows(db)).map((row) => row.note)).toStrictEqual(["Blue Bottle"]);
        expect(release).toHaveBeenCalledOnce();
    });

    it("drops a settlement that names an already held purchase instead of filing it", async () => {
        const held = fare("auth-one", "Blue Bottle", 0);
        await Effect.runPromise(applyPendingWrites(db, [held], NOW));
        await Effect.runPromise(writeAutologAccess(db, "open"));
        const settlement = walletWrite("settle-two", {
            date: held.date,
            dedupeKey: held.dedupeKey,
            note: held.note,
        });

        const release = vi.fn();
        const drained = await Effect.runPromise(
            drainPendingWrites(db, () => claiming([settlement], ["settle.jsonl"]), release)
        );

        expect(drained).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(liveRows(db)).resolves.toStrictEqual([]);
        const waiting = await Effect.runPromise(readAutologWaiting(db));
        expect(waiting.map((write) => write.id)).toStrictEqual([held.id]);
        expect(release).toHaveBeenCalledOnce();
    });

    it("reconciles a held id the ledger already has before an empty claim returns", async () => {
        const held = fare("settled-early", "Ledger Lane", 0);
        await Effect.runPromise(applyPendingWrites(db, [held], NOW));
        await Effect.runPromise(
            Meta.set(db, "pendingWriteLedger", [{ at: held.date, id: held.id, key: null, txId: "tx-settled-early" }])
        );

        const drained = await Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([]),
                () => undefined
            )
        );

        expect(drained).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toStrictEqual([]);
    });

    it("holds a notification capture as read, so settling it keeps what the hold read", async () => {
        const push = walletWrite("push-held", {
            amount: 0,
            amountText: null,
            dedupeKey: "notification:expense:push-held",
            note: "",
            text: "Purchase alert\nYou made a $12.40 purchase at STARBUCKS with your card ending in 4321.",
        });

        await Effect.runPromise(applyPendingWrites(db, [push], NOW));
        const [held] = await Effect.runPromise(readAutologWaiting(db));
        expect(held).toMatchObject({ amount: 12.4, note: "STARBUCKS", textRead: true });

        await Effect.runPromise(writeAutologAccess(db, "open"));
        const reader = vi.fn(() => Effect.succeed(new Map()));
        await Effect.runPromise(settleHeldCaptures(db, { add: new Set([push.id]), shown: new Set([push.id]) }, reader));

        expect(reader).not.toHaveBeenCalled();
        expect((await liveRows(db)).map((row) => row.note)).toStrictEqual(["STARBUCKS"]);
    });

    it("holds one purchase once when its authorization and settlement share a claim", async () => {
        const auth = fare("auth-same", "Blue Bottle", 0);
        const settlement = walletWrite("settle-same", { date: auth.date, dedupeKey: auth.dedupeKey, note: auth.note });

        await Effect.runPromise(applyPendingWrites(db, [auth, settlement], NOW));

        const waiting = await Effect.runPromise(readAutologWaiting(db));
        expect(waiting.map((write) => write.id)).toStrictEqual([auth.id]);
    });

    it("files a held push nothing could name under the app that posted it", async () => {
        const push = walletWrite("push-unnamed", {
            amount: 0,
            amountText: null,
            card: "Mercantil",
            dedupeKey: "notification:expense:push-unnamed",
            note: "",
            text: "You spent $25.00",
        });
        await Effect.runPromise(applyPendingWrites(db, [push], NOW));
        await Effect.runPromise(writeAutologAccess(db, "open"));

        await Effect.runPromise(settleHeldCaptures(db, { add: new Set([push.id]), shown: new Set([push.id]) }));

        expect((await liveRows(db)).map((row) => row.note)).toStrictEqual(["Mercantil"]);
    });

    it("starts its own pass for a drain that joins a settle in flight", async () => {
        await Effect.runPromise(applyPendingWrites(db, [fare("w1", "Blue Bottle", 0)], NOW));
        await Effect.runPromise(writeAutologAccess(db, "open"));
        const entered = Deferred.makeUnsafe<null>();
        const gate = Deferred.makeUnsafe<null>();
        const reader = () =>
            Deferred.succeed(entered, null).pipe(Effect.andThen(Deferred.await(gate)), Effect.as(new Map()));

        const settling = Effect.runPromise(
            settleHeldCaptures(db, { add: new Set(["w1"]), shown: new Set(["w1"]) }, reader)
        );
        await Effect.runPromise(Deferred.await(entered));

        const claim = vi.fn(() => claiming([fare("w2", "Philz", 1)], ["fresh.jsonl"]));
        const release = vi.fn();
        const joining = Effect.runPromise(drainPendingWrites(db, claim, release));
        await new Promise((resolve) => {
            setTimeout(resolve, 0);
        });
        expect(claim).not.toHaveBeenCalled();

        await Effect.runPromise(Deferred.succeed(gate, null));
        const [settled, drained] = await Promise.all([settling, joining]);

        expect(settled).toStrictEqual({ applied: 1, autologged: 1 });
        expect(drained).toStrictEqual({ applied: 1, autologged: 1 });
        expect(claim).toHaveBeenCalledOnce();
        expect(release).toHaveBeenCalledOnce();
        await expect(liveRows(db)).resolves.toHaveLength(2);
    });

    it("clears the waiting list without filing anything when nothing is chosen", async () => {
        await Effect.runPromise(
            applyPendingWrites(db, [fare("skip-1", "Skip One", 0), fare("skip-2", "Skip Two", 1)], NOW)
        );
        await Effect.runPromise(writeAutologAccess(db, "open"));

        const filed = await Effect.runPromise(
            settleHeldCaptures(db, { add: new Set(), shown: new Set(["skip-1", "skip-2"]) })
        );

        expect(filed).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(liveRows(db)).resolves.toStrictEqual([]);
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toStrictEqual([]);
        await expect(Effect.runPromise(Meta.get(db, "reviewPending"))).resolves.toBe(false);
    });

    it("changes nothing when the customer is not Pro", async () => {
        await Effect.runPromise(applyPendingWrites(db, [fare("w1", "Blue Bottle", 0)], NOW));

        const filed = await Effect.runPromise(settleHeldCaptures(db, { add: new Set(["w1"]), shown: new Set(["w1"]) }));

        expect(filed).toStrictEqual({ applied: 0, autologged: 0 });
        await expect(liveRows(db)).resolves.toStrictEqual([]);
        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toHaveLength(1);
    });

    it("leaves what waited alone while the customer is free", async () => {
        await Effect.runPromise(applyPendingWrites(db, [fare("w1", "Blue Bottle", 0)], NOW));

        await Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([]),
                () => undefined
            )
        );

        await expect(Effect.runPromise(readAutologWaiting(db))).resolves.toHaveLength(1);
        await expect(liveRows(db)).resolves.toStrictEqual([]);
    });
});

describe("closeDrains", () => {
    let db: Database;

    beforeEach(async () => {
        db = makeDb();
        await seedCategories(db);
        reopenDrains();
    });

    afterEach(() => {
        reopenDrains();
    });

    it("waits for the pass in flight, blocks a later claim, and lets one through once reopened", async () => {
        const entered = Deferred.makeUnsafe<null>();
        const gate = Deferred.makeUnsafe<null>();
        const order: string[] = [];
        const running = Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([walletWrite("wallet-1")], ["a.jsonl"]),
                () => {
                    order.push("release");
                },
                () => Deferred.succeed(entered, null).pipe(Effect.andThen(Deferred.await(gate)), Effect.as(new Map()))
            )
        );
        await Effect.runPromise(Deferred.await(entered));

        const closing = Effect.runPromise(closeDrains().pipe(Effect.andThen(Effect.sync(() => order.push("closed")))));
        await new Promise((resolve) => {
            setTimeout(resolve, 0);
        });
        expect(order).toStrictEqual([]);

        await Effect.runPromise(Deferred.succeed(gate, null));
        await Promise.all([running, closing]);
        expect(order).toStrictEqual(["release", "closed"]);

        const claim = vi.fn(() => claiming([]));
        await expect(Effect.runPromise(drainPendingWrites(db, claim, () => undefined))).resolves.toStrictEqual({
            applied: 0,
            autologged: 0,
        });
        expect(claim).not.toHaveBeenCalled();

        reopenDrains();
        await Effect.runPromise(drainPendingWrites(db, claim, () => undefined));
        expect(claim).toHaveBeenCalledOnce();
    });

    it("shuts a join while it waits out the pass in flight, and still lets the strict pass in", async () => {
        const entered = Deferred.makeUnsafe<null>();
        const gate = Deferred.makeUnsafe<null>();
        const running = Effect.runPromise(
            drainPendingWrites(
                db,
                () => claiming([walletWrite("wallet-1")], ["a.jsonl"]),
                () => undefined,
                () => Deferred.succeed(entered, null).pipe(Effect.andThen(Deferred.await(gate)), Effect.as(new Map()))
            )
        );
        await Effect.runPromise(Deferred.await(entered));

        const closing = Effect.runPromise(closeDrains());
        const join = vi.fn(() => claiming([walletWrite("wallet-2", { dedupeKey: "wallet:expense:other:100" })]));
        await expect(Effect.runPromise(drainPendingWrites(db, join, () => undefined))).resolves.toStrictEqual({
            applied: 0,
            autologged: 0,
        });
        expect(join).not.toHaveBeenCalled();

        const own = vi.fn(() => claiming([]));
        const strict = Effect.runPromise(drainPendingWrites(db, own, () => undefined, undefined, "own"));
        await Effect.runPromise(Deferred.succeed(gate, null));
        await Promise.all([running, closing]);
        await strict;

        expect(own).toHaveBeenCalledOnce();
    });
});
