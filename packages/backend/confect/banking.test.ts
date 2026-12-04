/// <reference types="vite/client" />

import workpoolTest from "@convex-dev/workpool/test";
import type {
    BankAccount,
    BankAccountRef,
    BankingProviderName,
    Institution,
    LinkRequest,
} from "@outlayr/banking/provider";
import { BankingError } from "@outlayr/banking/provider";
import { bankingProviders } from "@outlayr/banking/registry";
import { PRO_ENTITLEMENT_ID } from "@outlayr/money/contract";
import { LEDGER_CELLS_VERSION } from "@outlayr/money/ledger-cells";
import { RevenueCat } from "convex-revenuecat";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { WithoutSystemFields } from "convex/server";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { api, components, internal } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { toBankEntry, forgetBankUser } from "./banking";
import { changedLogos, logoHash, nextBalance, openingFromBank, planLogos, rankInstitutions } from "./banking.impl";
import { DECEMBER_NOTICE_AT_MS } from "./legal";
import { PURGE_BATCH } from "./lib/account";
import { sealGrant } from "./lib/bankGrant";
import { outboundHttp } from "./lib/http";
import { runEdge } from "./lib/runEdge";
import { incomingWins } from "./lib/syncTables";
import { keyedLocalId } from "./mcpEntries";
import { authenticatedAs, grantPro, seedAuthUser, seedProUser } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");

type TestClient = ReturnType<typeof setup>;
type Row<Table extends "accounts" | "categories"> = WithoutSystemFields<Doc<Table>>;
type Tx = Parameters<typeof toBankEntry>[1];

const at = (iso: string) => Date.parse(iso);
const NOW = at("2027-01-05T15:00:00Z");

let seq = 0;
const envelope = (localId: string, userId: string) => {
    seq += 1;
    return { deletedAt: null, deviceId: "phone", localId, seq, updatedAt: 1, userId };
};

const categoryRow = (userId: string, localId: string, name: string, income = false): Row<"categories"> => ({
    ...envelope(localId, userId),
    color: null,
    dateCreated: null,
    emoji: null,
    icon: null,
    income,
    name,
    parentId: null,
    sortOrder: 0,
});

const accountRow = (userId: string, localId: string, fields: Partial<Row<"accounts">> = {}): Row<"accounts"> => ({
    ...envelope(localId, userId),
    currency: "USD",
    customColor: null,
    dateCreated: 0,
    emoji: null,
    icon: null,
    imageColor: null,
    imageKey: null,
    initialBalance: 0,
    initialBalanceDate: 0,
    initialBalanceUsd: 0,
    kind: "asset",
    name: localId,
    sortOrder: 0,
    ...fields,
});

function setup() {
    const t = convexTest(schema, modules);
    revenuecatTest.register(t);
    return t;
}

interface LedgerSeed {
    accounts?: Row<"accounts">[];
    categories?: Row<"categories">[];
    sync?: boolean;
}

const seedLedger = (t: TestClient, userId: string, seed: LedgerSeed = {}) =>
    t.run(async (ctx) => {
        for (const row of seed.categories ?? [
            categoryRow(userId, "groceries", "Groceries"),
            categoryRow(userId, "salary", "Salary", true),
        ]) {
            await ctx.db.insert("categories", row);
        }
        for (const row of seed.accounts ?? [accountRow(userId, "checking")]) {
            await ctx.db.insert("accounts", row);
        }
        if (seed.sync !== false) {
            await ctx.db.insert("syncState", {
                cells: { building: false, run: 0, version: LEDGER_CELLS_VERSION },
                nextSeq: 1000,
                userId,
            });
        }
    });

const insertBank = (t: TestClient, userId: string, overrides: Partial<WithoutSystemFields<Doc<"bankAccounts">>> = {}) =>
    t.run((ctx) =>
        ctx.db.insert("bankAccounts", {
            accountId: "acct_1",
            filesInto: "checking",
            institution: "Chase",
            kind: "credit",
            last4: "9999",
            linkedAt: 1,
            name: "Sapphire",
            provider: "stripe",
            status: "active",
            userId,
            ...overrides,
        })
    );

const claimLease = async (t: TestClient, id: Awaited<ReturnType<typeof insertBank>>) => {
    const lease = await t.mutation(internal.banking.claimPull, { id });
    if (lease === null) {
        throw new Error("expected claimPull to hand out a lease");
    }
    return lease;
};

const institutionRow = (
    overrides: Partial<WithoutSystemFields<Doc<"bankInstitutions">>> = {}
): WithoutSystemFields<Doc<"bankInstitutions">> => ({
    catchAll: false,
    country: "US",
    externalId: "ins_1",
    logo: null,
    name: "Chase",
    popularity: 0,
    provider: "stripe",
    retired: false,
    seenAt: 1,
    ...overrides,
});

const bank = (overrides: Partial<Tx> = {}): Tx => ({
    accountId: "acct_1",
    amountMinor: -1234,
    currency: "USD",
    description: "Coffee",
    id: "tx_1",
    status: "posted" as const,
    transactedAt: at("2027-01-03T15:00:00Z"),
    ...overrides,
});

const file = (t: TestClient, id: Awaited<ReturnType<typeof insertBank>>, lease: string, txs: Tx[]) =>
    t.mutation(internal.banking.fileTransactions, { id, lease, txs });

const localIdOf = async (userId: string, key: string) => Effect.runPromise(keyedLocalId(userId, key));

const sealedGrant = (t: TestClient, grant: string) => t.run((ctx) => Effect.runPromise(sealGrant(ctx, grant)));

const deleteAuthUser = (t: TestClient, userId: string) =>
    t.run(async (ctx) => {
        // SAFETY: the component types its references against its own generated api.
        await ctx.runMutation(
            components.betterAuth.adapter.deleteOne as never,
            {
                input: { model: "user", where: [{ field: "_id", operator: "eq", value: userId }] },
            } as never
        );
    });

const storedEntry = (t: TestClient, userId: string, localId: string) =>
    t.run((ctx) =>
        ctx.db
            .query("transactions")
            .withIndex("by_user_and_localId", (q) => q.eq("userId", userId).eq("localId", localId))
            .unique()
    );

type TxRow = WithoutSystemFields<Doc<"transactions">>;

const transactionRow = (userId: string, localId: string, fields: Partial<TxRow> = {}): TxRow => ({
    ...envelope(localId, userId),
    accountId: "checking",
    amount: 12.34,
    amountUsd: 12.34,
    categoryId: "groceries",
    currency: "USD",
    customColor: null,
    date: at("2027-01-03T15:00:00Z"),
    day: at("2027-01-03T00:00:00Z"),
    details: null,
    emoji: null,
    exchangeRate: 1,
    exchangeRateType: null,
    icon: null,
    imageColor: null,
    imageKey: null,
    income: false,
    month: at("2027-01-01T00:00:00Z"),
    note: "Coffee",
    onceRecurring: false,
    recurringCoefficient: 1,
    recurringEndDate: null,
    recurringType: 0,
    ...fields,
});

const insertEntry = (t: TestClient, row: TxRow) => t.run((ctx) => ctx.db.insert("transactions", row));

const bankRecord = (t: TestClient, userId: string, key: string) =>
    t.run((ctx) =>
        ctx.db
            .query("bankEntries")
            .withIndex("by_userId", (q) => q.eq("userId", userId).eq("key", key))
            .unique()
    );

const nextSeqOf = (t: TestClient, userId: string) =>
    t.run((ctx) =>
        ctx.db
            .query("syncState")
            .withIndex("by_user", (q) => q.eq("userId", userId))
            .unique()
    );

const syncEntitlement = async (t: TestClient, userId: string, expiresDate: string | null) => {
    await t.run((ctx) =>
        new RevenueCat(components.revenuecat).syncSubscriber(ctx, {
            appUserId: userId,
            subscriber: {
                entitlements: {
                    [PRO_ENTITLEMENT_ID]: {
                        expires_date: expiresDate,
                        product_identifier: "com.tryoutlayr.app.pro.monthly",
                        purchase_date: new Date().toISOString(),
                    },
                },
            },
        })
    );
};

const configureStripe = () => {
    vi.stubEnv("STRIPE_BANKING_WEBHOOK_SECRET", "whsec_banking_test");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_banking");
};

const configurePlaid = () => {
    vi.stubEnv("CONVEX_SITE_URL", "https://example.convex.site");
    vi.stubEnv("PLAID_CLIENT_ID", "plaid-client-id");
    vi.stubEnv("PLAID_ENV", "sandbox");
    vi.stubEnv("PLAID_SECRET", "plaid-secret");
};

const stripeFetch = () =>
    vi.fn(async (input: RequestInfo | URL) => {
        let url: string;
        if (typeof input === "string") {
            url = input;
        } else if (input instanceof URL) {
            url = input.toString();
        } else {
            ({ url } = input);
        }
        if (url.includes("/financial_connections/transactions")) {
            return Response.json({
                data: [
                    {
                        account: "acct_1",
                        amount: -1234,
                        currency: "USD",
                        description: "Coffee",
                        id: "tx_1",
                        status: "posted",
                        status_transitions: { posted_at: null, void_at: null },
                        transacted_at: at("2027-01-04T15:00:00Z") / 1000,
                    },
                ],
                has_more: false,
            });
        }
        return Response.json({
            balance: { as_of: at("2027-01-04T15:00:00Z") / 1000, current: { usd: -45_000 } },
            category: "cash",
            display_name: "Checking",
            id: "acct_1",
            institution_name: "Bank",
            last4: "4242",
            permissions: ["transactions", "balances"],
            status: "active",
            subscriptions: ["transactions"],
            transaction_refresh: {
                id: "refresh_1",
                last_attempted_at: at("2027-01-04T15:00:00Z") / 1000,
                status: "succeeded",
            },
        });
    });

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe("bank transaction to entry", () => {
    it("turns cents into the currency's major unit and counts a debit as an expense", () => {
        expect(toBankEntry("stripe", bank())).toMatchObject({
            amount: 12.34,
            currency: "USD",
            income: false,
        });
    });

    it("uses the currency's own decimals", () => {
        expect(toBankEntry("stripe", bank({ amountMinor: -500, currency: "JPY" }))).toMatchObject({
            amount: 500,
            currency: "JPY",
        });
        expect(toBankEntry("stripe", bank({ amountMinor: -1234, currency: "KWD" }))).toMatchObject({
            amount: 1.234,
            currency: "KWD",
        });
    });

    it("files a positive amount as income", () => {
        expect(toBankEntry("stripe", bank({ amountMinor: 2500 }))).toMatchObject({
            amount: 25,
            income: true,
        });
    });

    it("drops a transaction with nothing to file", () => {
        expect(toBankEntry("stripe", bank({ amountMinor: 0, status: "posted" }))).toBeNull();
    });

    it("keeps a zero-amount void so the entry can be removed", () => {
        expect(toBankEntry("stripe", bank({ amountMinor: 0, status: "void" }))).toMatchObject({
            amount: 0,
            status: "void",
        });
    });

    it("keys every entry by provider and transaction so a replay updates one row", () => {
        expect(toBankEntry("stripe", bank())?.key).toBe("bank:stripe:tx_1");
    });
});

describe("bank filing", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("files a first pull into the Personal ledger and moves the cursor past it", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const id = await t.run((ctx) =>
            ctx.db.insert("bankAccounts", {
                accountId: "acct_1",
                institution: "Bank",
                kind: "cash",
                last4: "4242",
                linkedAt: 1,
                name: "Checking",
                provider: "stripe",
                filesInto: "checking",
                status: "active",
                userId: owner.userId,
            })
        );
        vi.stubGlobal("fetch", stripeFetch());

        await expect(t.action(internal.banking.pull, { id })).resolves.toBeNull();

        const row = await t.run((ctx) => ctx.db.get(id));
        expect(row).toMatchObject({
            cursor: "refresh_1",
            filedSeq: 1000,
            transactionsAsOf: at("2027-01-04T15:00:00Z"),
        });
        expect(row?.pulledAt).toBeGreaterThanOrEqual(NOW);
        const entries = await t.run((ctx) =>
            ctx.db
                .query("transactions")
                .withIndex("by_user_and_seq", (q) => q.eq("userId", owner.userId))
                .collect()
        );
        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({
            accountId: "checking",
            amount: 12.34,
            amountUsd: 12.34,
            categoryId: "groceries",
            createdBy: null,
            currency: "USD",
            date: at("2027-01-04T15:00:00Z"),
            day: at("2027-01-04T00:00:00Z"),
            deviceId: "bank",
            income: false,
            month: at("2027-01-01T00:00:00Z"),
            note: "Coffee",
            seq: 1000,
        });
        expect(entries[0]?.updatedAt).toBeGreaterThanOrEqual(NOW);
        await expect(t.run((ctx) => ctx.db.query("inboundWrites").collect())).resolves.toHaveLength(0);
        expect((await nextSeqOf(t, owner.userId))?.nextSeq).toBe(1001);
        const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
        expect(scheduled.filter(({ name }) => name === "ledgerCells:refresh")).toHaveLength(1);
    });

    it("writes nothing when a page is replayed", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await expect(file(t, id, lease, [bank()])).resolves.toBeTruthy();
        const first = await storedEntry(t, "user-1", await localIdOf("user-1", "bank:stripe:tx_1"));
        const before = (await nextSeqOf(t, "user-1"))?.nextSeq;

        await expect(file(t, id, lease, [bank()])).resolves.toBeTruthy();

        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(before);
        await expect(storedEntry(t, "user-1", first?.localId ?? "")).resolves.toMatchObject({
            updatedAt: first?.updatedAt,
        });
        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(1);
    });

    it("records the highest seq a pull filed so a device can wait for its rows", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ id: "tx_a" }), bank({ amountMinor: -500, id: "tx_b" })]);

        await expect(t.run((ctx) => ctx.db.get(id))).resolves.toMatchObject({ filedSeq: 1001 });
    });

    it("flags a fresh entry for review, leaves history alone, and keeps the flag through a bank patch", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [
            bank({ amountMinor: -1234, id: "tx_recent", transactedAt: at("2027-01-03T15:00:00Z") }),
            bank({ amountMinor: -2000, id: "tx_old", transactedAt: at("2026-12-20T15:00:00Z") }),
        ]);
        const recentId = await localIdOf("user-1", "bank:stripe:tx_recent");
        const oldId = await localIdOf("user-1", "bank:stripe:tx_old");
        await expect(storedEntry(t, "user-1", recentId)).resolves.toMatchObject({ unreviewed: true });
        await expect(storedEntry(t, "user-1", oldId)).resolves.toMatchObject({ unreviewed: false });

        await file(t, id, lease, [
            bank({ amountMinor: -1300, id: "tx_recent", transactedAt: at("2027-01-04T15:00:00Z") }),
        ]);

        await expect(storedEntry(t, "user-1", recentId)).resolves.toMatchObject({ amount: 13, unreviewed: true });
        await expect(storedEntry(t, "user-1", oldId)).resolves.toMatchObject({ unreviewed: false });
    });

    it("moves a posted update over the fields the user has not edited and stamps the row past itself", async () => {
        const t = setup();
        await seedLedger(t, "user-1", {
            categories: [categoryRow("user-1", "groceries", "Groceries"), categoryRow("user-1", "dining", "Dining")],
        });
        await t.run((ctx) =>
            ctx.db.insert("transactions", {
                ...envelope("seen-before", "user-1"),
                accountId: null,
                amount: 9,
                amountUsd: 9,
                categoryId: "dining",
                currency: "USD",
                customColor: null,
                date: at("2027-01-01T00:00:00Z"),
                day: at("2027-01-01T00:00:00Z"),
                details: null,
                emoji: null,
                exchangeRate: 1,
                exchangeRateType: null,
                icon: null,
                imageColor: null,
                imageKey: null,
                income: false,
                month: at("2027-01-01T00:00:00Z"),
                note: "Coffee",
                onceRecurring: false,
                recurringCoefficient: 1,
                recurringEndDate: null,
                recurringType: 0,
            } satisfies WithoutSystemFields<Doc<"transactions">>)
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [
            bank({ amountMinor: -1000, status: "pending", transactedAt: at("2027-01-03T15:00:00Z") }),
        ]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        const first = await storedEntry(t, "user-1", localId);
        await t.run((ctx) => ctx.db.patch(first?._id ?? fail("expected the first entry"), { updatedAt: 500 }));

        await file(t, id, lease, [bank({ amountMinor: -1200, transactedAt: at("2027-01-04T15:00:00Z") })]);

        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({
            accountId: "checking",
            amount: 12,
            amountUsd: 12,
            categoryId: "dining",
            date: at("2027-01-04T15:00:00Z"),
            day: at("2027-01-04T00:00:00Z"),
            month: at("2027-01-01T00:00:00Z"),
            seq: 1001,
            updatedAt: 502,
        });
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1002);
    });

    it("leaves a field the user edited alone while the rest follows the bank", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ amountMinor: -1234 })]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        const first = await storedEntry(t, "user-1", localId);
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the first entry"), { amount: 10, updatedAt: 600 })
        );

        await file(t, id, lease, [bank({ amountMinor: -2000, transactedAt: at("2027-01-04T15:00:00Z") })]);

        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({
            amount: 10,
            amountUsd: 10,
            date: at("2027-01-04T15:00:00Z"),
            updatedAt: 602,
        });
    });

    it("keeps an amount the user set when the bank later reports the same amount, then more", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ amountMinor: -1000 })]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        const first = await storedEntry(t, "user-1", localId);
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the first entry"), {
                amount: 12,
                amountUsd: 12,
                updatedAt: 600,
            })
        );

        await file(t, id, lease, [bank({ amountMinor: -1200 })]);
        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ amount: 12, amountUsd: 12 });

        await file(t, id, lease, [bank({ amountMinor: -1400 })]);
        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ amount: 12, amountUsd: 12 });
    });

    it("applies a bank note correction after the row took the trimmed note", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ description: "  Coffee  " })]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ note: "Coffee" });

        await file(t, id, lease, [bank({ description: "Coffee Shop" })]);

        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ note: "Coffee Shop" });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            note: "Coffee Shop",
            written: { note: "Coffee Shop" },
        });
    });

    it("keeps a custom rate the user set when the bank changes something else", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ amountMinor: -1000, currency: "EUR" })]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        const first = await storedEntry(t, "user-1", localId);
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the first entry"), {
                amountUsd: 100,
                exchangeRate: 10,
                exchangeRateType: "custom",
                updatedAt: 400,
            })
        );

        await file(t, id, lease, [bank({ amountMinor: -1000, currency: "EUR", description: "Coffee Shop" })]);

        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({
            amountUsd: 100,
            exchangeRate: 10,
            exchangeRateType: "custom",
            note: "Coffee Shop",
            updatedAt: 402,
        });
    });

    it("never brings back an entry the user deleted", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank()]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        const first = await storedEntry(t, "user-1", localId);
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the first entry"), { deletedAt: 100, updatedAt: 100 })
        );

        await file(t, id, lease, [bank({ amountMinor: -2000 })]);
        await file(t, id, lease, [bank({ amountMinor: 0, status: "void" })]);

        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ amount: 12.34, deletedAt: 100 });
    });

    it("deletes a live entry on void and inserts nothing for an unknown void", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank()]);

        await file(t, id, lease, [bank({ amountMinor: 0, status: "void" })]);
        await file(t, id, lease, [bank({ amountMinor: 0, id: "tx_unknown", status: "void" })]);

        const entries = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(entries).toHaveLength(1);
        expect(entries[0]?.deletedAt).toBeGreaterThanOrEqual(NOW);
        expect(entries[0]?.seq).toBe(1001);
        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(1);
    });

    it("files an income entry under the category it creates when the ledger has none", async () => {
        const t = setup();
        await seedLedger(t, "user-1", { categories: [categoryRow("user-1", "groceries", "Groceries")] });
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await expect(file(t, id, lease, [bank({ amountMinor: 5000 })])).resolves.toBeTruthy();

        const categoryLocalId = await localIdOf("user-1", "bank-category:income");
        const category = await t.run((ctx) =>
            ctx.db
                .query("categories")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", "user-1").eq("localId", categoryLocalId))
                .unique()
        );
        expect(category).toMatchObject({
            deviceId: "bank",
            income: true,
            name: "Income",
            parentId: null,
            seq: 1000,
        });
        const entry = await storedEntry(t, "user-1", await localIdOf("user-1", "bank:stripe:tx_1"));
        expect(entry).toMatchObject({ amount: 50, categoryId: categoryLocalId, income: true, seq: 1001 });
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1002);
    });

    it("revives a deleted generated category ahead of the tombstone a phone still holds", async () => {
        const t = setup();
        await seedLedger(t, "user-1", { categories: [categoryRow("user-1", "salary", "Salary", true)] });
        const localId = await localIdOf("user-1", "bank-category:expense");
        await t.run((ctx) =>
            ctx.db.insert("categories", {
                ...categoryRow("user-1", localId, "Expenses"),
                deletedAt: 100,
                updatedAt: 100,
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank()]);

        const revived = await t.run((ctx) =>
            ctx.db
                .query("categories")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", "user-1").eq("localId", localId))
                .unique()
        );
        expect(revived).toMatchObject({ deletedAt: null, deviceId: "bank" });
        expect(revived?.restoredAt ?? 0).toBeGreaterThanOrEqual(NOW);
        expect(revived?.restoredAt ?? 0).toBeGreaterThan(100);
        expect(incomingWins({ deletedAt: 100, deviceId: "phone", updatedAt: 100 }, revived)).toBeFalsy();
    });

    it("refuses to file into a ledger with no categories yet, so the cursor stays", async () => {
        const t = setup();
        await seedLedger(t, "user-1", { categories: [] });
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await expect(file(t, id, lease, [bank()])).resolves.toBeFalsy();

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(0);
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1000);
    });

    it("lets a phone edit pushed after a bank update win the whole row", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const id = await insertBank(t, owner.userId);
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank()]);
        const localId = await localIdOf(owner.userId, "bank:stripe:tx_1");
        const first = await storedEntry(t, owner.userId, localId);
        if (!first) {
            throw new Error("expected the bank entry");
        }

        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [
                {
                    deletedAt: null,
                    fields: {
                        accountId: first.accountId ?? null,
                        amount: 99,
                        amountUsd: 99,
                        categoryId: first.categoryId,
                        currency: "USD",
                        customColor: null,
                        date: first.date,
                        day: first.day,
                        details: null,
                        emoji: null,
                        exchangeRate: 1,
                        exchangeRateType: null,
                        icon: null,
                        imageColor: null,
                        imageKey: null,
                        income: false,
                        month: first.month,
                        note: "Coffee",
                        onceRecurring: false,
                        recurringCoefficient: 1,
                        recurringEndDate: null,
                        recurringType: 0,
                    },
                    localId,
                    table: "transactions",
                    updatedAt: first.updatedAt + 1,
                },
            ],
        });

        await expect(storedEntry(t, owner.userId, localId)).resolves.toMatchObject({ amount: 99, deviceId: "phone" });
    });

    it("keeps the posted amount when a phone confirms the pending row it never refreshed", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const id = await insertBank(t, owner.userId);
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ amountMinor: -1000, status: "pending" })]);
        const localId = await localIdOf(owner.userId, "bank:stripe:tx_1");
        const first = await storedEntry(t, owner.userId, localId);
        if (!first) {
            throw new Error("expected the bank entry");
        }
        await file(t, id, lease, [bank({ amountMinor: -1200 })]);

        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [
                {
                    deletedAt: null,
                    fields: {
                        accountId: first.accountId ?? null,
                        amount: first.amount,
                        amountUsd: first.amountUsd,
                        categoryId: first.categoryId,
                        currency: "USD",
                        customColor: null,
                        date: first.date,
                        day: first.day,
                        details: null,
                        emoji: null,
                        exchangeRate: 1,
                        exchangeRateType: null,
                        icon: null,
                        imageColor: null,
                        imageKey: null,
                        income: false,
                        month: first.month,
                        note: "Coffee",
                        onceRecurring: false,
                        recurringCoefficient: 1,
                        recurringEndDate: null,
                        recurringType: 0,
                        unreviewed: false,
                    },
                    localId,
                    table: "transactions",
                    updatedAt: first.updatedAt + 1,
                },
            ],
        });

        await expect(storedEntry(t, owner.userId, localId)).resolves.toMatchObject({ amount: 12, deviceId: "bank" });
    });
});

describe("card payment suggestions", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    interface PaymentPair {
        card: Awaited<ReturnType<typeof insertBank>>;
        cardLease: string;
        checking: Awaited<ReturnType<typeof insertBank>>;
        checkingLease: string;
        owner: Awaited<ReturnType<typeof seedAuthUser>>;
        userId: string;
    }

    const seedPaymentPair = async (
        t: TestClient,
        options: {
            accounts?: Row<"accounts">[];
            card?: Partial<WithoutSystemFields<Doc<"bankAccounts">>>;
            checking?: Partial<WithoutSystemFields<Doc<"bankAccounts">>>;
        } = {}
    ): Promise<PaymentPair> => {
        const owner = await seedAuthUser(t);
        const { userId } = owner;
        await seedLedger(t, userId, {
            accounts: options.accounts ?? [
                accountRow(userId, "checking"),
                accountRow(userId, "card", { kind: "liability", name: "Sapphire" }),
            ],
        });
        const checking = await insertBank(t, userId, {
            accountId: "acct_checking",
            filesInto: "checking",
            kind: "cash",
            last4: "4242",
            name: "Checking",
            ...options.checking,
        });
        const card = await insertBank(t, userId, {
            accountId: "acct_card",
            filesInto: "card",
            kind: "credit",
            last4: "9999",
            name: "Sapphire",
            ...options.card,
        });
        return {
            card,
            cardLease: await claimLease(t, card),
            checking,
            checkingLease: await claimLease(t, checking),
            owner,
            userId,
        };
    };

    const paymentOut = (overrides: Partial<Tx> = {}) =>
        bank({
            accountId: "acct_checking",
            amountMinor: -1234,
            description: "Payment to Sapphire",
            id: "tx_payment",
            transactedAt: at("2027-01-03T15:00:00Z"),
            ...overrides,
        });

    const paymentIn = (overrides: Partial<Tx> = {}) =>
        bank({
            accountId: "acct_card",
            amountMinor: 1234,
            description: "Payment received",
            id: "tx_credit",
            transactedAt: at("2027-01-05T15:00:00Z"),
            ...overrides,
        });

    const transfersOf = (t: TestClient) => t.run((ctx) => ctx.db.query("transfers").collect());

    const outflowId = (pair: PaymentPair) => localIdOf(pair.userId, "bank:stripe:tx_payment");

    const inflowId = (pair: PaymentPair) => localIdOf(pair.userId, "bank:stripe:tx_credit");

    const suggestionsFor = (t: TestClient, pair: PaymentPair, now = NOW) =>
        authenticatedAs(t, pair.owner).query(api.banking.cardPayments, { now });

    // Without a frozen copy the confirm reads the rows as they stand, which is what the sheet showed when it opened.
    const confirmPair = async (
        t: TestClient,
        pair: PaymentPair,
        shown?: { inflowAmount: number; inflowDate: number; outflowAmount: number; outflowDate: number }
    ) => {
        const inflow = await storedEntry(t, pair.userId, await inflowId(pair));
        const outflow = await storedEntry(t, pair.userId, await outflowId(pair));
        if (inflow === null || outflow === null) {
            throw new Error("expected both rows of the pair");
        }
        return authenticatedAs(t, pair.owner).mutation(api.banking.confirmCardPayment, {
            inflowAmount: shown?.inflowAmount ?? inflow.amount,
            inflowDate: shown?.inflowDate ?? inflow.date,
            inflowId: await inflowId(pair),
            outflowAmount: shown?.outflowAmount ?? outflow.amount,
            outflowDate: shown?.outflowDate ?? outflow.date,
            outflowId: await outflowId(pair),
        });
    };

    const dismissPair = async (t: TestClient, pair: PaymentPair) =>
        authenticatedAs(t, pair.owner).mutation(api.banking.dismissCardPayment, {
            inflowId: await inflowId(pair),
            outflowId: await outflowId(pair),
        });

    // What a backup archive pushes back for one row: every field it stored, under the entry's own id.
    const phoneFields = (row: Doc<"transactions">, transferId: string | null) => ({
        accountId: row.accountId ?? null,
        amount: row.amount,
        amountUsd: row.amountUsd,
        categoryId: row.categoryId,
        currency: row.currency,
        customColor: row.customColor,
        date: row.date,
        day: row.day,
        details: row.details,
        emoji: row.emoji,
        exchangeRate: row.exchangeRate,
        exchangeRateType: row.exchangeRateType,
        feeForId: row.feeForId ?? null,
        icon: row.icon,
        imageColor: row.imageColor,
        imageKey: row.imageKey,
        income: row.income,
        month: row.month,
        note: row.note,
        onceRecurring: row.onceRecurring,
        recurringCoefficient: row.recurringCoefficient,
        recurringEndDate: row.recurringEndDate,
        recurringType: row.recurringType,
        transferId,
        unreviewed: row.unreviewed ?? false,
    });

    const storedRowOrFail = async (t: TestClient, pair: PaymentPair, localId: string) => {
        const row = await storedEntry(t, pair.userId, localId);
        if (row === null) {
            throw new Error(`expected a stored row for ${localId}`);
        }
        return row;
    };

    const restoreFromPhone = async (
        t: TestClient,
        pair: PaymentPair,
        localId: string,
        restoredAt: number,
        transferId: string | null = null
    ) => {
        const row = await storedRowOrFail(t, pair, localId);
        return authenticatedAs(t, pair.owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [
                {
                    deletedAt: null,
                    fields: phoneFields(row, transferId),
                    localId,
                    restoredAt,
                    table: "transactions",
                    updatedAt: row.updatedAt + 1,
                },
            ],
        });
    };

    const deleteFromPhone = async (
        t: TestClient,
        pair: PaymentPair,
        localId: string,
        deletedAt: number,
        updatedAt: number
    ) => {
        const row = await storedRowOrFail(t, pair, localId);
        return authenticatedAs(t, pair.owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [{ deletedAt, fields: phoneFields(row, null), localId, table: "transactions", updatedAt }],
        });
    };

    const convertPair = async (t: TestClient, pair: PaymentPair, amountMinor: number) => {
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ amountMinor: -amountMinor })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ amountMinor })]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "done" });
    };

    it("suggests the checking payment and the card credit two days later", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([
            {
                currency: "USD",
                inflow: {
                    accountId: "card",
                    amount: 12.34,
                    date: at("2027-01-05T15:00:00Z"),
                    localId: await inflowId(pair),
                },
                outflow: {
                    accountId: "checking",
                    amount: 12.34,
                    date: at("2027-01-03T15:00:00Z"),
                    localId: await outflowId(pair),
                },
            },
        ]);
    });

    it("leaves out a pair when neither ledger account is a liability", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t, {
            accounts: [accountRow("user-1", "checking"), accountRow("user-1", "savings", { name: "Savings" })],
            card: { filesInto: "savings" },
        });
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a pair when the amounts differ", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ amountMinor: 1300 })]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a pair when the currencies differ", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ currency: "EUR" })]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a pair when the dates are four days apart", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ transactedAt: at("2027-01-07T15:00:00Z") })]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("never suggests a pending entry", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ status: "pending" })]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a pair when the user edited one of the rows", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        const first = await storedEntry(t, pair.userId, await outflowId(pair));
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the outflow"), { note: "Payment I made", updatedAt: NOW + 10 })
        );
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a pair when either side has two candidates", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [
            paymentIn(),
            paymentIn({ id: "tx_credit_again", description: "Payment received again" }),
        ]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out an outflow that matches two inflows", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [
            paymentOut(),
            paymentOut({ id: "tx_payment_again", description: "Payment to Sapphire again" }),
        ]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a pair dated more than 45 days ago", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ transactedAt: at("2026-11-15T15:00:00Z") })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ transactedAt: at("2026-11-16T15:00:00Z") })]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a dismissed pair, even after another pull", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(dismissPair(t, pair)).resolves.toBeTruthy();
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_payment")).resolves.toMatchObject({
            dismissedAt: expect.any(Number),
        });
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_credit")).resolves.toMatchObject({
            dismissedAt: expect.any(Number),
        });
        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);

        await file(t, pair.checking, pair.checkingLease, [paymentOut({ postedAt: NOW })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ postedAt: NOW })]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves out a pair that already has a transfer", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const out = await bankRecord(t, pair.userId, "bank:stripe:tx_payment");
        const received = await bankRecord(t, pair.userId, "bank:stripe:tx_credit");
        await t.run(async (ctx) => {
            await ctx.db.patch(out?._id ?? fail("expected the outflow record"), { transferId: "transfer-1" });
            await ctx.db.patch(received?._id ?? fail("expected the inflow record"), { transferId: "transfer-1" });
        });

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("converts the pair into one transfer on confirm", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const outId = await outflowId(pair);
        const inId = await inflowId(pair);
        const before = await storedEntry(t, pair.userId, outId);

        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "done" });

        const transfers = await transfersOf(t);
        expect(transfers).toHaveLength(1);
        const [transfer] = transfers;
        const out = await storedEntry(t, pair.userId, outId);
        const received = await storedEntry(t, pair.userId, inId);
        expect(transfer).toMatchObject({
            date: at("2027-01-03T15:00:00Z"),
            dateCreated: out?.deletedAt,
            day: at("2027-01-03T00:00:00Z"),
            deletedAt: null,
            deviceId: "bank",
            exchangeRate: 1,
            exchangeRateType: null,
            fromAccountId: "checking",
            fromAmount: 12.34,
            fromAmountUsd: 12.34,
            fromCurrency: "USD",
            month: at("2027-01-01T00:00:00Z"),
            note: "Payment to Sapphire",
            seq: 1004,
            toAccountId: "card",
            toAmount: 12.34,
            toAmountUsd: 12.34,
            toCurrency: "USD",
            updatedAt: out?.deletedAt,
            userId: pair.userId,
        });
        expect(out).toMatchObject({
            deletedAt: expect.any(Number),
            seq: 1002,
            transferId: transfer?.localId,
            updatedAt: (before?.updatedAt ?? 0) + 2,
        });
        expect(received).toMatchObject({
            deletedAt: out?.deletedAt,
            seq: 1003,
            transferId: transfer?.localId,
            updatedAt: (out?.deletedAt ?? 0) + 2,
        });
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_payment")).resolves.toMatchObject({
            transferId: transfer?.localId,
        });
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_credit")).resolves.toMatchObject({
            transferId: transfer?.localId,
        });
        await expect(t.run((ctx) => ctx.db.get(pair.checking))).resolves.toMatchObject({ filedSeq: 1004 });
        await expect(t.run((ctx) => ctx.db.get(pair.card))).resolves.toMatchObject({ filedSeq: 1004 });
        expect((await nextSeqOf(t, pair.userId))?.nextSeq).toBe(1005);
        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("neither resurrects the rows nor suggests the pair again on a later pull", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "done" });
        const [transfer] = await transfersOf(t);
        const outId = await outflowId(pair);
        const inId = await inflowId(pair);

        await file(t, pair.checking, pair.checkingLease, [paymentOut({ postedAt: NOW })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ postedAt: NOW })]);

        await expect(transfersOf(t)).resolves.toHaveLength(1);
        await expect(storedEntry(t, pair.userId, outId)).resolves.toMatchObject({
            deletedAt: transfer?.dateCreated,
            seq: 1002,
        });
        await expect(storedEntry(t, pair.userId, inId)).resolves.toMatchObject({
            deletedAt: transfer?.dateCreated,
            seq: 1003,
        });
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_payment")).resolves.toMatchObject({
            transferId: transfer?.localId,
        });
        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("rejects a pair whose row the user edited", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const first = await storedEntry(t, pair.userId, await outflowId(pair));
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the outflow"), { amount: 99, updatedAt: NOW + 10 })
        );

        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("refuses a confirm when the bank corrected a leg after the sheet opened", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ amountMinor: -10_000 })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ amountMinor: 10_000 })]);
        const [shown] = await suggestionsFor(t, pair);
        if (shown === undefined) {
            throw new Error("expected the pair to be suggested");
        }
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ amountMinor: -9000 })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ amountMinor: 9000 })]);

        await expect(
            confirmPair(t, pair, {
                inflowAmount: shown.inflow.amount,
                inflowDate: shown.inflow.date,
                outflowAmount: shown.outflow.amount,
                outflowDate: shown.outflow.date,
            })
        ).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("rejects a pair whose row the user deleted", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const first = await storedEntry(t, pair.userId, await inflowId(pair));
        await t.run((ctx) => ctx.db.patch(first?._id ?? fail("expected the inflow"), { deletedAt: 100 }));

        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("rejects a pair whose sides are reversed or the same entry", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const outId = await outflowId(pair);
        const inId = await inflowId(pair);
        const client = authenticatedAs(t, pair.owner);

        await expect(
            client.mutation(api.banking.confirmCardPayment, {
                inflowAmount: 0,
                inflowDate: 0,
                inflowId: outId,
                outflowAmount: 0,
                outflowDate: 0,
                outflowId: inId,
            })
        ).resolves.toStrictEqual({ kind: "changed" });
        await expect(
            client.mutation(api.banking.confirmCardPayment, {
                inflowAmount: 0,
                inflowDate: 0,
                inflowId: outId,
                outflowAmount: 0,
                outflowDate: 0,
                outflowId: outId,
            })
        ).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("rejects a linked bank record and a row moved to another account", async () => {
        const linked = setup();
        const linkedPair = await seedPaymentPair(linked);
        await file(linked, linkedPair.checking, linkedPair.checkingLease, [paymentOut()]);
        await file(linked, linkedPair.card, linkedPair.cardLease, [paymentIn()]);
        const record = await bankRecord(linked, linkedPair.userId, "bank:stripe:tx_credit");
        await linked.run((ctx) =>
            ctx.db.patch(record?._id ?? fail("expected the inflow record"), { origin: "linked" })
        );
        await expect(confirmPair(linked, linkedPair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(linked)).resolves.toHaveLength(0);

        const moved = setup();
        const movedPair = await seedPaymentPair(moved);
        await file(moved, movedPair.checking, movedPair.checkingLease, [paymentOut()]);
        await file(moved, movedPair.card, movedPair.cardLease, [paymentIn()]);
        const row = await storedEntry(moved, movedPair.userId, await outflowId(movedPair));
        await moved.run((ctx) =>
            ctx.db.patch(row?._id ?? fail("expected the outflow row"), { accountId: "card", updatedAt: NOW + 10 })
        );
        await expect(confirmPair(moved, movedPair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(moved)).resolves.toHaveLength(0);
    });

    it("rejects a pair that is already paired", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "done" });
        // Even if both rows came back exactly as filed, the records still name a transfer, so the pair is not offered
        // twice. Without that guard these two live rows and their written stamps would pair again.
        const out = await storedEntry(t, pair.userId, await outflowId(pair));
        const received = await storedEntry(t, pair.userId, await inflowId(pair));
        const outRecord = await bankRecord(t, pair.userId, "bank:stripe:tx_payment");
        const inRecord = await bankRecord(t, pair.userId, "bank:stripe:tx_credit");
        await t.run(async (ctx) => {
            await ctx.db.patch(out?._id ?? fail("expected the outflow"), {
                deletedAt: null,
                updatedAt: outRecord?.written.updatedAt ?? 0,
            });
            await ctx.db.patch(received?._id ?? fail("expected the inflow"), {
                deletedAt: null,
                updatedAt: inRecord?.written.updatedAt ?? 0,
            });
        });

        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(1);
    });

    it("rejects a pending side, another amount, currency or span", async () => {
        const scenarios = [
            { name: "pending inflow", overrides: { status: "pending" as const } },
            { name: "another amount", overrides: { amountMinor: 1300 } },
            { name: "another currency", overrides: { currency: "EUR" } },
            { name: "four days apart", overrides: { transactedAt: at("2027-01-07T15:00:00Z") } },
        ];
        for (const scenario of scenarios) {
            const t = setup();
            const pair = await seedPaymentPair(t);
            await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
            await file(t, pair.card, pair.cardLease, [paymentIn(scenario.overrides)]);

            await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
            await expect(transfersOf(t)).resolves.toHaveLength(0);
        }
    });

    it("rejects a pair on one ledger account, without a liability or from an inactive bank", async () => {
        const sameAccount = setup();
        const same = await seedPaymentPair(sameAccount, { card: { filesInto: "checking" } });
        await file(sameAccount, same.checking, same.checkingLease, [paymentOut()]);
        await file(sameAccount, same.card, same.cardLease, [paymentIn()]);
        await expect(confirmPair(sameAccount, same)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(sameAccount)).resolves.toHaveLength(0);

        const noLiability = setup();
        const plain = await seedPaymentPair(noLiability, {
            accounts: [accountRow("user-1", "checking"), accountRow("user-1", "savings", { name: "Savings" })],
            card: { filesInto: "savings" },
        });
        await file(noLiability, plain.checking, plain.checkingLease, [paymentOut()]);
        await file(noLiability, plain.card, plain.cardLease, [paymentIn()]);
        await expect(confirmPair(noLiability, plain)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(noLiability)).resolves.toHaveLength(0);

        const inactive = setup();
        const relink = await seedPaymentPair(inactive, { card: { status: "relink" } });
        await file(inactive, relink.checking, relink.checkingLease, [paymentOut()]);
        await file(inactive, relink.card, relink.cardLease, [paymentIn()]);
        await expect(confirmPair(inactive, relink)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(inactive)).resolves.toHaveLength(0);

        const untargeted = setup();
        const orphan = await seedPaymentPair(untargeted, { card: { filesInto: null } });
        await file(untargeted, orphan.checking, orphan.checkingLease, [paymentOut()]);
        await file(untargeted, orphan.card, orphan.cardLease, [paymentIn()]);
        await expect(confirmPair(untargeted, orphan)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(untargeted)).resolves.toHaveLength(0);
    });

    it("no longer converts anything while filing", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(transfersOf(t)).resolves.toHaveLength(0);
        await expect(storedEntry(t, pair.userId, await outflowId(pair))).resolves.toMatchObject({ deletedAt: null });
        await expect(storedEntry(t, pair.userId, await inflowId(pair))).resolves.toMatchObject({ deletedAt: null });
        await expect(suggestionsFor(t, pair)).resolves.toHaveLength(1);
    });

    it("reports each transfer leg at the bank's own date", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t, {
            checking: { balance: { asOf: at("2027-01-04T15:00:00Z"), currency: "USD", currentMinor: -1000 } },
        });
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ postedAt: at("2027-01-05T15:00:00Z") })]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "done" });
        const [transfer] = await transfersOf(t);

        const overview = await authenticatedAs(t, pair.owner).query(api.banking.overview, {});
        const view = overview.accounts.find((account) => account.id === pair.checking);

        expect(view?.transferLegs).toStrictEqual([
            {
                convertedDate: at("2027-01-03T15:00:00Z"),
                date: at("2027-01-05T15:00:00Z"),
                transferId: transfer?.localId,
            },
        ]);
        expect(view?.transferLegsComplete).toBeTruthy();
    });

    it("refuses the comparison for a leg paired before the paired date was recorded", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t, {
            checking: { balance: { asOf: at("2027-01-04T15:00:00Z"), currency: "USD", currentMinor: -1000 } },
        });
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ postedAt: at("2027-01-05T15:00:00Z") })]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "done" });
        const record = await bankRecord(t, pair.userId, "bank:stripe:tx_payment");
        if (record === null) {
            throw new Error("expected the outflow record");
        }
        await t.run((ctx) => ctx.db.patch(record._id, { pairedDate: undefined }));

        const overview = await authenticatedAs(t, pair.owner).query(api.banking.overview, {});
        const view = overview.accounts.find((account) => account.id === pair.checking);

        expect(view?.transferLegs).toStrictEqual([]);
        expect(view?.transferLegsComplete).toBeFalsy();
    });

    it("reports a leg posted more than a week before the snapshot", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t, {
            checking: { balance: { asOf: at("2027-01-11T15:00:00Z"), currency: "USD", currentMinor: -1000 } },
        });
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "done" });
        const [transfer] = await transfersOf(t);

        const overview = await authenticatedAs(t, pair.owner).query(api.banking.overview, {});
        const view = overview.accounts.find((account) => account.id === pair.checking);

        // The leg posted eight days before `asOf`; the old lookback dropped it and a moved transfer then showed a gap.
        expect(view?.transferLegs).toStrictEqual([
            {
                convertedDate: at("2027-01-03T15:00:00Z"),
                date: at("2027-01-03T15:00:00Z"),
                transferId: transfer?.localId,
            },
        ]);
        expect(view?.transferLegsComplete).toBeTruthy();
    });

    it("does not pair a card debit with a checking credit", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.card, pair.cardLease, [
            bank({ accountId: "acct_card", amountMinor: -1234, description: "Coffee", id: "tx_purchase" }),
        ]);
        await file(t, pair.checking, pair.checkingLease, [
            bank({ accountId: "acct_checking", amountMinor: 1234, description: "Deposit", id: "tx_deposit" }),
        ]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
        await expect(
            authenticatedAs(t, pair.owner).mutation(api.banking.confirmCardPayment, {
                inflowAmount: 0,
                inflowDate: 0,
                inflowId: await localIdOf(pair.userId, "bank:stripe:tx_deposit"),
                outflowAmount: 0,
                outflowDate: 0,
                outflowId: await localIdOf(pair.userId, "bank:stripe:tx_purchase"),
            })
        ).resolves.toStrictEqual({ kind: "changed" });
    });

    it("ignores entries dated after the clock plus a day", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ transactedAt: at("2027-01-08T15:00:00Z") })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ transactedAt: at("2027-01-08T15:00:00Z") })]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
    });

    it("rejects a confirm after either side was dismissed", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        await expect(dismissPair(t, pair)).resolves.toBeTruthy();

        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("rejects a confirm when a second equal credit arrived", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [
            paymentIn(),
            paymentIn({ description: "Payment received again", id: "tx_credit_again" }),
        ]);

        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("rejects a confirm outside the 45-day window on the server's clock", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ transactedAt: at("2026-11-15T15:00:00Z") })]);
        await file(t, pair.card, pair.cardLease, [paymentIn({ transactedAt: at("2026-11-16T15:00:00Z") })]);

        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("leaves out a recategorized debit and refuses it on confirm", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        const first = await storedEntry(t, pair.userId, await outflowId(pair));
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the outflow"), { categoryId: "salary", updatedAt: NOW + 10 })
        );
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });

    it("keeps a recategorized row ineligible after a bank refresh rewrites its record", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        const first = await storedEntry(t, pair.userId, await outflowId(pair));
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the outflow"), { categoryId: "salary", updatedAt: NOW + 10 })
        );
        // Only the posting stamp moves, so the filer rewrites the record with the row's edited stamp.
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ postedAt: at("2027-01-04T15:00:00Z") })]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_payment")).resolves.toMatchObject({
            userEdited: true,
        });
        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
    });

    it("never suggests a row whose record predates the written stamp", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const record = await bankRecord(t, pair.userId, "bank:stripe:tx_payment");
        if (!record) {
            throw new Error("expected the outflow record");
        }
        // A build before the stamp cannot prove the rest of the row is still the bank's, so it is ineligible rather
        // than falling back to the fields it happens to record.
        await t.run((ctx) =>
            ctx.db.patch(record._id, {
                written: {
                    amount: record.written.amount,
                    categoryId: record.written.categoryId,
                    date: record.written.date,
                    imageKey: record.written.imageKey,
                    note: record.written.note,
                },
            })
        );

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("keeps a legacy record ineligible after a refresh stamps nothing", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const record = await bankRecord(t, pair.userId, "bank:stripe:tx_payment");
        if (record === null) {
            throw new Error("expected the outflow record");
        }
        // A record from before the stamp and the category also cannot prove the user left the row alone.
        await t.run((ctx) =>
            ctx.db.patch(record._id, {
                written: { amount: record.written.amount, date: record.written.date, note: record.written.note },
            })
        );
        const row = await storedEntry(t, pair.userId, await outflowId(pair));
        if (row === null) {
            throw new Error("expected the outflow row");
        }
        await t.run((ctx) => ctx.db.patch(row._id, { categoryId: "salary", updatedAt: NOW + 10 }));
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ postedAt: at("2027-01-04T15:00:00Z") })]);

        const refreshed = await bankRecord(t, pair.userId, "bank:stripe:tx_payment");
        expect(refreshed?.written.updatedAt).toBeUndefined();
        expect(refreshed?.userEdited).toBeTruthy();
        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves a row alone when a dependent split exists", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);
        const outflow = await storedEntry(t, pair.userId, await outflowId(pair));
        await t.run((ctx) =>
            ctx.db.insert("transactionSplits", {
                ...envelope("split-1", pair.userId),
                amount: 12.34,
                categoryId: "groceries",
                sortOrder: 0,
                transactionId: outflow?.localId ?? fail("expected the outflow"),
            })
        );

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("undoes the conversion and voids the credit when the bank voids it", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await convertPair(t, pair, 1234);
        const [transfer] = await transfersOf(t);

        await file(t, pair.card, pair.cardLease, [paymentIn({ amountMinor: 0, status: "void" })]);

        await expect(transfersOf(t)).resolves.toMatchObject([
            { deletedAt: expect.any(Number), localId: transfer?.localId },
        ]);
        await expect(storedEntry(t, pair.userId, await outflowId(pair))).resolves.toMatchObject({
            deletedAt: null,
            restoredAt: expect.any(Number),
            transferId: null,
        });
        await expect(storedEntry(t, pair.userId, await inflowId(pair))).resolves.toMatchObject({
            deletedAt: expect.any(Number),
            transferId: null,
        });
        const outflowRecord = await bankRecord(t, pair.userId, "bank:stripe:tx_payment");
        const inflowRecord = await bankRecord(t, pair.userId, "bank:stripe:tx_credit");
        expect(outflowRecord?.transferId).toBeUndefined();
        expect(outflowRecord?.pairedAt).toBeUndefined();
        expect(inflowRecord?.transferId).toBeUndefined();
        expect(inflowRecord?.status).toBe("void");
        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("undoes the conversion and rewrites the credit when the bank corrects its amount", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await convertPair(t, pair, 10_000);

        await file(t, pair.checking, pair.checkingLease, [paymentOut({ amountMinor: -9000 })]);

        await expect(transfersOf(t)).resolves.toMatchObject([{ deletedAt: expect.any(Number) }]);
        await expect(storedEntry(t, pair.userId, await outflowId(pair))).resolves.toMatchObject({
            amount: 90,
            deletedAt: null,
            transferId: null,
        });
        await expect(storedEntry(t, pair.userId, await inflowId(pair))).resolves.toMatchObject({
            amount: 100,
            deletedAt: null,
            transferId: null,
        });
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_payment")).resolves.toMatchObject({ amount: 90 });
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_credit")).resolves.toMatchObject({ amount: 100 });
    });

    it("undoes the conversion when a corrected date breaks the pairing window", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await convertPair(t, pair, 1234);

        await file(t, pair.card, pair.cardLease, [paymentIn({ transactedAt: at("2027-01-09T15:00:00Z") })]);

        await expect(transfersOf(t)).resolves.toMatchObject([{ deletedAt: expect.any(Number) }]);
        await expect(storedEntry(t, pair.userId, await outflowId(pair))).resolves.toMatchObject({
            deletedAt: null,
            transferId: null,
        });
        await expect(storedEntry(t, pair.userId, await inflowId(pair))).resolves.toMatchObject({
            date: at("2027-01-09T15:00:00Z"),
            deletedAt: null,
            transferId: null,
        });
        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("leaves a transfer the user edited alone when the bank voids a side", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await convertPair(t, pair, 1234);
        const [transfer] = await transfersOf(t);
        await t.run((ctx) =>
            ctx.db.patch(transfer?._id ?? fail("expected the transfer"), {
                note: "Moved it myself",
                updatedAt: (transfer?.updatedAt ?? 0) + 1,
            })
        );

        await file(t, pair.card, pair.cardLease, [paymentIn({ amountMinor: 0, status: "void" })]);

        await expect(transfersOf(t)).resolves.toMatchObject([{ deletedAt: null, note: "Moved it myself" }]);
        await expect(storedEntry(t, pair.userId, await outflowId(pair))).resolves.toMatchObject({
            deletedAt: expect.any(Number),
        });
        await expect(storedEntry(t, pair.userId, await inflowId(pair))).resolves.toMatchObject({
            deletedAt: expect.any(Number),
        });
        await expect(bankRecord(t, pair.userId, "bank:stripe:tx_credit")).resolves.toMatchObject({ status: "void" });
    });

    it("leaves the transfer alone when the other leg's account was disconnected", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await convertPair(t, pair, 1234);
        const [transfer] = await transfersOf(t);

        // Reconnecting starts with both accounts' records gone, so the survivor's pair is no longer whole.
        await t.mutation(internal.banking.removeAccount, { id: pair.card });
        await file(t, pair.checking, pair.checkingLease, [paymentOut({ amountMinor: -9000 })]);

        await expect(transfersOf(t)).resolves.toMatchObject([{ deletedAt: null, localId: transfer?.localId }]);
        await expect(storedEntry(t, pair.userId, await outflowId(pair))).resolves.toMatchObject({
            deletedAt: expect.any(Number),
            transferId: transfer?.localId,
        });
    });

    it("answers a restored converted original with a newer tombstone every client pulls", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 1234);
        const [transfer] = await transfersOf(t);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));
        const restoredAt = (out.deletedAt ?? 0) + 1000;

        await expect(restoreFromPhone(t, pair, out.localId, restoredAt)).resolves.toMatchObject({
            accepted: 0,
            skipped: 1,
        });

        const stored = await storedRowOrFail(t, pair, out.localId);
        expect(stored).toMatchObject({ transferId: transfer?.localId });
        // The era is what a restore is judged by, and it now beats the client's: at the same era a tombstone wins.
        expect(stored.deletedAt).toBeGreaterThanOrEqual(restoredAt);
        expect(stored.seq).toBeGreaterThan(out.seq);
        expect(stored.updatedAt).toBeGreaterThan(out.updatedAt);
        const page = await authenticatedAs(t, pair.owner).query(api.sync.pullSince, { cursor: 0 });
        expect(page.rows.find((row) => row.table === "transactions" && row.localId === out.localId)).toMatchObject({
            deletedAt: stored.deletedAt,
            fields: { transferId: transfer?.localId },
        });
    });

    it("re-emits the tombstone when a stale backup re-queues a converted original live", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 1234);
        const [transfer] = await transfersOf(t);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));

        await expect(
            authenticatedAs(t, pair.owner).mutation(api.sync.push, {
                deviceId: "backup",
                rows: [
                    {
                        deletedAt: null,
                        fields: phoneFields(out, null),
                        localId: out.localId,
                        table: "transactions",
                        updatedAt: out.updatedAt - 5,
                    },
                ],
            })
        ).resolves.toMatchObject({ accepted: 0, skipped: 1 });

        const stored = await storedRowOrFail(t, pair, out.localId);
        expect(stored.deletedAt).toStrictEqual(expect.any(Number));
        expect(stored.transferId).toBe(transfer?.localId);
        expect(stored.seq).toBeGreaterThan(out.seq);
        // The old row lost anyway; the fresh tombstone is what stops the phone from staying live.
        const page = await authenticatedAs(t, pair.owner).query(api.sync.pullSince, { cursor: out.seq });
        expect(page.rows.find((row) => row.table === "transactions" && row.localId === out.localId)).toMatchObject({
            deletedAt: stored.deletedAt,
            seq: stored.seq,
        });
    });

    it("refuses an offline edit and delete of a converted original so the undo restores the stored amount", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 10_000);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));

        await expect(
            authenticatedAs(t, pair.owner).mutation(api.sync.push, {
                deviceId: "phone",
                rows: [
                    {
                        deletedAt: (out.deletedAt ?? 0) + 500,
                        fields: { ...phoneFields(out, null), amount: 125 },
                        localId: out.localId,
                        table: "transactions",
                        updatedAt: out.updatedAt + 5,
                    },
                ],
            })
        ).resolves.toMatchObject({ accepted: 0, skipped: 1 });

        await expect(storedEntry(t, pair.userId, out.localId)).resolves.toMatchObject({
            amount: 100,
            deletedAt: expect.any(Number),
        });

        // The bank voids the credit, which undoes the conversion and lifts the stored row, not the offline edit.
        await file(t, pair.card, pair.cardLease, [paymentIn({ amountMinor: 0, status: "void" })]);

        await expect(storedEntry(t, pair.userId, out.localId)).resolves.toMatchObject({
            amount: 100,
            deletedAt: null,
            transferId: null,
        });
    });

    it("still refuses a restore after the bank account is disconnected", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 1234);
        const [transfer] = await transfersOf(t);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));
        await t.mutation(internal.banking.removeAccount, { id: pair.card });
        await expect(t.run((ctx) => ctx.db.query("convertedPayments").collect())).resolves.toHaveLength(2);

        await expect(restoreFromPhone(t, pair, out.localId, (out.deletedAt ?? 0) + 1000)).resolves.toMatchObject({
            accepted: 0,
            skipped: 1,
        });
        await expect(storedEntry(t, pair.userId, out.localId)).resolves.toMatchObject({
            deletedAt: expect.any(Number),
            transferId: transfer?.localId,
        });
    });

    it("re-emits one tombstone for a batch that repeats a converted original", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 1234);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));
        const before = await nextSeqOf(t, pair.userId);
        const stale = {
            deletedAt: null,
            fields: phoneFields(out, null),
            localId: out.localId,
            table: "transactions" as const,
            updatedAt: out.updatedAt - 5,
        };

        await expect(
            authenticatedAs(t, pair.owner).mutation(api.sync.push, {
                deviceId: "backup",
                rows: [stale, { ...stale, deletedAt: (out.deletedAt ?? 0) + 200 }],
            })
        ).resolves.toMatchObject({
            accepted: 0,
            nextSeq: (before?.nextSeq ?? 0) + 1,
            skipped: 2,
        });
    });

    it("never lowers a converted original's era when a stale copy follows a fast-clock push", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 1234);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));
        const fastEra = (out.deletedAt ?? 0) + 100_000;

        await restoreFromPhone(t, pair, out.localId, fastEra);
        await restoreFromPhone(t, pair, out.localId, (out.deletedAt ?? 0) + 1);

        // The device that pulled the fast era must still accept the undo's restore, which stamps past this one.
        const stored = await storedRowOrFail(t, pair, out.localId);
        expect(stored.deletedAt ?? 0).toBeGreaterThanOrEqual(fastEra);
    });

    it("lifts the era for every repeat of a converted original in one batch", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 1234);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));
        const low = (out.deletedAt ?? 0) + 1;
        const high = (out.deletedAt ?? 0) + 100_000;
        const row = {
            deletedAt: low,
            fields: phoneFields(out, null),
            localId: out.localId,
            table: "transactions" as const,
            updatedAt: out.updatedAt + 1,
        };

        await authenticatedAs(t, pair.owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [row, { ...row, deletedAt: high }],
        });

        const stored = await storedRowOrFail(t, pair, out.localId);
        expect(stored.deletedAt ?? 0).toBeGreaterThanOrEqual(high);
    });

    it("accepts a backup restore of a transfer fee, which has no converted payment record", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await insertEntry(
            t,
            transactionRow(pair.userId, "fee-1", {
                deletedAt: NOW - 1000,
                feeForId: "purchase-1",
                transferId: "transfer-1",
            })
        );

        // The fee carries the transfer's id like the originals do, yet no conversion owns it.
        await expect(restoreFromPhone(t, pair, "fee-1", NOW, "transfer-1")).resolves.toMatchObject({
            accepted: 1,
            skipped: 0,
        });
        await expect(storedEntry(t, pair.userId, "fee-1")).resolves.toMatchObject({
            deletedAt: null,
            transferId: "transfer-1",
        });
    });

    it("keeps the transfer id when an offline delete of a converted original lands", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        await grantPro(t, pair.owner);
        await convertPair(t, pair, 1234);
        const [transfer] = await transfersOf(t);
        const out = await storedRowOrFail(t, pair, await outflowId(pair));
        const deletedAt = (out.deletedAt ?? 0) + 500;

        await expect(deleteFromPhone(t, pair, out.localId, deletedAt, out.updatedAt + 5)).resolves.toMatchObject({
            accepted: 0,
            skipped: 1,
        });

        // The payload said null, but the conversion still owns the row, so Recently Deleted keeps hiding it.
        await expect(storedEntry(t, pair.userId, out.localId)).resolves.toMatchObject({
            deletedAt,
            transferId: transfer?.localId,
        });
    });

    it("does not suggest once an equal debit falls past the entry cap", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        // The older twin is still inside the window, but the page fills with newer entries before reaching it, so
        // the checking account's coverage is incomplete and nothing filed into it may pair.
        await file(t, pair.checking, pair.checkingLease, [
            paymentOut({ id: "tx_payment_old", transactedAt: at("2026-12-29T15:00:00Z") }),
        ]);
        await t.run(async (ctx) => {
            for (let index = 0; index < 199; index += 1) {
                await ctx.db.insert("bankEntries", {
                    amount: 5 + index,
                    bankAccountId: pair.checking,
                    date: NOW + 2 * 86_400_000 + index,
                    key: `bank:stripe:filler_${index}`,
                    localId: `filler_${index}`,
                    note: "Filler",
                    origin: "filed",
                    status: "pending",
                    userId: pair.userId,
                    written: { amount: 5 + index, date: NOW + 2 * 86_400_000 + index, note: "Filler" },
                });
            }
        });
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
    });

    it("suggests nothing when one of two checking accounts hits the entry cap", async () => {
        const t = setup();
        const pair = await seedPaymentPair(t);
        const other = await insertBank(t, pair.userId, {
            accountId: "acct_checking_b",
            filesInto: "checking",
            kind: "cash",
            last4: "1111",
            name: "Checking B",
        });
        const otherLease = await claimLease(t, other);
        await file(t, pair.checking, pair.checkingLease, [paymentOut()]);
        await file(t, other, otherLease, [
            paymentOut({ accountId: "acct_checking_b", id: "tx_payment_b", transactedAt: at("2026-12-29T15:00:00Z") }),
        ]);
        // The second account's page fills with newer entries, so the equal debit it holds may not be all it has.
        await t.run(async (ctx) => {
            for (let index = 0; index < 199; index += 1) {
                await ctx.db.insert("bankEntries", {
                    amount: 5 + index,
                    bankAccountId: other,
                    date: NOW + 2 * 86_400_000 + index,
                    key: `bank:stripe:other_filler_${index}`,
                    localId: `other_filler_${index}`,
                    note: "Filler",
                    origin: "filed",
                    status: "pending",
                    userId: pair.userId,
                    written: { amount: 5 + index, date: NOW + 2 * 86_400_000 + index, note: "Filler" },
                });
            }
        });
        await file(t, pair.card, pair.cardLease, [paymentIn()]);

        await expect(suggestionsFor(t, pair)).resolves.toStrictEqual([]);
        await expect(confirmPair(t, pair)).resolves.toStrictEqual({ kind: "changed" });
        await expect(transfersOf(t)).resolves.toHaveLength(0);
    });
});
describe("bank transaction linking", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("links the Apple Pay row the user already logged instead of filing a second one", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "apple-pay", {
                date: at("2027-01-02T15:00:00Z"),
                day: at("2027-01-02T00:00:00Z"),
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank()]);

        const rows = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            amount: 12.34,
            categoryId: "groceries",
            date: at("2027-01-02T15:00:00Z"),
            deviceId: "phone",
            localId: "apple-pay",
            note: "Coffee",
            updatedAt: 1,
        });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: "apple-pay",
            origin: "linked",
        });
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1000);
    });

    it("files a new row when the user's row is outside the match window", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "old-coffee", {
                date: at("2026-12-29T15:00:00Z"),
                day: at("2026-12-29T00:00:00Z"),
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank()]);

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(2);
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: await localIdOf("user-1", "bank:stripe:tx_1"),
            origin: "filed",
        });
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1001);
    });

    it("files a new row when the currency or the direction differs", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "apple-pay", {
                date: at("2027-01-02T15:00:00Z"),
                day: at("2027-01-02T00:00:00Z"),
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ currency: "EUR", id: "tx_1" }), bank({ amountMinor: 1234, id: "tx_2" })]);

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(3);
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({ origin: "filed" });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_2")).resolves.toMatchObject({ origin: "filed" });
    });

    it("leaves a row already linked to one bank transaction alone", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "apple-pay", {
                date: at("2027-01-02T15:00:00Z"),
                day: at("2027-01-02T00:00:00Z"),
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ id: "tx_1" })]);
        await file(t, id, lease, [bank({ id: "tx_2" })]);

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(2);
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: "apple-pay",
            origin: "linked",
        });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_2")).resolves.toMatchObject({
            localId: await localIdOf("user-1", "bank:stripe:tx_2"),
            origin: "filed",
        });
    });

    it("prefers the merchant match over a closer date", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "bookstore", {
                date: at("2027-01-03T15:00:00Z"),
                day: at("2027-01-03T00:00:00Z"),
                note: "Bookstore",
            })
        );
        await insertEntry(
            t,
            transactionRow("user-1", "coffee", {
                date: at("2027-01-01T15:00:00Z"),
                day: at("2027-01-01T00:00:00Z"),
                note: "Blue Coffee",
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank()]);

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(2);
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: "coffee",
            origin: "linked",
        });
        await expect(storedEntry(t, "user-1", "bookstore")).resolves.toMatchObject({
            date: at("2027-01-03T15:00:00Z"),
            note: "Bookstore",
        });
    });

    it("files a linked row into the bank's account and gives it a fresh seq", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "apple-pay", {
                accountId: null,
                date: at("2027-01-02T15:00:00Z"),
                day: at("2027-01-02T00:00:00Z"),
                updatedAt: 5,
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank()]);

        await expect(storedEntry(t, "user-1", "apple-pay")).resolves.toMatchObject({
            accountId: "checking",
            amount: 12.34,
            date: at("2027-01-02T15:00:00Z"),
            seq: 1000,
            updatedAt: 7,
        });
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1001);
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: "apple-pay",
            origin: "linked",
        });
    });

    it("alerts a live phone on the first filing however many switched-off rows sit before it", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        const day = 24 * 60 * 60 * 1000;
        await t.run(async (ctx) => {
            for (let index = 0; index < 20; index += 1) {
                await ctx.db.insert("reviewPushTargets", {
                    alertedAt: NOW - 2 * day,
                    deviceId: `old-${index}`,
                    environment: "production",
                    userId: owner.userId,
                });
                await ctx.db.insert("reviewPushTargets", {
                    alertedAt: NOW - 1000,
                    deviceId: `fresh-${index}`,
                    environment: "production",
                    userId: owner.userId,
                });
            }
            await ctx.db.insert("reviewPushTargets", {
                deviceId: "phone",
                environment: "production",
                token: "a".repeat(64),
                userId: owner.userId,
            });
        });
        const id = await insertBank(t, owner.userId);
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ id: "tx_a" })]);

        const rows = await t.run((ctx) => ctx.db.query("reviewPushTargets").collect());
        expect(rows.filter((row) => row.deviceId.startsWith("old-"))).toHaveLength(0);
        expect(rows.filter((row) => row.deviceId.startsWith("fresh-"))).toHaveLength(20);
        expect(rows.find((row) => row.deviceId === "phone")?.alertedAt).toBeGreaterThanOrEqual(NOW);
    });

    it("keeps the bank's account link when a phone confirms the auto-logged row it never refreshed", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await insertEntry(
            t,
            transactionRow(owner.userId, "apple-pay", {
                accountId: null,
                date: at("2027-01-02T15:00:00Z"),
                day: at("2027-01-02T00:00:00Z"),
                unreviewed: true,
                updatedAt: 5,
            })
        );
        const before = await storedEntry(t, owner.userId, "apple-pay");
        if (!before) {
            throw new Error("expected the logged entry");
        }
        const id = await insertBank(t, owner.userId);
        await file(t, id, await claimLease(t, id), [bank()]);

        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: "tablet",
            rows: [
                {
                    deletedAt: null,
                    fields: {
                        accountId: null,
                        amount: before.amount,
                        amountUsd: before.amountUsd,
                        categoryId: before.categoryId,
                        currency: before.currency,
                        customColor: null,
                        date: before.date,
                        day: before.day,
                        details: null,
                        emoji: null,
                        exchangeRate: before.exchangeRate,
                        exchangeRateType: null,
                        icon: null,
                        imageColor: null,
                        imageKey: null,
                        income: before.income,
                        month: before.month,
                        note: before.note,
                        onceRecurring: false,
                        recurringCoefficient: 1,
                        recurringEndDate: null,
                        recurringType: 0,
                        unreviewed: false,
                    },
                    localId: "apple-pay",
                    table: "transactions",
                    updatedAt: before.updatedAt + 1,
                },
            ],
        });

        await expect(storedEntry(t, owner.userId, "apple-pay")).resolves.toMatchObject({ accountId: "checking" });
    });

    it("settles a repriced subscription occurrence instead of filing a second charge", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "streaming", {
                amount: 9.99,
                amountUsd: 9.99,
                date: at("2027-01-01T15:00:00Z"),
                day: at("2027-01-01T00:00:00Z"),
                note: "Streaming",
                onceRecurring: true,
                recurringType: 3,
                updatedAt: 7,
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ amountMinor: -1299, description: "Streaming" })]);

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(1);
        await expect(storedEntry(t, "user-1", "streaming")).resolves.toMatchObject({
            amount: 12.99,
            amountUsd: 12.99,
            date: at("2027-01-03T15:00:00Z"),
            day: at("2027-01-03T00:00:00Z"),
            month: at("2027-01-01T00:00:00Z"),
            note: "Streaming",
            seq: 1000,
            updatedAt: 9,
        });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            amount: 12.99,
            date: at("2027-01-03T15:00:00Z"),
            localId: "streaming",
            origin: "linked",
        });
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1001);
    });

    it("files a new row when a price change is not the same merchant", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "streaming", {
                amount: 9.99,
                amountUsd: 9.99,
                date: at("2027-01-01T15:00:00Z"),
                day: at("2027-01-01T00:00:00Z"),
                note: "Streaming",
                onceRecurring: true,
                recurringType: 3,
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ amountMinor: -1299, description: "Coffee" })]);

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(2);
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: await localIdOf("user-1", "bank:stripe:tx_1"),
            origin: "filed",
        });
    });

    it("files a new row when the merchant only shares a word with a recurring one", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "apple", {
                amount: 8,
                amountUsd: 8,
                date: at("2027-01-01T15:00:00Z"),
                day: at("2027-01-01T00:00:00Z"),
                note: "Apple",
                onceRecurring: true,
                recurringType: 3,
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ amountMinor: -1200, description: "Pineapple" })]);

        await expect(storedEntry(t, "user-1", "apple")).resolves.toMatchObject({
            amount: 8,
            date: at("2027-01-01T15:00:00Z"),
        });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: await localIdOf("user-1", "bank:stripe:tx_1"),
            origin: "filed",
        });
        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(2);
    });

    it("files a repriced subscription into the bank's account when the row had none", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "streaming", {
                accountId: null,
                amount: 9.99,
                amountUsd: 9.99,
                date: at("2027-01-01T15:00:00Z"),
                day: at("2027-01-01T00:00:00Z"),
                note: "Streaming",
                onceRecurring: true,
                recurringType: 3,
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await file(t, id, lease, [bank({ amountMinor: -1299, description: "Streaming" })]);

        await expect(storedEntry(t, "user-1", "streaming")).resolves.toMatchObject({
            accountId: "checking",
            amount: 12.99,
            date: at("2027-01-03T15:00:00Z"),
        });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: "streaming",
            origin: "linked",
            written: { amount: 12.99, date: at("2027-01-03T15:00:00Z"), note: "Streaming" },
        });
    });

    it("never deletes a linked row on void but still deletes a filed one", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "apple-pay", {
                date: at("2027-01-02T15:00:00Z"),
                day: at("2027-01-02T00:00:00Z"),
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ id: "tx_1" })]);
        await file(t, id, lease, [bank({ amountMinor: -500, description: "Lunch", id: "tx_2" })]);

        await file(t, id, lease, [bank({ amountMinor: 0, id: "tx_1", status: "void" })]);
        await file(t, id, lease, [bank({ amountMinor: 0, id: "tx_2", status: "void" })]);

        const linkedRow = await storedEntry(t, "user-1", "apple-pay");
        expect(linkedRow?.deletedAt).toBeNull();
        const filedRow = await storedEntry(t, "user-1", await localIdOf("user-1", "bank:stripe:tx_2"));
        expect(filedRow?.deletedAt).toBeGreaterThanOrEqual(NOW);
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            localId: "apple-pay",
            origin: "linked",
            status: "void",
        });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_2")).resolves.toMatchObject({
            origin: "filed",
            status: "void",
        });
    });

    it("moves a linked row's amount with the bank but keeps the date the user logged", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await insertEntry(
            t,
            transactionRow("user-1", "apple-pay", {
                date: at("2027-01-02T15:00:00Z"),
                day: at("2027-01-02T00:00:00Z"),
            })
        );
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ amountMinor: -1234, status: "pending" })]);

        await file(t, id, lease, [bank({ amountMinor: -1500, status: "posted" })]);

        await expect(storedEntry(t, "user-1", "apple-pay")).resolves.toMatchObject({
            amount: 15,
            amountUsd: 15,
            date: at("2027-01-02T15:00:00Z"),
            day: at("2027-01-02T00:00:00Z"),
            seq: 1000,
            updatedAt: 3,
        });
        await expect(bankRecord(t, "user-1", "bank:stripe:tx_1")).resolves.toMatchObject({
            amount: 15,
            date: at("2027-01-03T15:00:00Z"),
            origin: "linked",
        });
        expect((await nextSeqOf(t, "user-1"))?.nextSeq).toBe(1001);
    });
});

const fail = (message: string): never => {
    throw new Error(message);
};

describe("bank filing guards", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("files nothing under a lease the account no longer holds", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        await claimLease(t, id);

        await expect(file(t, id, "another-pull", [bank()])).resolves.toBeFalsy();

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(0);
    });

    it("files nothing for an account whose user is being deleted", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await t.run((ctx) =>
            ctx.db.insert("accountDeletionJobs", {
                errorCode: null,
                expiresAt: NOW + 60_000,
                googleReceiptChallengeHash: null,
                googleReceiptDigest: null,
                phase: "providersRevoked",
                provider: "credentialOnly",
                secretHash: "hash",
                userId: "user-1",
            })
        );

        await expect(file(t, id, lease, [bank()])).resolves.toBeFalsy();

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(0);
    });

    it("keeps the cursor when the user has no synced ledger", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId, { sync: false });
        const id = await insertBank(t, owner.userId);
        vi.stubGlobal("fetch", stripeFetch());

        await expect(t.action(internal.banking.pull, { id })).resolves.toBeNull();

        const row = await t.run((ctx) => ctx.db.get(id));
        expect(row?.cursor).toBeUndefined();
        expect(row?.pullLease).toBeUndefined();
        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("syncState").collect())).resolves.toHaveLength(0);
    });
});

describe("bank accounts", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("answers a signed-out live query with null, never an empty bank list", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        await insertBank(t, owner.userId);

        await expect(
            authenticatedAs(t, { ...owner, sessionId: "revoked" }).query(api.banking.overviewV2, {})
        ).resolves.toBeNull();
        await expect(t.query(api.banking.overviewV2, {})).resolves.toBeNull();
        await expect(
            authenticatedAs(t, { ...owner, sessionId: "revoked" }).query(api.banking.overview, {})
        ).rejects.toThrow();
    });

    it("lists the same bank overview through overviewV2 as overview for a live session", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        await insertBank(t, owner.userId);

        const [legacy, live] = await Promise.all([
            authenticatedAs(t, owner).query(api.banking.overview, {}),
            authenticatedAs(t, owner).query(api.banking.overviewV2, {}),
        ]);
        expect(live).toStrictEqual(legacy);
    });

    it("creates an account at link time when no ledger account matches by name", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);

        await t.mutation(internal.banking.saveAccounts, {
            accounts: [
                {
                    balance: null,
                    balances: false,
                    id: "acct_1",
                    connection: "acct_1",
                    institution: "Chase",
                    kind: "credit",
                    last4: "9999",
                    name: "Sapphire",
                    status: "active",
                },
            ],
            grant: null,
            provider: "stripe",
            repair: false,
            userId: owner.userId,
        });

        const localId = await localIdOf(owner.userId, "bank-account:stripe:acct_1");
        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(row?.filesInto).toBe(localId);
        const created = await t.run((ctx) =>
            ctx.db
                .query("accounts")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", localId))
                .unique()
        );
        expect(created).toMatchObject({
            currency: "USD",
            deviceId: "bank",
            kind: "liability",
            name: "Chase Sapphire ••9999",
            seq: 1000,
        });
        expect(created?.updatedAt).toBeGreaterThanOrEqual(NOW);
        expect((await nextSeqOf(t, owner.userId))?.nextSeq).toBe(1001);
    });

    it("creates a new account for a card that only shares its bank with a ledger account", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId, {
            accounts: [accountRow(owner.userId, "chase-checking", { name: "Chase Checking" })],
        });

        await t.mutation(internal.banking.saveAccounts, {
            accounts: [
                {
                    balance: null,
                    balances: false,
                    id: "acct_1",
                    connection: "acct_1",
                    institution: "Chase",
                    kind: "credit",
                    last4: "9999",
                    name: "Sapphire",
                    status: "active",
                },
            ],
            grant: null,
            provider: "stripe",
            repair: false,
            userId: owner.userId,
        });

        const localId = await localIdOf(owner.userId, "bank-account:stripe:acct_1");
        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(row?.filesInto).toBe(localId);
        const created = await t.run((ctx) =>
            ctx.db
                .query("accounts")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", localId))
                .unique()
        );
        expect(created).toMatchObject({ kind: "liability", name: "Chase Sapphire ••9999" });
        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(2);
    });

    it("creates a new account for a card whose issuer only shares its name with a ledger account", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId, {
            accounts: [accountRow(owner.userId, "chase-checking", { name: "Chase Checking" })],
        });

        await t.mutation(internal.banking.saveAccounts, {
            accounts: [
                {
                    balance: null,
                    balances: false,
                    id: "acct_1",
                    connection: "acct_1",
                    institution: "Chase",
                    kind: "credit",
                    last4: null,
                    name: "Visa",
                    status: "active",
                },
            ],
            grant: null,
            provider: "stripe",
            repair: false,
            userId: owner.userId,
        });

        const localId = await localIdOf(owner.userId, "bank-account:stripe:acct_1");
        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(row?.filesInto).toBe(localId);
        const created = await t.run((ctx) =>
            ctx.db
                .query("accounts")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", localId))
                .unique()
        );
        expect(created).toMatchObject({ name: "Chase Visa" });
        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(2);
    });

    it("files into a ledger account that keeps the card's last four digits", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId, {
            accounts: [accountRow(owner.userId, "sapphire", { name: "Sapphire 9999" })],
        });

        await t.mutation(internal.banking.saveAccounts, {
            accounts: [
                {
                    balance: null,
                    balances: false,
                    id: "acct_1",
                    connection: "acct_1",
                    institution: "Chase",
                    kind: "credit",
                    last4: "9999",
                    name: "Sapphire",
                    status: "active",
                },
            ],
            grant: null,
            provider: "stripe",
            repair: false,
            userId: owner.userId,
        });

        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(row?.filesInto).toBe("sapphire");
        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(1);
    });

    it("files into a ledger account whose name matches and never creates a second one on relink", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        const linked: BankAccount = {
            balance: null,
            balances: false,
            id: "acct_1",
            connection: "acct_1",
            institution: "Bank",
            kind: "cash",
            last4: "4242",
            name: "checking",
            status: "active",
        };
        await t.mutation(internal.banking.saveAccounts, {
            accounts: [linked],
            grant: null,
            provider: "stripe",
            repair: false,
            userId: owner.userId,
        });

        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(row?.filesInto).toBe("checking");
        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(1);

        await t.mutation(internal.banking.removeAccount, { id: row?._id ?? fail("expected a linked account") });
        await t.mutation(internal.banking.saveAccounts, {
            accounts: [linked],
            grant: null,
            provider: "stripe",
            repair: false,
            userId: owner.userId,
        });

        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(1);
        const relinked = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(relinked?.filesInto).toBe("checking");
    });

    it("creates its own account when another live feed already files into the match", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId, {
            accounts: [accountRow(owner.userId, "checking", { name: "Chase Checking" })],
        });
        await insertBank(t, owner.userId, {
            accountId: "acct_stripe",
            filesInto: "checking",
            name: "Chase Checking",
            last4: "4242",
            provider: "stripe",
        });

        await t.mutation(internal.banking.saveAccounts, {
            accounts: [
                {
                    balance: null,
                    balances: false,
                    id: "acct_plaid",
                    connection: "item_1",
                    institution: "Chase",
                    kind: "cash",
                    last4: "4242",
                    name: "Chase Checking",
                    status: "active",
                },
            ],
            grant: null,
            provider: "plaid",
            repair: false,
            userId: owner.userId,
        });

        const own = await localIdOf(owner.userId, "bank-account:plaid:acct_plaid");
        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "plaid").eq("accountId", "acct_plaid"))
                .unique()
        );
        expect(row?.filesInto).toBe(own);
        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(2);
    });

    it("gives the second account of one link its own ledger account", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        const linked = (id: string): BankAccount => ({
            balance: null,
            balances: false,
            connection: "item_1",
            id,
            institution: "Chase",
            kind: "cash",
            last4: "4242",
            name: "checking",
            status: "active",
        });

        await t.mutation(internal.banking.saveAccounts, {
            accounts: [linked("acct_1"), linked("acct_2")],
            grant: null,
            provider: "plaid",
            repair: false,
            userId: owner.userId,
        });

        const rows = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_userId", (q) => q.eq("userId", owner.userId))
                .collect()
        );
        const filesInto = new Map(rows.map((row) => [row.accountId, row.filesInto]));
        expect(filesInto.get("acct_1")).toBe("checking");
        expect(filesInto.get("acct_2")).toBe(await localIdOf(owner.userId, "bank-account:plaid:acct_2"));
        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(2);
    });

    it("refuses to save accounts for a user whose deletion already finished", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        await deleteAuthUser(t, owner.userId);

        await expect(
            t.mutation(internal.banking.saveAccounts, {
                accounts: [
                    {
                        balance: null,
                        balances: false,
                        id: "acct_1",
                        connection: "acct_1",
                        institution: "Chase",
                        kind: "credit",
                        last4: "9999",
                        name: "Sapphire",
                        status: "active",
                    },
                ],
                grant: null,
                provider: "stripe",
                repair: false,
                userId: owner.userId,
            })
        ).resolves.toStrictEqual({ kind: "refused" });
        await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("accounts").collect())).resolves.toHaveLength(1);
    });

    it("starts filing into a live account the user picks", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId, {
            accounts: [
                accountRow(owner.userId, "checking"),
                accountRow(owner.userId, "savings", { name: "Savings", sortOrder: 1 }),
                { ...accountRow(owner.userId, "gone"), deletedAt: 1 },
            ],
        });
        await t.run((ctx) =>
            ctx.db.insert("accounts", {
                ...accountRow(`${owner.userId}:3f8b5c1e-6b0f-4e2a-9b31-0b3c8a7d4e21`, "work"),
                name: "Work",
            })
        );
        const id = await insertBank(t, owner.userId);

        await expect(
            authenticatedAs(t, owner).mutation(api.banking.setFilesInto, { accountId: "savings", id })
        ).resolves.toBeTruthy();
        await expect(authenticatedAs(t, owner).query(api.banking.overview, {})).resolves.toMatchObject({
            accounts: [{ filesInto: "savings" }],
        });

        await expect(
            authenticatedAs(t, owner).mutation(api.banking.setFilesInto, { accountId: "gone", id })
        ).resolves.toBeFalsy();
        await expect(
            authenticatedAs(t, owner).mutation(api.banking.setFilesInto, { accountId: "checking", id })
        ).resolves.toBeTruthy();
        await expect(
            authenticatedAs(t, owner).mutation(api.banking.setFilesInto, { accountId: "work", id })
        ).resolves.toBeFalsy();
        await expect(t.run((ctx) => ctx.db.get(id))).resolves.toMatchObject({ filesInto: "checking" });
    });

    it("relinks without duplicating entries and keeps the edits made between the two links", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank(), bank({ id: "tx_2", description: "Lunch" })]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        const first = await storedEntry(t, "user-1", localId);
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the first entry"), { amount: 7, updatedAt: 700 })
        );

        await t.mutation(internal.banking.removeAccount, { id });
        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(2);

        const again = await insertBank(t, "user-1");
        const relinkedLease = await claimLease(t, again);
        await file(t, again, relinkedLease, [bank(), bank({ id: "tx_2", description: "Lunch" })]);

        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(2);
        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ amount: 7, updatedAt: 700 });
        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(2);
    });

    it("keeps a user's edit when a relink replays the report the row was filed from", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ amountMinor: -1000 })]);
        const localId = await localIdOf("user-1", "bank:stripe:tx_1");
        const first = await storedEntry(t, "user-1", localId);
        await t.run((ctx) =>
            ctx.db.patch(first?._id ?? fail("expected the first entry"), {
                amount: 12,
                amountUsd: 12,
                updatedAt: 700,
            })
        );

        await t.mutation(internal.banking.removeAccount, { id });
        const again = await insertBank(t, "user-1");
        const relinkedLease = await claimLease(t, again);
        await file(t, again, relinkedLease, [bank({ amountMinor: -1000 })]);
        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ amount: 12, amountUsd: 12 });

        await file(t, again, relinkedLease, [bank({ amountMinor: -1400 })]);
        await expect(storedEntry(t, "user-1", localId)).resolves.toMatchObject({ amount: 12, amountUsd: 12 });
    });
});

describe("bank unlink", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const stubDisconnect = () => {
        const original = bankingProviders.stripe;
        const calls: BankAccountRef[] = [];
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            disconnect: (ref: BankAccountRef) => {
                                calls.push(ref);
                                return Effect.void;
                            },
                        }))
                    )
                )
            ),
        };
        return {
            calls,
            restore: () => {
                bankingProviders.stripe = original;
            },
        };
    };

    it("keeps a shared connection open until its last row unlinks", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        const grant = await sealedGrant(t, "access_1");
        const first = await insertBank(t, owner.userId, {
            accountId: "acct_1",
            connection: "item_1",
            grant,
        });
        const second = await insertBank(t, owner.userId, {
            accountId: "acct_2",
            connection: "item_1",
            grant,
            name: "Checking",
        });
        const { calls, restore } = stubDisconnect();
        try {
            await expect(authenticatedAs(t, owner).action(api.banking.unlink, { id: first })).resolves.toBeTruthy();
            expect(calls).toStrictEqual([]);
            await expect(t.run((ctx) => ctx.db.get(first))).resolves.toBeNull();
            await expect(t.run((ctx) => ctx.db.get(second))).resolves.not.toBeNull();

            await expect(authenticatedAs(t, owner).action(api.banking.unlink, { id: second })).resolves.toBeTruthy();
            expect(calls).toStrictEqual([{ grant: "access_1", id: "acct_2" }]);
            await expect(t.run((ctx) => ctx.db.get(second))).resolves.toBeNull();
        } finally {
            restore();
        }
    });

    it("hands the provider the plaintext of a sealed grant", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const account: BankAccount = {
            balance: null,
            balances: false,
            connection: "item_1",
            id: "acct_1",
            institution: "Chase",
            kind: "credit",
            last4: "9999",
            name: "Sapphire",
            status: "active",
        };
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            finishLink: () => Effect.succeed({ accounts: [account], grant: "access_1" }),
                        }))
                    )
                )
            ),
        };
        try {
            await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: null,
                sessionId: "fcs_1",
            });
        } finally {
            bankingProviders.stripe = original;
        }

        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(row?.grant).not.toBe("access_1");

        const { calls, restore } = stubDisconnect();
        try {
            await expect(
                authenticatedAs(t, owner).action(api.banking.unlink, {
                    id: row?._id ?? fail("expected the link to insert the account"),
                })
            ).resolves.toBeTruthy();
        } finally {
            restore();
        }
        expect(calls).toStrictEqual([{ grant: "access_1", id: "acct_1" }]);
    });

    it("disconnects a shared connection once when the account is deleted", async () => {
        configureStripe();
        const calls: BankAccountRef[] = [];
        const forgotten: string[][] = [];
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            disconnect: (ref: BankAccountRef) => {
                                calls.push(ref);
                                return Effect.void;
                            },
                            forgetUser: (_userId: string, holders: readonly string[]) => {
                                forgotten.push([...holders]);
                                return Effect.void;
                            },
                        }))
                    )
                )
            ),
        };
        try {
            await runEdge(
                forgetBankUser(
                    "user-1",
                    [{ holder: "cus_1", provider: "stripe" }],
                    [
                        { accountId: "acct_1", connection: "item_1", grant: "access_1", provider: "stripe" },
                        { accountId: "acct_2", connection: "item_1", grant: "access_1", provider: "stripe" },
                    ]
                ).pipe(Effect.provide(outboundHttp))
            );
        } finally {
            bankingProviders.stripe = original;
        }

        expect(calls).toStrictEqual([{ grant: "access_1", id: "acct_1" }]);
        expect(forgotten).toStrictEqual([["cus_1"]]);
    });

    it("deletes the records in batches and leaves the filed entries alone", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank()]);
        await t.run(async (ctx) => {
            for (let n = 0; n < PURGE_BATCH; n += 1) {
                await ctx.db.insert("bankEntries", {
                    amount: 1,
                    bankAccountId: id,
                    date: NOW,
                    key: `bank:stripe:extra_${n}`,
                    localId: `extra-${n}`,
                    note: "Extra",
                    origin: "filed",
                    status: "posted",
                    userId: "user-1",
                    written: { amount: 1, date: NOW, note: "Extra" },
                });
            }
        });

        await t.mutation(internal.banking.removeAccount, { id });
        await t.finishAllScheduledFunctions(vi.runAllTimers);

        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(1);
    });

    it("purges the records but keeps the bank rows until their provider disconnects", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        const id = await insertBank(t, owner.userId);
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank()]);

        const { resumeSecret } = await authenticatedAs(t, owner).mutation(api.accountDeletion.prepare, {});
        await t.mutation(api.accountDeletion.recordAppleRevocation, { resumeSecret });
        for (let step = 0; step < 20; step += 1) {
            const status = await t.mutation(api.accountDeletion.advance, { resumeSecret });
            if (status.phase === "purged") {
                break;
            }
        }

        await expect(t.run((ctx) => ctx.db.query("bankEntries").collect())).resolves.toHaveLength(0);
        await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toHaveLength(1);
    });

    it("hands the plaintext grant to the provider and drops the bank rows with the billing erase", async () => {
        configurePlaid();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await insertBank(t, owner.userId, {
            accountId: "acct_plaid",
            connection: "item_1",
            grant: await sealedGrant(t, "access_1"),
            provider: "plaid",
        });
        const calls: BankAccountRef[] = [];
        const original = bankingProviders.plaid;
        bankingProviders.plaid = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            disconnect: (ref: BankAccountRef) => {
                                calls.push(ref);
                                return Effect.void;
                            },
                        }))
                    )
                )
            ),
        };
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => Response.json({ deletion_errors: [] }))
        );
        try {
            const { resumeSecret } = await authenticatedAs(t, owner).mutation(api.accountDeletion.prepare, {});
            await t.mutation(api.accountDeletion.recordAppleRevocation, { resumeSecret });
            for (let step = 0; step < 20; step += 1) {
                const status = await t.mutation(api.accountDeletion.advance, { resumeSecret });
                if (status.phase === "purged") {
                    break;
                }
            }
            await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toHaveLength(1);

            await expect(t.action(api.accountDeletion.eraseBilling, { resumeSecret })).resolves.toMatchObject({
                phase: "billingErased",
            });
        } finally {
            bankingProviders.plaid = original;
        }

        expect(calls).toStrictEqual([{ grant: "access_1", id: "acct_plaid" }]);
        await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toHaveLength(0);
    });

    it("still finishes the erase when a stored grant cannot be opened", async () => {
        configurePlaid();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await insertBank(t, owner.userId, {
            accountId: "acct_plaid",
            connection: "item_1",
            grant: "not-a-sealed-grant",
            provider: "plaid",
        });
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => Response.json({ deletion_errors: [] }))
        );

        const { resumeSecret } = await authenticatedAs(t, owner).mutation(api.accountDeletion.prepare, {});
        await t.mutation(api.accountDeletion.recordAppleRevocation, { resumeSecret });
        for (let step = 0; step < 20; step += 1) {
            const status = await t.mutation(api.accountDeletion.advance, { resumeSecret });
            if (status.phase === "purged") {
                break;
            }
        }

        await expect(t.action(api.accountDeletion.eraseBilling, { resumeSecret })).resolves.toMatchObject({
            phase: "billingErased",
        });
        await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toHaveLength(0);
    });

    it("gives the same provider transaction a different local id under another user", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        await seedLedger(t, "user-2");
        const first = await insertBank(t, "user-1");
        const second = await insertBank(t, "user-2");
        const firstLease = await claimLease(t, first);
        const secondLease = await claimLease(t, second);

        await file(t, first, firstLease, [bank()]);
        await file(t, second, secondLease, [bank()]);

        const rows = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(rows).toHaveLength(2);
        expect(rows[0]?.localId).not.toBe(rows[1]?.localId);
    });
});

describe("bank access", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: Date.UTC(2026, 10, 29) });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("allows a renewing Pro entitlement", async () => {
        configureStripe();
        const t = setup();
        const identity = await seedAuthUser(t);
        await syncEntitlement(t, identity.userId, new Date(Date.now() + 86_400_000).toISOString());

        await expect(t.query(internal.banking.accessFor, { userId: identity.userId })).resolves.toBe("allowed");
    });

    it("allows a lifetime Pro, whose entitlement never expires", async () => {
        configureStripe();
        const t = setup();
        const identity = await seedAuthUser(t);
        await syncEntitlement(t, identity.userId, null);

        await expect(t.query(internal.banking.accessFor, { userId: identity.userId })).resolves.toBe("allowed");
    });

    it("leaves a user without Pro on plan", async () => {
        configureStripe();
        const t = setup();
        const identity = await seedAuthUser(t);

        await expect(t.query(internal.banking.accessFor, { userId: identity.userId })).resolves.toBe("plan");
    });

    const syncHeld = async (t: TestClient, userId: string, entitlements: Record<string, string>) => {
        const held = Object.entries(entitlements).map(([entitlementId, productId]) => [
            entitlementId,
            { expires_date: null, product_identifier: productId, purchase_date: new Date().toISOString() },
        ]);
        await t.run((ctx) =>
            new RevenueCat(components.revenuecat).syncSubscriber(ctx, {
                appUserId: userId,
                subscriber: { entitlements: Object.fromEntries(held) },
            })
        );
    };
    const accessWith = async (entitlements: Record<string, string>) => {
        configureStripe();
        const t = setup();
        const identity = await seedAuthUser(t);
        await syncHeld(t, identity.userId, entitlements);
        return t.query(internal.banking.accessFor, { userId: identity.userId });
    };

    it("keeps bank sync on every Pro until RevenueCat grants banking", async () => {
        await expect(accessWith({ pro: "com.tryoutlayr.app.pro.v2.lifetime" })).resolves.toBe("allowed");
    });

    it("gives bank sync to banking and to Pro sold before the split, never to the new Pro alone", async () => {
        vi.stubEnv("BANKING_ENTITLEMENT", "true");
        await expect(accessWith({ pro: "com.tryoutlayr.app.pro.v2.lifetime" })).resolves.toBe("plan");
        await expect(accessWith({ pro: "rc_promo_pro_lifetime" })).resolves.toBe("plan");
        await expect(accessWith({ pro: "com.tryoutlayr.app.pro.lifetime" })).resolves.toBe("allowed");
        await expect(accessWith({ pro: "pro:annual" })).resolves.toBe("allowed");
        await expect(
            accessWith({
                banking: "com.tryoutlayr.app.banking.addon.annual",
                pro: "com.tryoutlayr.app.pro.v2.lifetime",
            })
        ).resolves.toBe("allowed");
    });

    it("reports unavailable when no provider is configured", async () => {
        vi.stubEnv("STRIPE_BANKING_WEBHOOK_SECRET", "");
        vi.stubEnv("STRIPE_SECRET_KEY", "");
        const t = setup();
        const identity = await seedAuthUser(t);

        await expect(t.query(internal.banking.accessFor, { userId: identity.userId })).resolves.toBe("unavailable");
    });
});

describe("lapsed bank sweep", () => {
    const sweepWith = async (revenuecat: Response) => {
        configureStripe();
        vi.stubEnv("REVENUECAT_SECRET_KEY", "sk_revenuecat_test");
        vi.stubEnv("BANKING_ENTITLEMENT", "true");
        const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
            const url = typeof input === "string" ? input : input.toString();
            return url.startsWith("https://api.revenuecat.com/")
                ? revenuecat.clone()
                : Response.json({ error: { message: "No such account" } }, { status: 404 });
        });
        vi.stubGlobal("fetch", fetchMock);
        const t = setup();
        const identity = await seedAuthUser(t);
        const id = await insertBank(t, identity.userId);
        await t.action(internal.banking.sweep, { cursor: null });
        return t.run((ctx) => ctx.db.get(id));
    };

    it("keeps a link when RevenueCat does not answer, since the mirror may predate banking", async () => {
        await expect(sweepWith(new Response(null, { status: 503 }))).resolves.not.toBeNull();
    });

    it("keeps a link RevenueCat now says includes bank sync", async () => {
        const subscriber = {
            entitlements: {
                banking: {
                    expires_date: null,
                    product_identifier: "price_legacy",
                    purchase_date: "2026-01-01T00:00:00Z",
                },
                pro: { expires_date: null, product_identifier: "price_legacy", purchase_date: "2026-01-01T00:00:00Z" },
            },
        };
        await expect(sweepWith(Response.json({ subscriber }))).resolves.not.toBeNull();
    });

    it("cuts a link once RevenueCat confirms Pro without bank sync", async () => {
        const subscriber = {
            entitlements: {
                pro: { expires_date: null, product_identifier: "price_v2", purchase_date: "2026-01-01T00:00:00Z" },
            },
        };
        await expect(sweepWith(Response.json({ subscriber }))).resolves.toBeNull();
    });
});

describe("bank institutions", () => {
    const failingStripe = () => {
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            institutions: () =>
                                Effect.fail(
                                    new BankingError({
                                        operation: "institutions",
                                        provider: "stripe",
                                        reason: "transport",
                                    })
                                ),
                        }))
                    )
                )
            ),
        };
        return () => {
            bankingProviders.stripe = original;
        };
    };

    const stubInstitutions = (rows: readonly Institution[]) => {
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(Option.map((value) => ({ ...value, institutions: () => Effect.succeed(rows) })))
                )
            ),
        };
        return () => {
            bankingProviders.stripe = original;
        };
    };

    it("retries a queued sync after the action fails instead of waiting for the next night", async () => {
        configureStripe();
        vi.useFakeTimers();
        const t = setup();
        workpoolTest.register(t, "bankSyncPool");
        const original = bankingProviders.stripe;
        let runs = 0;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            institutions: () => {
                                runs += 1;
                                return runs === 1
                                    ? Effect.die(new Error("Function execution timed out"))
                                    : Effect.succeed([
                                          { catchAll: false, country: "US", id: "ins_1", logo: null, name: "First" },
                                      ]);
                            },
                        }))
                    )
                )
            ),
        };
        try {
            await t.mutation(internal.banking.queueInstitutionSync, {});
            await t.finishAllScheduledFunctions(vi.runAllTimers);
        } finally {
            bankingProviders.stripe = original;
            vi.useRealTimers();
        }

        expect(runs).toBe(2);
        await expect(t.run((ctx) => ctx.db.query("bankInstitutions").collect())).resolves.toMatchObject([
            { externalId: "ins_1", name: "First", retired: false },
        ]);
    });

    it("retires nothing when the provider's institution list fails", async () => {
        configureStripe();
        const t = setup();
        const stale = await t.run((ctx) =>
            ctx.db.insert("bankInstitutions", institutionRow({ externalId: "ins_gone", name: "Gone", popularity: 4 }))
        );
        const restore = failingStripe();
        try {
            await expect(t.action(internal.banking.syncInstitutions, {})).resolves.toBeNull();
        } finally {
            restore();
        }

        await expect(t.run((ctx) => ctx.db.get(stale))).resolves.toMatchObject({ popularity: 4, retired: false });
    });

    it("retires missing banks, revives a returning one, and keeps a row's popularity", async () => {
        configureStripe();
        const t = setup();
        const [gone, back, used] = await t.run((ctx) =>
            Promise.all([
                ctx.db.insert(
                    "bankInstitutions",
                    institutionRow({ externalId: "ins_gone", name: "Gone", popularity: 4 })
                ),
                ctx.db.insert(
                    "bankInstitutions",
                    institutionRow({
                        country: "CA",
                        externalId: "CA",
                        name: "Canadian banks (old)",
                        popularity: 7,
                        retired: true,
                        seenAt: 1,
                    })
                ),
                ctx.db.insert(
                    "bankInstitutions",
                    institutionRow({ country: "US", externalId: "US", name: "US banks", popularity: 9, seenAt: 1 })
                ),
            ])
        );

        await expect(t.action(internal.banking.syncInstitutions, {})).resolves.toBeNull();

        await expect(t.run((ctx) => ctx.db.get(gone))).resolves.toMatchObject({ retired: true });
        await expect(t.run((ctx) => ctx.db.get(back))).resolves.toMatchObject({
            name: "Canadian banks",
            popularity: 7,
            retired: false,
        });
        await expect(t.run((ctx) => ctx.db.get(used))).resolves.toMatchObject({ popularity: 9 });
        await expect(t.run((ctx) => ctx.db.query("bankInstitutions").collect())).resolves.toHaveLength(3);
    });

    it("leaves a newer run's row alone when an older run saves and retires after it", async () => {
        const t = setup();
        await t.mutation(internal.banking.saveInstitutions, {
            institutions: [{ catchAll: false, country: "US", id: "ins_1", logo: "new.png", name: "New Name" }],
            provider: "stripe",
            seenAt: 200,
        });
        await t.mutation(internal.banking.saveInstitutions, {
            institutions: [{ catchAll: false, country: "US", id: "ins_1", logo: "old.png", name: "Old Name" }],
            provider: "stripe",
            seenAt: 100,
        });
        await expect(
            t.mutation(internal.banking.retireInstitutions, { cursor: null, provider: "stripe", seenAt: 100 })
        ).resolves.toBeNull();

        const rows = await t.run((ctx) => ctx.db.query("bankInstitutions").collect());
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ logo: "new.png", name: "New Name", retired: false, seenAt: 200 });
    });

    it("keeps a row a newer run retired when an older run still lists it", async () => {
        const t = setup();
        const gone = { catchAll: false, country: "US", id: "ins_gone", logo: null, name: "Gone Bank" };
        await t.mutation(internal.banking.beginInstitutionSync, { provider: "stripe", seenAt: 50 });
        await t.mutation(internal.banking.saveInstitutions, { institutions: [gone], provider: "stripe", seenAt: 50 });
        await t.mutation(internal.banking.beginInstitutionSync, { provider: "stripe", seenAt: 200 });
        await t.mutation(internal.banking.retireInstitutions, { cursor: null, provider: "stripe", seenAt: 200 });
        await expect(
            t.mutation(internal.banking.saveInstitutions, { institutions: [gone], provider: "stripe", seenAt: 100 })
        ).resolves.toBeFalsy();

        const rows = await t.run((ctx) => ctx.db.query("bankInstitutions").collect());
        expect(rows).toMatchObject([{ retired: true }]);
    });

    it("writes nothing for an older run that saves and retires after a newer run began", async () => {
        const t = setup();
        await t.run((ctx) =>
            ctx.db.insert("bankInstitutions", institutionRow({ externalId: "ins_stale", name: "Stale", seenAt: 50 }))
        );
        const newer = { catchAll: false, country: "US", id: "ins_new", logo: null, name: "New Bank" };
        const older = { catchAll: false, country: "US", id: "ins_old", logo: null, name: "Old Bank" };
        await t.mutation(internal.banking.beginInstitutionSync, { provider: "stripe", seenAt: 100 });
        await t.mutation(internal.banking.beginInstitutionSync, { provider: "stripe", seenAt: 200 });
        await t.mutation(internal.banking.saveInstitutions, { institutions: [newer], provider: "stripe", seenAt: 200 });

        await expect(
            t.mutation(internal.banking.saveInstitutions, { institutions: [older], provider: "stripe", seenAt: 100 })
        ).resolves.toBeFalsy();
        await expect(
            t.mutation(internal.banking.retireInstitutions, { cursor: null, provider: "stripe", seenAt: 100 })
        ).resolves.toBeNull();

        const rows = await t.run((ctx) => ctx.db.query("bankInstitutions").collect());
        expect(rows).toHaveLength(2);
        expect(rows.find((row) => row.externalId === "ins_old")).toBeUndefined();
        expect(rows.find((row) => row.externalId === "ins_new")).toMatchObject({ retired: false });
        expect(rows.find((row) => row.externalId === "ins_stale")).toMatchObject({ retired: false });
    });

    it("syncs one provider id in two countries into two rows and retires only the dropped country", async () => {
        configureStripe();
        const t = setup();
        vi.useFakeTimers({ now: NOW });
        try {
            const restoreBoth = stubInstitutions([
                { catchAll: false, country: "CA", id: "ins_shared", logo: null, name: "Shared Bank" },
                { catchAll: false, country: "US", id: "ins_shared", logo: null, name: "Shared Bank" },
            ]);
            try {
                await expect(t.action(internal.banking.syncInstitutions, {})).resolves.toBeNull();
            } finally {
                restoreBoth();
            }

            vi.setSystemTime(NOW + 1000);
            const restoreUs = stubInstitutions([
                { catchAll: false, country: "US", id: "ins_shared", logo: null, name: "Shared Bank" },
            ]);
            try {
                await expect(t.action(internal.banking.syncInstitutions, {})).resolves.toBeNull();
            } finally {
                restoreUs();
            }
        } finally {
            vi.useRealTimers();
        }

        const rows = await t.run((ctx) => ctx.db.query("bankInstitutions").collect());
        expect(rows).toHaveLength(2);
        expect(rows.find((row) => row.country === "CA")).toMatchObject({ retired: true });
        expect(rows.find((row) => row.country === "US")).toMatchObject({ retired: false });
    });

    it("keeps a region's bank that the global search would cut off", async () => {
        const t = setup();
        const identity = await seedAuthUser(t);
        await t.run(async (ctx) => {
            for (let index = 0; index < 51; index += 1) {
                await ctx.db.insert(
                    "bankInstitutions",
                    institutionRow({ country: "CA", externalId: `ins_ca_${index}`, name: "Zeta" })
                );
            }
            await ctx.db.insert(
                "bankInstitutions",
                institutionRow({ country: "US", externalId: "ins_us", name: "Zeta Local" })
            );
        });

        const rows = await authenticatedAs(t, identity).query(api.banking.searchInstitutions, {
            q: "zeta",
            region: "US",
        });

        expect(rows).toHaveLength(51);
        expect(rows[0]).toMatchObject({ country: "US", name: "Zeta Local" });
    });

    it("serves only the providers a build names, defaulting to Stripe", async () => {
        const t = setup();
        const identity = await seedAuthUser(t);
        await t.run(async (ctx) => {
            await ctx.db.insert(
                "bankInstitutions",
                institutionRow({ externalId: "ins_stripe", name: "Zeta Stripe", provider: "stripe" })
            );
            await ctx.db.insert(
                "bankInstitutions",
                institutionRow({ externalId: "ins_plaid", name: "Zeta Plaid", provider: "plaid" })
            );
        });

        const shipped = await authenticatedAs(t, identity).query(api.banking.searchInstitutions, {
            q: "zeta",
            region: null,
        });
        expect(shipped).toMatchObject([{ name: "Zeta Stripe", provider: "stripe" }]);

        const both = await authenticatedAs(t, identity).query(api.banking.searchInstitutions, {
            providers: ["stripe", "plaid"],
            q: "zeta",
            region: null,
        });
        expect(both).toHaveLength(2);
    });

    it("keeps a Stripe match visible when Plaid fills the page", async () => {
        const t = setup();
        const identity = await seedAuthUser(t);
        await t.run(async (ctx) => {
            for (let index = 0; index < 120; index += 1) {
                await ctx.db.insert(
                    "bankInstitutions",
                    institutionRow({ externalId: `ins_plaid_${index}`, name: "Zeta Plaid", provider: "plaid" })
                );
            }
            await ctx.db.insert(
                "bankInstitutions",
                institutionRow({ externalId: "ins_stripe", name: "Zeta Stripe", provider: "stripe" })
            );
        });

        const rows = await authenticatedAs(t, identity).query(api.banking.searchInstitutions, {
            providers: ["stripe", "plaid"],
            q: "zeta",
            region: null,
        });

        expect(rows).toContainEqual(expect.objectContaining({ name: "Zeta Stripe", provider: "stripe" }));
    });

    it("writes a data logo once and leaves https, null and an unchanged hash alone", () => {
        const siteUrl = "https://example.convex.site";
        const rows: Institution[] = [
            { catchAll: false, country: "US", id: "ins_1", logo: "data:image/png;base64,AAAA", name: "Chase" },
            { catchAll: false, country: "US", id: "ins_2", logo: "https://cdn.example/logo.png", name: "Wells" },
            { catchAll: false, country: "US", id: "ins_3", logo: null, name: "None" },
        ];

        const planned = planLogos(rows, "plaid", siteUrl);

        expect(planned.institutions[0]?.logo).toBe(`${siteUrl}/banking/logos/plaid/ins_1?v=${logoHash("AAAA")}`);
        expect(planned.institutions[1]?.logo).toBe(rows[1]?.logo);
        expect(planned.logos).toHaveLength(1);
        expect(changedLogos(planned.logos, [])).toHaveLength(1);
        expect(changedLogos(planned.logos, [{ externalId: "ins_1", hash: logoHash("AAAA") }])).toStrictEqual([]);
        expect(changedLogos(planned.logos, [{ externalId: "ins_1", hash: "stale" }])).toHaveLength(1);
    });

    it("refuses to start a link on a retired institution", async () => {
        vi.useFakeTimers({ now: Date.UTC(2026, 10, 29) });
        try {
            configureStripe();
            const t = setup();
            const identity = await seedProUser(t);
            const id = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow({ retired: true })));

            await expect(
                authenticatedAs(t, identity).action(api.banking.startLink, { institution: id, repair: null })
            ).resolves.toStrictEqual({ kind: "retired" });
        } finally {
            vi.useRealTimers();
        }
    });

    it("ranks the region's banks first and leaves the search order otherwise", () => {
        const rows = [
            { country: "CA", name: "Zed" },
            { country: "US", name: "First" },
            { country: "CA", name: "Apple" },
            { country: "US", name: "Second" },
        ];

        expect(rankInstitutions(rows, "US").map(({ name }) => name)).toStrictEqual(["First", "Second", "Zed", "Apple"]);
        expect(rankInstitutions(rows, null)).toStrictEqual(rows);
    });
});

describe("bank link", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: Date.UTC(2026, 10, 29) });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const stubLink = (accounts: readonly BankAccount[], grant: string | null = null, sessionId = "fcs_1") => {
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            finishLink: () => Effect.succeed({ accounts, grant }),
                            startLink: () =>
                                Effect.succeed({ clientSecret: "secret", id: sessionId, kind: "sdk" as const }),
                        }))
                    )
                )
            ),
        };
        return () => {
            bankingProviders.stripe = original;
        };
    };

    it("asks the bank for balances only once the privacy notice naming them is in force", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow({})));
        const asked: boolean[] = [];
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            startLink: (request: LinkRequest) => {
                                asked.push(request.balances);
                                return Effect.succeed({ clientSecret: "secret", id: "fcs_1", kind: "sdk" as const });
                            },
                        }))
                    )
                )
            ),
        };
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair: null });
            vi.setSystemTime(DECEMBER_NOTICE_AT_MS);
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair: null });
        } finally {
            bankingProviders.stripe = original;
        }

        expect(asked).toStrictEqual([false, true]);
    });

    it("tells the phone when balance relinking opens, on its own clock", async () => {
        const t = setup();
        const owner = await seedProUser(t);

        await expect(authenticatedAs(t, owner).query(api.banking.overview, {})).resolves.toMatchObject({
            balancesOpenAt: DECEMBER_NOTICE_AT_MS,
        });
        vi.setSystemTime(DECEMBER_NOTICE_AT_MS);
        await expect(authenticatedAs(t, owner).query(api.banking.overview, {})).resolves.toMatchObject({
            balancesOpenAt: DECEMBER_NOTICE_AT_MS,
        });
    });

    it("reports only the accounts a link inserted, so relinking the same one adds none", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const account: BankAccount = {
            balance: null,
            balances: false,
            id: "acct_1",
            connection: "acct_1",
            institution: "Chase",
            kind: "credit",
            last4: "9999",
            name: "Sapphire",
            status: "active",
        };
        const restore = stubLink([account]);
        try {
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: null,
                sessionId: "fcs_1",
            });
            const row = await t.run((ctx) =>
                ctx.db
                    .query("bankAccounts")
                    .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                    .unique()
            );
            expect(linked).toStrictEqual({ added: [row?._id], kind: "linked", repaired: true });

            const again = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: null,
                sessionId: "fcs_1",
            });
            expect(again).toStrictEqual({ added: [], kind: "linked", repaired: true });
        } finally {
            restore();
        }
    });

    it("releases a new item when the save refuses because deletion began", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const account: BankAccount = {
            balance: null,
            balances: false,
            connection: "item_1",
            id: "acct_1",
            institution: "Chase",
            kind: "credit",
            last4: "9999",
            name: "Sapphire",
            status: "active",
        };
        const calls: BankAccountRef[] = [];
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            disconnect: (ref: BankAccountRef) => {
                                calls.push(ref);
                                return Effect.void;
                            },
                            // Deletion starts after finishLink has admitted the holder, so only the save can refuse.
                            finishLink: () =>
                                Effect.promise(async () => {
                                    await t.run((ctx) =>
                                        ctx.db.insert("accountDeletionJobs", {
                                            errorCode: null,
                                            expiresAt: NOW + 60_000,
                                            googleReceiptChallengeHash: null,
                                            googleReceiptDigest: null,
                                            phase: "providersRevoked",
                                            provider: "credentialOnly",
                                            secretHash: "hash",
                                            userId: owner.userId,
                                        })
                                    );
                                    return { accounts: [account], grant: "access_1" };
                                }),
                        }))
                    )
                )
            ),
        };
        try {
            await expect(
                authenticatedAs(t, owner).action(api.banking.finishLink, {
                    completion: null,
                    provider: "stripe",
                    repair: null,
                    sessionId: "fcs_1",
                })
            ).resolves.toStrictEqual({ kind: "failed" });
        } finally {
            bankingProviders.stripe = original;
        }

        expect(calls).toStrictEqual([{ grant: "access_1", id: "acct_1" }]);
        await expect(
            t.run((ctx) =>
                ctx.db
                    .query("bankAccounts")
                    .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                    .unique()
            )
        ).resolves.toBeNull();
    });

    it("stores the connection and grant a link returns, and refreshes the grant on a repair", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const account: BankAccount = {
            balance: null,
            balances: false,
            connection: "item_1",
            id: "acct_1",
            institution: "Chase",
            kind: "credit",
            last4: "9999",
            name: "Sapphire",
            status: "active",
        };
        const restoreFirst = stubLink([account], "access_1");
        try {
            await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: null,
                sessionId: "fcs_1",
            });
        } finally {
            restoreFirst();
        }
        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                .unique()
        );
        expect(row).toMatchObject({ connection: "item_1" });
        expect(row?.grant).not.toBe("access_1");
        expect(row?.grant).toBeTypeOf("string");

        const repair = row?._id ?? fail("expected the link to insert the account");
        const restoreRepair = stubLink([account], "access_2", "fcs_2");
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_2",
            });
        } finally {
            restoreRepair();
        }

        await expect(t.run((ctx) => ctx.db.get(repair))).resolves.toMatchObject({ connection: "item_1" });
        const repaired = await t.run((ctx) => ctx.db.get(repair));
        expect(repaired?.grant).not.toBe("access_2");
        expect(repaired?.grant).toBeTypeOf("string");
    });

    it("does not bring back a sibling the user unlinked when repairing the Item", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const onItem = (id: string): BankAccount => ({
            balance: null,
            balances: false,
            connection: "item_1",
            id,
            institution: "Chase",
            kind: "cash",
            last4: null,
            name: id,
            status: "active",
        });
        const rowOf = (accountId: string) =>
            t.run((ctx) =>
                ctx.db
                    .query("bankAccounts")
                    .withIndex("by_provider_and_accountId", (q) =>
                        q.eq("provider", "stripe").eq("accountId", accountId)
                    )
                    .unique()
            );
        const linked = stubLink([onItem("acct_1"), onItem("acct_2")]);
        try {
            await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: null,
                sessionId: "fcs_1",
            });
        } finally {
            linked();
        }
        const keep = await rowOf("acct_1");
        const unlinked = await rowOf("acct_2");
        if (keep === null || unlinked === null) {
            throw new Error("expected the link to insert both accounts");
        }
        await t.mutation(internal.banking.detachAccount, { id: unlinked._id });

        const repair = stubLink([onItem("acct_1"), onItem("acct_2")], "access_2", "fcs_2");
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair: keep._id });
            await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: keep._id,
                sessionId: "fcs_2",
            });
        } finally {
            repair();
        }

        await expect(rowOf("acct_1")).resolves.toMatchObject({ status: "active" });
        await expect(rowOf("acct_2")).resolves.toBeNull();
    });

    it("counts the link's prefetch as today's balance ask and rechecks it once", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const restore = stubLink([
            {
                balance: { asOf: 1, currency: "USD", currentMinor: 500 },
                balances: true,
                id: "acct_1",
                connection: "acct_1",
                institution: "Chase",
                kind: "cash",
                last4: "1111",
                name: "Checking",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: null,
                sessionId: "fcs_1",
            });
            const row = await t.run((ctx) =>
                ctx.db
                    .query("bankAccounts")
                    .withIndex("by_provider_and_accountId", (q) => q.eq("provider", "stripe").eq("accountId", "acct_1"))
                    .unique()
            );
            expect(row).toMatchObject({
                balance: { asOf: 1, currency: "USD", currentMinor: 500 },
                balanceRequestedAt: row?.linkedAt,
                balances: true,
            });
            await expect(authenticatedAs(t, owner).mutation(api.banking.refreshBalances, {})).resolves.toBe(0);
            const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
            expect(
                scheduled
                    .filter(({ name }) => name === "banking:refreshAccount")
                    .map(({ scheduledTime }) => scheduledTime)
            ).toStrictEqual([(row?.linkedAt ?? 0) + 5 * 60 * 1000]);
        } finally {
            restore();
        }
    });

    it("reports a repair the link left in relink, so the app does not call it fixed", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { status: "relink" });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                id: "acct_2",
                connection: "acct_2",
                institution: "Chase",
                kind: "cash",
                last4: "1111",
                name: "Checking",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_1",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: false });
        } finally {
            restore();
        }
    });

    it("reports a repair the link reactivated", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { status: "relink" });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                id: "acct_1",
                connection: "acct_1",
                institution: "Chase",
                kind: "credit",
                last4: "9999",
                name: "Sapphire",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_1",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: true });
            await expect(t.run((ctx) => ctx.db.get(repair))).resolves.toMatchObject({ status: "active" });
        } finally {
            restore();
        }
    });

    it("judges a reconnect by its start when a webhook reactivates the account first", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { status: "relink" });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                id: "acct_1",
                connection: "acct_1",
                institution: "Chase",
                kind: "credit",
                last4: "9999",
                name: "Sapphire",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            await t.mutation(internal.banking.saveAccountState, {
                balance: null,
                balances: false,
                id: repair,
                status: "active",
            });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_1",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: true });
        } finally {
            restore();
        }
    });

    it("reports a repair on an active account as fixed once the relink grants balances", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { balances: false });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: true,
                id: "acct_1",
                connection: "acct_1",
                institution: "Chase",
                kind: "credit",
                last4: "9999",
                name: "Sapphire",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_1",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: true });
        } finally {
            restore();
        }
    });

    it("reports a repair on an active account the relink left without balances as not fixed", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { balances: false });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                id: "acct_1",
                connection: "acct_1",
                institution: "Chase",
                kind: "credit",
                last4: "9999",
                name: "Sapphire",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_1",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: false });
        } finally {
            restore();
        }
    });

    it("does not lend a link's intent to another account", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { status: "relink" });
        const other = await insertBank(t, owner.userId, {
            accountId: "acct_2",
            balances: false,
            name: "Savings",
            status: "active",
        });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                id: "acct_2",
                connection: "acct_2",
                institution: "Chase",
                kind: "cash",
                last4: "2222",
                name: "Savings",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: other,
                sessionId: "fcs_1",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: false });
        } finally {
            restore();
        }
    });

    it("does not lend a link's intent to another session", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { status: "relink" });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                id: "acct_1",
                connection: "acct_1",
                institution: "Chase",
                kind: "credit",
                last4: "9999",
                name: "Sapphire",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_2",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: false });
        } finally {
            restore();
        }
    });

    it("reports an expired repair as fixed without waiting on balances", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const repair = await insertBank(t, owner.userId, { balances: true, status: "relink" });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                id: "acct_1",
                connection: "acct_1",
                institution: "Chase",
                kind: "credit",
                last4: "9999",
                name: "Sapphire",
                status: "active",
            },
        ]);
        try {
            await authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair });
            const linked = await authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair,
                sessionId: "fcs_1",
            });
            expect(linked).toMatchObject({ kind: "linked", repaired: true });
        } finally {
            restore();
        }
    });

    it("refuses to repair an account that belongs to another user", async () => {
        const fetchMock = vi.fn(() => Promise.reject(new Error("unexpected provider call")));
        vi.stubGlobal("fetch", fetchMock);
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        const other = await seedAuthUser(t);
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const foreign = await insertBank(t, other.userId);

        await expect(
            authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair: foreign })
        ).resolves.toStrictEqual({ kind: "failed" });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("refuses to repair another provider's account from the picked institution", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const plaid = await insertBank(t, owner.userId, { connection: "item_1", provider: "plaid" });
        const institution = await t.run((ctx) => ctx.db.insert("bankInstitutions", institutionRow()));
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                connection: "item_1",
                id: "acct_2",
                institution: "Chase",
                kind: "cash",
                last4: "1111",
                name: "Checking",
                status: "active",
            },
        ]);
        try {
            await expect(
                authenticatedAs(t, owner).action(api.banking.startLink, { institution, repair: plaid })
            ).resolves.toStrictEqual({ kind: "failed" });
        } finally {
            restore();
        }
        await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toHaveLength(1);
    });

    it("refuses to finish a repair whose account no longer exists", async () => {
        const fetchMock = vi.fn(() => Promise.reject(new Error("unexpected provider call")));
        vi.stubGlobal("fetch", fetchMock);
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const gone = await insertBank(t, owner.userId);
        await t.mutation(internal.banking.removeAccount, { id: gone });

        await expect(
            authenticatedAs(t, owner).action(api.banking.finishLink, {
                completion: null,
                provider: "stripe",
                repair: gone,
                sessionId: "fcs_1",
            })
        ).resolves.toStrictEqual({ kind: "failed" });
        expect(fetchMock).not.toHaveBeenCalled();
        await expect(t.run((ctx) => ctx.db.query("bankAccounts").collect())).resolves.toStrictEqual([]);
    });

    it("never saves a fresh feed when finishLink gets a repair of another provider", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await seedLedger(t, owner.userId);
        await t.run((ctx) =>
            ctx.db.insert("bankHolders", { holder: "cus_1", provider: "stripe", userId: owner.userId })
        );
        const plaid = await insertBank(t, owner.userId, { connection: "item_1", provider: "plaid" });
        const restore = stubLink([
            {
                balance: null,
                balances: false,
                connection: "item_1",
                id: "acct_2",
                institution: "Chase",
                kind: "cash",
                last4: "1111",
                name: "Checking",
                status: "active",
            },
        ]);
        try {
            await expect(
                authenticatedAs(t, owner).action(api.banking.finishLink, {
                    completion: null,
                    provider: "stripe",
                    repair: plaid,
                    sessionId: "fcs_1",
                })
            ).resolves.toStrictEqual({ kind: "failed" });
        } finally {
            restore();
        }
        const rows = await t.run((ctx) => ctx.db.query("bankAccounts").collect());
        expect(rows.map(({ provider }) => provider)).toStrictEqual(["plaid"]);
    });
});

describe("bank account cursor", () => {
    it("advances only from the cursor the caller read", async () => {
        const t = setup();
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await expect(
            t.mutation(internal.banking.advanceCursor, {
                from: null,
                historyComplete: true,
                id,
                lease,
                refreshedAt: NOW,
                to: "c1",
            })
        ).resolves.toBeTruthy();
        const advanced = await t.run((ctx) => ctx.db.get(id));
        expect(advanced).toMatchObject({ cursor: "c1", transactionsAsOf: NOW });
        expect(advanced?.pulledAt).toBeTypeOf("number");

        await expect(
            t.mutation(internal.banking.advanceCursor, {
                from: null,
                historyComplete: true,
                id,
                lease,
                refreshedAt: NOW,
                to: "c2",
            })
        ).resolves.toBeFalsy();
        await expect(t.run((ctx) => ctx.db.get(id))).resolves.toMatchObject({ cursor: "c1" });
    });
});

describe("bank pull lease", () => {
    it("gives a second pull one more run instead of letting both interleave", async () => {
        const t = setup();
        const id = await insertBank(t, "user-1");
        const lease = await claimLease(t, id);

        await expect(t.mutation(internal.banking.claimPull, { id })).resolves.toBeNull();
        await expect(
            t.mutation(internal.banking.advanceCursor, {
                from: null,
                historyComplete: true,
                id,
                lease,
                refreshedAt: NOW,
                to: "c1",
            })
        ).resolves.toBeTruthy();

        const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
        expect(scheduled.filter(({ name }) => name === "banking:pull")).toHaveLength(1);
        await expect(t.run((ctx) => ctx.db.get(id))).resolves.toMatchObject({ cursor: "c1" });
    });
});

describe("bank events", () => {
    it("ignores an event for an account this deployment never linked", async () => {
        const t = setup();

        await expect(
            t.mutation(internal.banking.onEvent, {
                accountId: "acct_unknown",
                kind: "transactions",
                provider: "stripe",
            })
        ).resolves.toBeNull();
        await expect(t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).resolves.toStrictEqual([]);
    });

    it("schedules the same work for every row of an event's connection", async () => {
        const t = setup();
        await insertBank(t, "user-1", { accountId: "acct_1", connection: "item_1" });
        await insertBank(t, "user-1", { accountId: "acct_2", connection: "item_1" });
        await insertBank(t, "user-1", { accountId: "acct_3", connection: "item_2" });

        await expect(
            t.mutation(internal.banking.onEvent, {
                connection: "item_1",
                kind: "transactions",
                provider: "stripe",
            })
        ).resolves.toBeNull();
        const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());

        expect(scheduled.filter(({ name }) => name === "banking:pull")).toHaveLength(2);
    });
});

describe("nextBalance", () => {
    const older = { asOf: 1000, currency: "USD", currentMinor: 100 };
    const newer = { asOf: 2000, currency: "USD", currentMinor: 200 };
    const allowed = { balances: true, status: "active" } as const;

    it("clears the balance when access is gone, even if the snapshot is newer", () => {
        expect(nextBalance(older, newer, { balances: true, status: "disconnected" })).toBeNull();
        expect(nextBalance(older, newer, { balances: false, status: "active" })).toBeNull();
    });

    it("keeps the stored balance when the snapshot is null or older", () => {
        expect(nextBalance(older, null, allowed)).toBe(older);
        expect(nextBalance(newer, older, allowed)).toBe(newer);
    });

    it("takes the snapshot when nothing is stored or it is newer, a tie going to the snapshot", () => {
        expect(nextBalance(null, older, allowed)).toBe(older);
        expect(nextBalance(older, newer, allowed)).toBe(newer);
        expect(nextBalance(older, { ...older, currentMinor: 300 }, allowed)).toStrictEqual({
            ...older,
            currentMinor: 300,
        });
    });
});

describe("openingFromBank", () => {
    it("uses the currency's minor digits and subtracts the history the ledger already counted", () => {
        expect(
            openingFromBank({
                balance: { asOf: 1, currency: "KWD", currentMinor: -12_345 },
                currency: "KWD",
                history: -1.345,
            })
        ).toBe(-11);
    });

    it("refuses a balance in another currency", () => {
        expect(
            openingFromBank({
                balance: { asOf: 1, currency: "EUR", currentMinor: -12_345 },
                currency: "USD",
                history: 0,
            })
        ).toBeNull();
    });
});

describe("bank balances", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("asks the provider for one balance refresh a day per account, not on every ask", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        const id = await insertBank(t, owner.userId, { balances: true });
        const refreshed: string[] = [];
        const original = bankingProviders.stripe;
        bankingProviders.stripe = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            refreshBalance: (ref: BankAccountRef) => {
                                refreshed.push(ref.id);
                                return Effect.succeed(Option.none());
                            },
                        }))
                    )
                )
            ),
        };
        try {
            await expect(authenticatedAs(t, owner).mutation(api.banking.refreshBalances, {})).resolves.toBe(1);
            const requested = await t.run((ctx) => ctx.db.get(id));
            expect(requested?.balanceRequestedAt).toBeGreaterThanOrEqual(NOW);
            await expect(authenticatedAs(t, owner).mutation(api.banking.refreshBalances, {})).resolves.toBe(0);
            await t.finishAllScheduledFunctions(vi.runAllTimers);
            expect(refreshed).toStrictEqual(["acct_1"]);

            vi.setSystemTime(NOW + 24 * 60 * 60 * 1000 + 1000);
            await expect(authenticatedAs(t, owner).mutation(api.banking.refreshBalances, {})).resolves.toBe(1);
            await t.finishAllScheduledFunctions(vi.runAllTimers);
            expect(refreshed).toStrictEqual(["acct_1", "acct_1"]);
        } finally {
            bankingProviders.stripe = original;
        }
    });

    it("asks only for an active account that granted balances", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedProUser(t);
        await insertBank(t, owner.userId, { balances: false });
        await insertBank(t, owner.userId, { accountId: "acct_2", balances: true, status: "relink" });

        await expect(authenticatedAs(t, owner).mutation(api.banking.refreshBalances, {})).resolves.toBe(0);
        const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
        expect(scheduled.filter(({ name }) => name === "banking:requestBalance")).toHaveLength(0);
    });

    it("leaves a user without Pro on nothing, even with a linked account", async () => {
        configureStripe();
        const t = setup();
        const owner = await seedAuthUser(t);
        await insertBank(t, owner.userId, { balances: true });

        await expect(authenticatedAs(t, owner).mutation(api.banking.refreshBalances, {})).resolves.toBe(0);
    });

    it("saves the balance a Plaid refresh returns, since /accounts/get is the only refresh it has", async () => {
        configurePlaid();
        const t = setup();
        const owner = await seedProUser(t);
        const id = await insertBank(t, owner.userId, {
            accountId: "acct_plaid",
            balances: true,
            provider: "plaid",
        });
        const balance = { asOf: NOW, currency: "USD", currentMinor: 25_000 };
        const original = bankingProviders.plaid;
        bankingProviders.plaid = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            refreshBalance: () =>
                                Effect.succeed(
                                    Option.some({
                                        balance,
                                        balances: true,
                                        connection: "item_1",
                                        id: "acct_plaid",
                                        institution: "Bank",
                                        kind: "cash" as const,
                                        last4: null,
                                        name: "Checking",
                                        status: "active" as const,
                                    })
                                ),
                        }))
                    )
                )
            ),
        };
        try {
            await expect(t.action(internal.banking.requestBalance, { id })).resolves.toBeNull();
        } finally {
            bankingProviders.plaid = original;
        }

        await expect(t.run((ctx) => ctx.db.get(id))).resolves.toMatchObject({ balance });
    });

    it("leaves a deleting user's rows alone until the billing erase clears them", async () => {
        configurePlaid();
        const t = setup();
        const owner = await seedProUser(t);
        const id = await insertBank(t, owner.userId, {
            accountId: "acct_plaid",
            balances: true,
            provider: "plaid",
        });
        await t.run((ctx) =>
            ctx.db.insert("accountDeletionJobs", {
                errorCode: null,
                expiresAt: NOW + 60_000,
                googleReceiptChallengeHash: null,
                googleReceiptDigest: null,
                phase: "purged",
                provider: "appleServerRevoked",
                secretHash: "hash",
                userId: owner.userId,
            })
        );
        const calls: string[] = [];
        const original = bankingProviders.plaid;
        bankingProviders.plaid = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            account: () => {
                                calls.push("account");
                                return Effect.succeed({
                                    balance: null,
                                    balances: true,
                                    connection: "item_1",
                                    id: "acct_plaid",
                                    institution: "Bank",
                                    kind: "cash" as const,
                                    last4: null,
                                    name: "Checking",
                                    status: "active" as const,
                                });
                            },
                            refreshBalance: () => {
                                calls.push("refreshBalance");
                                return Effect.succeed(Option.none());
                            },
                        }))
                    )
                )
            ),
        };
        try {
            await expect(t.action(internal.banking.requestBalance, { id })).resolves.toBeNull();
            await expect(t.action(internal.banking.refreshAccount, { id })).resolves.toBeNull();
        } finally {
            bankingProviders.plaid = original;
        }

        expect(calls).toStrictEqual([]);
    });

    it("marks an account for relink when the provider says its sign-in expired", async () => {
        configurePlaid();
        const t = setup();
        const owner = await seedProUser(t);
        const id = await insertBank(t, owner.userId, { accountId: "acct_plaid", provider: "plaid" });
        const original = bankingProviders.plaid;
        bankingProviders.plaid = {
            connect: original.connect.pipe(
                Config.map((client) =>
                    client.pipe(
                        Option.map((value) => ({
                            ...value,
                            account: () =>
                                Effect.fail(
                                    new BankingError({ operation: "account", provider: "plaid", reason: "relink" })
                                ),
                        }))
                    )
                )
            ),
        };
        try {
            await expect(t.action(internal.banking.refreshAccount, { id })).resolves.toBeNull();
        } finally {
            bankingProviders.plaid = original;
        }

        await expect(t.run((ctx) => ctx.db.get(id))).resolves.toMatchObject({ status: "relink" });
    });

    it("stores the balance a balance event reports", async () => {
        configureStripe();
        const t = setup();
        const id = await insertBank(t, "user-1", { balances: true });
        vi.stubGlobal("fetch", stripeFetch());

        await expect(
            t.mutation(internal.banking.onEvent, { accountId: "acct_1", kind: "balance", provider: "stripe" })
        ).resolves.toBeNull();
        await t.finishAllScheduledFunctions(vi.runAllTimers);

        await expect(t.run((ctx) => ctx.db.get(id))).resolves.toMatchObject({
            balance: {
                asOf: at("2027-01-04T15:00:00Z"),
                currency: "USD",
                currentMinor: -45_000,
            },
            balances: true,
        });
    });

    it("lists the pending entries by ledger id and passes the history snapshot through", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        const id = await insertBank(t, owner.userId, { transactionsAsOf: NOW - 1000 });
        const lease = await claimLease(t, id);
        await file(t, id, lease, [
            bank({ amountMinor: -1000, id: "tx_posted" }),
            bank({ amountMinor: -24_015, id: "tx_pending", status: "pending" }),
        ]);

        const overview = await authenticatedAs(t, owner).query(api.banking.overview, {});

        const pendingId = await localIdOf(owner.userId, "bank:stripe:tx_pending");
        const postedId = await localIdOf(owner.userId, "bank:stripe:tx_posted");
        expect(overview).toMatchObject({
            accounts: [{ filesInto: "checking", pendingIds: [pendingId], transactionsAsOf: NOW - 1000 }],
        });
        expect(overview.accounts[0]?.pendingIds).not.toContain(postedId);
    });

    it("counts a charge that posted after the snapshot as still pending", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        const id = await insertBank(t, owner.userId, {
            balance: { asOf: NOW - 1000, currency: "USD", currentMinor: -5000 },
        });
        const lease = await claimLease(t, id);
        await file(t, id, lease, [bank({ status: "pending", transactedAt: NOW - 3000 })]);
        await file(t, id, lease, [bank({ postedAt: NOW, status: "posted", transactedAt: NOW - 3000 })]);

        const overview = await authenticatedAs(t, owner).query(api.banking.overview, {});
        const localId = await localIdOf(owner.userId, "bank:stripe:tx_1");

        expect(overview.accounts[0]).toMatchObject({ filedSeq: 1000, pendingIds: [localId] });
    });
});

describe("bank opening anchor", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const linkedCard = async (t: TestClient, provider: BankingProviderName = "stripe") => {
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        await t.mutation(internal.banking.saveAccounts, {
            accounts: [
                {
                    balance: null,
                    balances: true,
                    id: "acct_1",
                    connection: "acct_1",
                    institution: "Chase",
                    kind: "credit",
                    last4: "9999",
                    name: "Sapphire",
                    status: "active",
                },
            ],
            grant: null,
            provider,
            repair: false,
            userId: owner.userId,
        });

        const row = await t.run((ctx) =>
            ctx.db
                .query("bankAccounts")
                .withIndex("by_provider_and_accountId", (q) => q.eq("provider", provider).eq("accountId", "acct_1"))
                .unique()
        );
        if (row === null) {
            throw new Error("expected saveAccounts to link the card");
        }
        return { row, userId: owner.userId };
    };

    const filesIntoOf = (row: Doc<"bankAccounts">) => {
        if (row.filesInto === null || row.filesInto === undefined) {
            throw new Error("expected the bank account to file into a ledger account");
        }
        return row.filesInto;
    };

    const ledgerAccount = (t: TestClient, userId: string, localId: string) =>
        t.run((ctx) =>
            ctx.db
                .query("accounts")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", userId).eq("localId", localId))
                .unique()
        );

    const derivedBalance = async (t: TestClient, userId: string, localId: string) => {
        const [account, entries] = await Promise.all([
            ledgerAccount(t, userId, localId),
            t.run((ctx) =>
                ctx.db
                    .query("transactions")
                    .withIndex("by_user_and_seq", (q) => q.eq("userId", userId))
                    .collect()
            ),
        ]);
        if (account === null) {
            throw new Error("expected the bank account's ledger row");
        }
        return entries
            .filter((entry) => entry.deletedAt === null && entry.accountId === localId)
            .reduce((total, entry) => total + (entry.income ? entry.amount : -entry.amount), account.initialBalance);
    };

    const storeBalance = (
        t: TestClient,
        id: Doc<"bankAccounts">["_id"],
        currentMinor: number,
        { asOf = NOW, currency = "USD" }: { asOf?: number; currency?: string } = {}
    ) =>
        t.mutation(internal.banking.saveAccountState, {
            balance: { asOf, currency, currentMinor },
            balances: true,
            id,
            status: "active",
        });

    it("sets the opening balance of a server-created card account to what the bank reports", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        await file(t, row._id, lease, [bank()]);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW + 3_600_000,
            to: "c1",
        });
        const before = await ledgerAccount(t, userId, localId);

        await storeBalance(t, row._id, -12_345, { asOf: NOW + 3_599_000 });

        const anchored = await ledgerAccount(t, userId, localId);
        expect(anchored).toMatchObject({ initialBalance: -111.11, initialBalanceUsd: null });
        expect(anchored?.seq).toBeGreaterThan(before?.seq ?? Number.POSITIVE_INFINITY);
        expect(anchored?.updatedAt).toBe((before?.updatedAt ?? 0) + 1);
        await expect(nextSeqOf(t, userId)).resolves.toMatchObject({ nextSeq: (anchored?.seq ?? 0) + 1 });
        await expect(derivedBalance(t, userId, localId)).resolves.toBeCloseTo(-123.45, 2);
        const linked = await t.run((ctx) => ctx.db.get(row._id));
        expect(linked?.anchoredAt).toBeGreaterThanOrEqual(NOW);
    });

    it("counts only posted history dated up to the snapshot", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        await file(t, row._id, lease, [
            bank({ amountMinor: -1000, id: "tx_posted", transactedAt: NOW - 3000 }),
            bank({ amountMinor: -500, id: "tx_pending", status: "pending", transactedAt: NOW - 2000 }),
            bank({ amountMinor: -700, id: "tx_late", transactedAt: NOW - 500 }),
        ]);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW,
            to: "c1",
        });

        await storeBalance(t, row._id, -5000, { asOf: NOW - 1000 });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: -40 });
    });

    it("leaves a charge pending at the snapshot out of the opening after it posts", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        await file(t, row._id, lease, [
            bank({ amountMinor: -1000, id: "tx_posted_late", status: "pending", transactedAt: NOW - 3000 }),
        ]);
        await file(t, row._id, lease, [
            bank({
                amountMinor: -1000,
                id: "tx_posted_late",
                postedAt: NOW,
                status: "posted",
                transactedAt: NOW - 3000,
            }),
        ]);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW,
            to: "c1",
        });
        await storeBalance(t, row._id, -5000, { asOf: NOW - 1000 });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: -50 });
    });

    it("waits for a Stripe refresh at or after the snapshot", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        // The pull runs after the snapshot, but the history it lists is a refresh from before it.
        vi.setSystemTime(NOW + 5000);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW - 1000,
            to: "c1",
        });

        await storeBalance(t, row._id, -12_345, { asOf: NOW });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: 0 });
        const early = await t.run((ctx) => ctx.db.get(row._id));
        expect(early?.anchoredAt).toBeUndefined();

        const later = await claimLease(t, row._id);
        await t.mutation(internal.banking.advanceCursor, {
            from: "c1",
            historyComplete: true,
            id: row._id,
            lease: later,
            refreshedAt: NOW,
            to: "c2",
        });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: -123.45 });
    });

    it("waits for Plaid's historical backfill before anchoring", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t, "plaid");
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        await file(t, row._id, lease, [bank()]);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: false,
            id: row._id,
            lease,
            refreshedAt: NOW + 3_600_000,
            to: "c1",
        });

        await storeBalance(t, row._id, -12_345, { asOf: NOW + 3_599_000 });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: 0 });
        const early = await t.run((ctx) => ctx.db.get(row._id));
        expect(early?.anchoredAt).toBeUndefined();

        const later = await claimLease(t, row._id);
        await t.mutation(internal.banking.advanceCursor, {
            from: "c1",
            historyComplete: true,
            id: row._id,
            lease: later,
            refreshedAt: NOW + 3_600_000,
            to: "c2",
        });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: -111.11 });
        const anchored = await t.run((ctx) => ctx.db.get(row._id));
        expect(anchored?.anchoredAt).toBeGreaterThanOrEqual(NOW);
    });

    it("waits for a pull that lists history when a balance arrives before it", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);

        await storeBalance(t, row._id, -12_345, { asOf: NOW - 1000 });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: 0 });
        const empty = await claimLease(t, row._id);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease: empty,
            refreshedAt: NOW,
            to: null,
        });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: 0 });
        const early = await t.run((ctx) => ctx.db.get(row._id));
        expect(early?.anchoredAt).toBeUndefined();

        const lease = await claimLease(t, row._id);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW,
            to: "c1",
        });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: -123.45 });
        const pulled = await t.run((ctx) => ctx.db.get(row._id));
        expect(pulled?.anchoredAt).toBeGreaterThanOrEqual(NOW);
    });

    it("still subtracts a filed charge the user deleted", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        await file(t, row._id, lease, [bank({ transactedAt: NOW - 3000 })]);
        const filed = await storedEntry(t, userId, await localIdOf(userId, "bank:stripe:tx_1"));
        if (filed === null) {
            throw new Error("expected the filed charge");
        }
        await t.run((ctx) => ctx.db.patch(filed._id, { deletedAt: NOW }));
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW,
            to: "c1",
        });

        await storeBalance(t, row._id, -12_345, { asOf: NOW - 1000 });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: -111.11 });
    });

    it("never changes a matched ledger account's opening balance", async () => {
        const t = setup();
        await seedLedger(t, "user-1");
        const id = await insertBank(t, "user-1", {
            balance: { asOf: NOW, currency: "USD", currentMinor: -12_345 },
            balances: true,
            cursor: "c1",
            transactionsAsOf: NOW,
        });
        const before = await ledgerAccount(t, "user-1", "checking");

        await storeBalance(t, id, -12_345);

        await expect(ledgerAccount(t, "user-1", "checking")).resolves.toStrictEqual(before);
        const matched = await t.run((ctx) => ctx.db.get(id));
        expect(matched?.anchoredAt).toBeGreaterThanOrEqual(NOW);
    });

    it("keeps an opening balance of zero once anchored", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        await file(t, row._id, lease, [bank({ transactedAt: NOW - 3000 })]);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW,
            to: "c1",
        });

        await storeBalance(t, row._id, -1234, { asOf: NOW - 1000 });
        const anchored = await ledgerAccount(t, userId, localId);
        expect(anchored).toMatchObject({ initialBalance: 0 });
        const anchoredAt = (await t.run((ctx) => ctx.db.get(row._id)))?.anchoredAt;

        const later = await claimLease(t, row._id);
        await t.mutation(internal.banking.advanceCursor, {
            from: "c1",
            historyComplete: true,
            id: row._id,
            lease: later,
            refreshedAt: NOW,
            to: "c2",
        });
        await storeBalance(t, row._id, -20_000, { asOf: NOW - 1000 });

        const after = await ledgerAccount(t, userId, localId);
        expect(after).toMatchObject({ initialBalance: 0, seq: anchored?.seq });
        const unchanged = await t.run((ctx) => ctx.db.get(row._id));
        expect(unchanged?.anchoredAt).toBe(anchoredAt);
        expect(unchanged?.balance?.currentMinor).toBe(-20_000);
    });

    it("leaves the account alone when the balance counts another currency", async () => {
        const t = setup();
        const { row, userId } = await linkedCard(t);
        const localId = filesIntoOf(row);
        const lease = await claimLease(t, row._id);
        await t.mutation(internal.banking.advanceCursor, {
            from: null,
            historyComplete: true,
            id: row._id,
            lease,
            refreshedAt: NOW,
            to: "c1",
        });

        await storeBalance(t, row._id, -12_345, { currency: "EUR" });

        await expect(ledgerAccount(t, userId, localId)).resolves.toMatchObject({ initialBalance: 0 });
        const mismatched = await t.run((ctx) => ctx.db.get(row._id));
        expect(mismatched?.anchoredAt).toBeUndefined();
    });

    it("anchors a relinked account without taking the seq of the account the link creates", async () => {
        const t = setup();
        const owner = await seedAuthUser(t);
        await seedLedger(t, owner.userId);
        const existingInto = await localIdOf(owner.userId, "bank-account:stripe:acct_old");
        await t.run((ctx) =>
            ctx.db.insert(
                "accounts",
                accountRow(owner.userId, existingInto, { kind: "liability", name: "Chase Old Card ••1111" })
            )
        );
        await insertBank(t, owner.userId, {
            accountId: "acct_old",
            balance: null,
            balances: true,
            filesInto: existingInto,
            kind: "credit",
            last4: "1111",
            cursor: "c0",
            name: "Old Card",
            transactionsAsOf: NOW,
        });

        await t.mutation(internal.banking.saveAccounts, {
            accounts: [
                {
                    balance: { asOf: NOW, currency: "USD", currentMinor: -12_345 },
                    balances: true,
                    id: "acct_old",
                    connection: "acct_old",
                    institution: "Chase",
                    kind: "credit",
                    last4: "1111",
                    name: "Old Card",
                    status: "active",
                },
                {
                    balance: null,
                    balances: true,
                    id: "acct_1",
                    connection: "acct_1",
                    institution: "Chase",
                    kind: "credit",
                    last4: "9999",
                    name: "Sapphire",
                    status: "active",
                },
            ],
            grant: null,
            provider: "stripe",
            repair: false,
            userId: owner.userId,
        });

        const anchored = await ledgerAccount(t, owner.userId, existingInto);
        const created = await ledgerAccount(
            t,
            owner.userId,
            await localIdOf(owner.userId, "bank-account:stripe:acct_1")
        );
        expect(anchored).toMatchObject({ initialBalance: -123.45 });
        expect(created?.seq).not.toBe(anchored?.seq);
        await expect(nextSeqOf(t, owner.userId)).resolves.toMatchObject({ nextSeq: (anchored?.seq ?? 0) + 1 });
    });
});
