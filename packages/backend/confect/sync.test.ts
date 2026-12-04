/// <reference types="vite/client" />

import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { TestConvex } from "convex-test";
import type { FunctionArgs } from "convex/server";
import { ConvexError } from "convex/values";
import { describe, expect, it, vi } from "vite-plus/test";

import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { DELETION_JOBS_PER_USER } from "./accountDeletion";
import { SYNCED_TABLES } from "./lib/syncTables";
import { PUSH_BATCH_LIMIT } from "./sync";
import { authenticatedAs, grantPro, seedAuthUser, seedProUser } from "./test.helpers";
import type { SeededIdentity } from "./test.helpers";

function harness() {
    const t = convexTest(schema, modules);
    revenuecatTest.register(t);
    return t;
}

const modules = import.meta.glob("../convex/**/*.ts");

type TestClient = TestConvex<typeof schema>;

const settle = (t: TestClient) => t.finishAllScheduledFunctions(vi.runAllTimers);

type PushRows = FunctionArgs<typeof api.sync.push>["rows"];
type Arm<T extends PushRows[number]["table"]> = Extract<PushRows[number], { table: T }>;

const PROFILE_WORK = "0b8f3c3e-6a51-4c4e-9f3b-2a7d5e1c9a10";
const PROFILE_FAMILY = "5d2a9e47-1c3b-4f8a-b6d0-7e9c2f4a8b31";

const DEVICE_A = "device-aaaa";
const DEVICE_B = "device-bbbb";

const transactionFields = (overrides: Partial<Arm<"transactions">["fields"]> = {}): Arm<"transactions">["fields"] => ({
    accountId: null,
    amount: 12.5,
    amountUsd: 12.5,
    categoryId: null,
    currency: "USD",
    customColor: null,
    date: 1_700_000_000_000,
    day: 1_700_000_000_000,
    details: null,
    emoji: null,
    exchangeRate: 1,
    exchangeRateType: "official",
    icon: null,
    imageColor: null,
    imageKey: null,
    income: false,
    month: 1_700_000_000_000,
    note: "coffee",
    onceRecurring: false,
    recurringCoefficient: 1,
    recurringEndDate: null,
    recurringType: 0,
    ...overrides,
});

const accountFields = (overrides: Partial<Arm<"accounts">["fields"]> = {}): Arm<"accounts">["fields"] => ({
    currency: "USD",
    customColor: null,
    dateCreated: 1_700_000_000_000,
    emoji: null,
    icon: null,
    imageColor: null,
    imageKey: null,
    initialBalance: 250,
    initialBalanceDate: 1_700_000_000_000,
    initialBalanceUsd: 250,
    name: "Checking",
    sortOrder: 0,
    ...overrides,
});

const categoryFields = (overrides: Partial<Arm<"categories">["fields"]> = {}): Arm<"categories">["fields"] => ({
    color: "#FFFFFF",
    dateCreated: null,
    emoji: null,
    icon: null,
    income: false,
    name: "Groceries",
    parentId: null,
    sortOrder: 0,
    ...overrides,
});

function transactionRow(
    localId: string,
    updatedAt: number,
    options: {
        deletedAt?: number | null;
        fields?: Partial<Arm<"transactions">["fields"]>;
        restoredAt?: number;
    } = {}
): Arm<"transactions"> {
    return {
        deletedAt: options.deletedAt ?? null,
        fields: transactionFields(options.fields),
        localId,
        ...(options.restoredAt !== undefined && { restoredAt: options.restoredAt }),
        table: "transactions",
        updatedAt,
    };
}

function categoryRow(localId: string, updatedAt: number): Arm<"categories"> {
    return {
        deletedAt: null,
        fields: categoryFields(),
        localId,
        table: "categories",
        updatedAt,
    };
}

function pushAs(t: TestClient, who: SeededIdentity, deviceId: string, rows: PushRows) {
    return authenticatedAs(t, who).mutation(api.sync.push, { deviceId, rows });
}

function pullAs(t: TestClient, who: SeededIdentity, cursor: number, limit?: number) {
    return authenticatedAs(t, who).query(api.sync.pullSince, { cursor, limit });
}

describe("push authorization", () => {
    it("refuses a caller with no session", async () => {
        const t = harness();

        await expect(
            t.mutation(api.sync.push, {
                deviceId: DEVICE_A,
                rows: [transactionRow("t1", 100)],
            })
        ).rejects.toThrow(ConvexError);
    });

    it("stores the row under the caller's own id, never an argument", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);

        const stored = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toHaveLength(1);
        expect(stored[0].userId).toBe(owner.userId);
    });

    it("keeps two accounts' ledgers apart", async () => {
        const t = harness();
        const first = await seedProUser(t);
        const second = await seedProUser(t);

        await pushAs(t, first, DEVICE_A, [transactionRow("shared-id", 100)]);
        await pushAs(t, second, DEVICE_B, [transactionRow("shared-id", 200)]);

        const page = await pullAs(t, first, 0);
        expect(page.rows).toHaveLength(1);
        expect(page.rows[0].updatedAt).toBe(100);
    });

    it("refuses a push once the purge has started, and allows one before it", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const { resumeSecret } = await authenticatedAs(t, owner).mutation(api.accountDeletion.prepare, {});

        await pushAs(t, owner, DEVICE_A, [transactionRow("before", 100)]);

        await t.mutation(api.accountDeletion.recordAppleRevocation, { resumeSecret });
        await t.mutation(api.accountDeletion.advance, { resumeSecret });

        await expect(pushAs(t, owner, DEVICE_A, [transactionRow("after", 200)])).rejects.toThrow(ConvexError);
        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(0);
    });

    it("refuses a batch larger than the per-transaction budget", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const rows = Array.from({ length: PUSH_BATCH_LIMIT + 1 }, (_, i) => transactionRow(`t${i}`, 100));

        await expect(pushAs(t, owner, DEVICE_A, rows)).rejects.toThrow(ConvexError);
    });
});

describe("profiles", () => {
    it("keeps each profile's rows and counter apart from Personal and from each other", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const client = authenticatedAs(t, owner);

        await pushAs(t, owner, DEVICE_A, [transactionRow("personal-row", 100)]);
        await client.mutation(api.sync.push, {
            deviceId: DEVICE_A,
            profileId: PROFILE_WORK,
            rows: [transactionRow("work-row", 200), transactionRow("work-row-2", 201)],
        });

        const personal = await pullAs(t, owner, 0);
        const work = await client.query(api.sync.pullSince, { cursor: 0, profileId: PROFILE_WORK });
        const family = await client.query(api.sync.pullSince, { cursor: 0, profileId: PROFILE_FAMILY });

        expect(personal.rows.map((row) => row.localId)).toStrictEqual(["personal-row"]);
        expect(work.rows.map((row) => row.localId)).toStrictEqual(["work-row", "work-row-2"]);
        expect(family.rows).toHaveLength(0);
        await expect(client.query(api.sync.currentSeq, {})).resolves.toBe(2);
        await expect(client.query(api.sync.currentSeq, { profileId: PROFILE_WORK })).resolves.toBe(3);
    });

    it("does not let another account read a profile by guessing its id", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);
        const ownerClient = authenticatedAs(t, owner);
        const strangerClient = authenticatedAs(t, stranger);

        await ownerClient.mutation(api.sync.push, {
            deviceId: DEVICE_A,
            profileId: PROFILE_WORK,
            rows: [transactionRow("work-row", 200)],
        });

        const page = await strangerClient.query(api.sync.pullSince, {
            cursor: 0,
            profileId: PROFILE_WORK,
        });
        expect(page.rows).toHaveLength(0);

        vi.useFakeTimers();
        try {
            await ownerClient.mutation(api.ledgerCells.build, { profileId: PROFILE_WORK });
            await settle(t);
            await strangerClient.mutation(api.ledgerCells.build, { profileId: PROFILE_WORK });
            await settle(t);
        } finally {
            vi.useRealTimers();
        }

        const recent = await ownerClient.query(api.sync.pullRecent, {
            profileId: PROFILE_WORK,
            since: 0,
            tables: ["transactions"],
        });
        expect(recent?.rows.map((row) => row.localId)).toContain("work-row");

        const strangerRecent = await strangerClient.query(api.sync.pullRecent, {
            profileId: PROFILE_WORK,
            since: 0,
            tables: ["transactions"],
        });
        expect(strangerRecent?.rows).toHaveLength(0);
    });

    it("refuses a profile id that is not a UUID, so it cannot reach into another owner's range", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await expect(
            authenticatedAs(t, owner).mutation(api.sync.push, {
                deviceId: DEVICE_A,
                profileId: "x:../other",
                rows: [transactionRow("t1", 100)],
            })
        ).rejects.toThrow();
    });

    it("purges every profile's rows and counters with the account", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const client = authenticatedAs(t, owner);
        const bystander = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("personal-row", 100)]);
        await client.mutation(api.sync.push, {
            deviceId: DEVICE_A,
            profileId: PROFILE_WORK,
            rows: [transactionRow("work-row", 200)],
        });
        await pushAs(t, bystander, DEVICE_B, [transactionRow("bystander-row", 300)]);

        const { resumeSecret } = await client.mutation(api.accountDeletion.prepare, {});
        await t.mutation(api.accountDeletion.recordAppleRevocation, { resumeSecret });
        let status = await t.mutation(api.accountDeletion.advance, { resumeSecret });
        for (let step = 0; status.phase !== "purged" && step < 10; step += 1) {
            status = await t.mutation(api.accountDeletion.advance, { resumeSecret });
        }

        const transactions = await t.run((ctx) => ctx.db.query("transactions").collect());
        const states = await t.run((ctx) => ctx.db.query("syncState").collect());
        expect(transactions.map((row) => row.localId)).toStrictEqual(["bystander-row"]);
        expect(states.map((row) => row.userId)).toStrictEqual([bystander.userId]);
    });
});

describe("push table coverage", () => {
    it("accepts and round-trips a row from every table the outbox drains", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const rows: PushRows = [
            {
                deletedAt: null,
                fields: { color: null, name: "festival", sortOrder: 0 },
                localId: "tag-1",
                table: "tags",
                updatedAt: 1,
            },
            {
                deletedAt: null,
                fields: { tagId: "tag-1", transactionId: "tx-1" },
                localId: "tt-1",
                table: "transactionTags",
                updatedAt: 2,
            },
            {
                deletedAt: null,
                fields: {
                    imageColor: null,
                    imageKey: null,
                    sortOrder: 0,
                    transactionId: "tx-1",
                },
                localId: "tp-1",
                table: "transactionPhotos",
                updatedAt: 3,
            },
            {
                deletedAt: null,
                fields: {
                    amount: 5,
                    categoryId: null,
                    sortOrder: 0,
                    transactionId: "tx-1",
                },
                localId: "ts-1",
                table: "transactionSplits",
                updatedAt: 4,
            },
            {
                deletedAt: null,
                fields: { accountId: "acct-1", dateCreated: 5, transactionId: "tx-1" },
                localId: "plan-1",
                table: "installmentPlans",
                updatedAt: 5,
            },
            {
                deletedAt: null,
                fields: { amount: 20, dueDate: 1_700_000_000_000, planId: "plan-1", sequence: 1 },
                localId: "inst-1",
                table: "installments",
                updatedAt: 6,
            },
            {
                deletedAt: null,
                fields: { amount: 40, amountUsd: 40, date: 1_699_000_000_000, planId: "plan-1" },
                localId: "out-1",
                table: "outsidePayments",
                updatedAt: 7,
            },
            {
                deletedAt: null,
                fields: { amount: 20, dateCreated: 1_699_500_000_000, planId: "plan-1", transferId: "tx-1" },
                localId: "allocation-1",
                table: "installmentAllocations",
                updatedAt: 7,
            },
            {
                deletedAt: null,
                fields: { accountId: "acct-1", amount: -50, amountUsd: -50, date: 1_698_000_000_000, note: "" },
                localId: "move-1",
                table: "outsideMoves",
                updatedAt: 8,
            },
            {
                deletedAt: null,
                fields: { imageKey: null, name: "invoice.pdf", sortOrder: 0, transactionId: "tx-1" },
                localId: "att-1",
                table: "transactionAttachments",
                updatedAt: 9,
            },
            {
                deletedAt: null,
                fields: { amount: null, categoryId: "cat-1", currency: null, month: 202_703 },
                localId: "bp-1",
                table: "budgetPlans",
                updatedAt: 10,
            },
            {
                deletedAt: null,
                fields: {
                    customColor: null,
                    dateCreated: 11,
                    emoji: null,
                    icon: "work",
                    imageColor: null,
                    imageKey: null,
                    name: "Work",
                    sortOrder: 1,
                },
                localId: PROFILE_WORK,
                table: "profiles",
                updatedAt: 11,
            },
        ];

        await pushAs(t, owner, DEVICE_A, rows);

        const page = await pullAs(t, owner, 0);
        expect(page.rows.map((row) => row.table).sort()).toStrictEqual([
            "budgetPlans",
            "installmentAllocations",
            "installmentPlans",
            "installments",
            "outsideMoves",
            "outsidePayments",
            "profiles",
            "tags",
            "transactionAttachments",
            "transactionPhotos",
            "transactionSplits",
            "transactionTags",
        ]);
        const tag = page.rows.find((row) => row.table === "tags");
        expect(tag?.fields).toMatchObject({ name: "festival", sortOrder: 0 });
    });

    it("keeps a transfer's installment link when a build that predates it edits the transfer", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const transfer = (updatedAt: number, fields: Partial<Arm<"transfers">["fields"]>): Arm<"transfers"> => ({
            deletedAt: null,
            fields: {
                date: 1_700_000_000_000,
                dateCreated: 1_700_000_000_000,
                day: 1_700_000_000_000,
                exchangeRate: null,
                exchangeRateType: null,
                fromAccountId: "bank",
                fromAmount: 20,
                fromAmountUsd: 20,
                fromCurrency: "USD",
                month: 1_700_000_000_000,
                note: "",
                toAccountId: "cashea",
                toAmount: 20,
                toAmountUsd: 20,
                toCurrency: "USD",
                ...fields,
            },
            localId: "tr-1",
            table: "transfers",
            updatedAt,
        });

        await pushAs(t, owner, DEVICE_A, [transfer(1, { installmentPlanId: "plan-1" })]);
        await pushAs(t, owner, DEVICE_B, [transfer(2, { note: "cuota 2" })]);

        const [row] = (await pullAs(t, owner, 0)).rows;
        expect(row?.fields).toMatchObject({ installmentPlanId: "plan-1", note: "cuota 2" });
    });

    it("keeps a late fee's cuota link when a build that predates it edits the fee", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("fee-1", 1, { fields: { installmentId: "cuota-3" } })]);
        await pushAs(t, owner, DEVICE_B, [transactionRow("fee-1", 2, { fields: { note: "Recargo" } })]);

        const [row] = (await pullAs(t, owner, 0)).rows;
        expect(row?.fields).toMatchObject({ installmentId: "cuota-3", note: "Recargo" });
    });

    it("round-trips an account and a transaction that names it", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [
            {
                deletedAt: null,
                fields: accountFields({ currency: "EUR", initialBalanceUsd: null }),
                localId: "acct-1",
                table: "accounts",
                updatedAt: 1,
            },
            transactionRow("t1", 2, { fields: { accountId: "acct-1" } }),
        ]);

        const page = await pullAs(t, owner, 0);
        const account = page.rows.find((row) => row.table === "accounts");
        expect(account?.localId).toBe("acct-1");
        expect(account?.fields).toMatchObject({
            currency: "EUR",
            initialBalance: 250,
            initialBalanceUsd: null,
            name: "Checking",
            sortOrder: 0,
        });
        const transaction = page.rows.find((row) => row.table === "transactions");
        expect(transaction?.fields.accountId).toBe("acct-1");
    });

    it("keeps an account's check when a build that predates it renames the account", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const account = (updatedAt: number, fields: Partial<Arm<"accounts">["fields"]>): Arm<"accounts"> => ({
            deletedAt: null,
            fields: accountFields(fields),
            localId: "acct-1",
            table: "accounts",
            updatedAt,
        });

        await pushAs(t, owner, DEVICE_A, [account(1, { checkedAt: 1_700_000_500_000 })]);
        await pushAs(t, owner, DEVICE_B, [account(2, { name: "Everyday" })]);

        const [row] = (await pullAs(t, owner, 0)).rows;
        expect(row?.fields).toMatchObject({ checkedAt: 1_700_000_500_000, name: "Everyday" });
    });

    it("keeps an account archived when a build that predates it renames the account", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const account = (updatedAt: number, fields: Partial<Arm<"accounts">["fields"]>): Arm<"accounts"> => ({
            deletedAt: null,
            fields: accountFields(fields),
            localId: "acct-1",
            table: "accounts",
            updatedAt,
        });

        await pushAs(t, owner, DEVICE_A, [account(1, { archivedAt: 1_700_000_500_000 })]);
        await pushAs(t, owner, DEVICE_B, [account(2, { name: "Everyday" })]);

        const [row] = (await pullAs(t, owner, 0)).rows;
        expect(row?.fields).toMatchObject({ archivedAt: 1_700_000_500_000, name: "Everyday" });
    });

    it("round-trips resolved and pending custom transaction rate triples", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("resolved-custom", 1, {
                fields: { amountUsd: 1.801802, exchangeRate: 55.5, exchangeRateType: "custom" },
            }),
            transactionRow("pending-custom", 2, {
                fields: { amountUsd: null, exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);

        const page = await pullAs(t, owner, 0);
        expect(page.rows.find((row) => row.localId === "resolved-custom")?.fields).toMatchObject({
            amountUsd: 1.801802,
            exchangeRate: 55.5,
            exchangeRateType: "custom",
        });
        expect(page.rows.find((row) => row.localId === "pending-custom")?.fields).toMatchObject({
            amountUsd: null,
            exchangeRate: null,
            exchangeRateType: "custom",
        });
    });

    it("leaves off a field a stored row predates, and serves a stored null as null", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        const { accountId: _absent, ...legacy } = transactionFields();
        await t.run(async (ctx) => {
            const envelope = { deletedAt: null, deviceId: DEVICE_A, updatedAt: 100, userId: owner.userId };
            await ctx.db.insert("transactions", { ...envelope, ...legacy, localId: "t-legacy", seq: 1 });
            await ctx.db.insert("transactions", { ...envelope, ...transactionFields(), localId: "t-null", seq: 2 });
            await ctx.db.insert("syncState", { nextSeq: 3, userId: owner.userId });
        });

        const page = await pullAs(t, owner, 0);
        const fields = new Map(page.rows.map((row) => [row.localId, row.fields]));
        expect(fields.get("t-legacy")).not.toHaveProperty("accountId");
        expect(fields.get("t-null")).toHaveProperty("accountId", null);
    });
});

describe("push sequencing", () => {
    it("stamps each accepted row with the next seq and bumps the counter once", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        const result = await pushAs(t, owner, DEVICE_A, [
            categoryRow("c1", 100),
            transactionRow("t1", 101),
            transactionRow("t2", 102),
        ]);

        expect(result).toStrictEqual({ accepted: 3, nextSeq: 4, skipped: 0 });
        const states = await t.run((ctx) => ctx.db.query("syncState").collect());
        expect(states).toHaveLength(1);
        expect(states[0].nextSeq).toBe(4);
    });

    it("continues the sequence across batches", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);
        await pushAs(t, owner, DEVICE_A, [transactionRow("t2", 101)]);

        const page = await pullAs(t, owner, 0);
        expect(page.rows.map((row) => row.seq)).toStrictEqual([1, 2]);
    });

    it("leaves the counter alone when a whole batch is a no-op", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);
        const replay = await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);

        expect(replay).toStrictEqual({ accepted: 0, nextSeq: 2, skipped: 1 });
    });

    it("upserts by localId rather than inserting a second copy", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);
        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 200, { fields: { note: "tea" } })]);

        const stored = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toHaveLength(1);
        expect(stored[0].note).toBe("tea");
    });

    it("keys appMeta on the meta key, not on a row id", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [
            {
                deletedAt: null,
                fields: { value: "USD" },
                localId: "currency",
                table: "appMeta",
                updatedAt: 100,
            },
        ]);
        await pushAs(t, owner, DEVICE_B, [
            {
                deletedAt: null,
                fields: { value: "EUR" },
                localId: "currency",
                table: "appMeta",
                updatedAt: 200,
            },
        ]);

        const stored = await t.run((ctx) => ctx.db.query("appMeta").collect());
        expect(stored).toHaveLength(1);
        expect(stored[0].value).toBe("EUR");
    });
});

describe("push conflict resolution", () => {
    it("R1 — a tombstone beats a strictly newer edit", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100, { deletedAt: 100 })]);
        const result = await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 500, { fields: { note: "resurrected" } }),
        ]);

        expect(result.accepted).toBe(0);
        const stored = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored[0].deletedAt).toBe(100);
        expect(stored[0].note).not.toBe("resurrected");
    });

    it("R1 — a tombstone lands on top of a newer live row", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 500)]);
        await pushAs(t, owner, DEVICE_B, [transactionRow("t1", 100, { deletedAt: 100 })]);

        const stored = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored[0].deletedAt).toBe(100);
    });

    it("a restore lands on its tombstone and reaches the next pull with its marker", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100, { deletedAt: 100 })]);
        const consumed = await pullAs(t, owner, 0);
        const restore = await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 200, { restoredAt: 200 })]);
        const stale = await pushAs(t, owner, DEVICE_B, [transactionRow("t1", 100, { deletedAt: 100 })]);

        expect(restore.accepted).toBe(1);
        expect(stale.accepted).toBe(0);
        const page = await pullAs(t, owner, consumed.cursor);
        expect(page.rows).toMatchObject([{ deletedAt: null, localId: "t1", restoredAt: 200 }]);
    });

    it("R2 — the greater updatedAt takes the whole row", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 500, { fields: { note: "newer" } })]);
        const consumed = await pullAs(t, owner, 0);
        const stale = await pushAs(t, owner, DEVICE_B, [transactionRow("t1", 100, { fields: { note: "older" } })]);

        expect(stale.skipped).toBe(1);
        await expect(pullAs(t, owner, consumed.cursor)).resolves.toMatchObject({ rows: [] });
        const stored = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored[0].note).toBe("newer");
    });

    it("R2 — an exact tie breaks on the greater deviceId, both ways round", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100, { fields: { note: "from-a" } })]);
        await pushAs(t, owner, DEVICE_B, [transactionRow("t1", 100, { fields: { note: "from-b" } })]);
        const reverse = await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, { fields: { note: "from-a-again" } }),
        ]);

        expect(reverse.accepted).toBe(0);
        const stored = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored[0].note).toBe("from-b");
    });

    it("preserves pending custom policy against an equal-timestamp old-client official backfill", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);

        const result = await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 100, {
                fields: { amountUsd: 2.5, currency: "VES", exchangeRate: 40, exchangeRateType: "official" },
            }),
        ]);

        expect(result.skipped).toBe(1);
        const [stored] = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toMatchObject({ amountUsd: null, exchangeRate: null, exchangeRateType: "custom" });
    });

    it("preserves pending custom policy when the equal-timestamp official backfill arrived first", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 100, {
                fields: { amountUsd: 2.5, currency: "VES", exchangeRate: 40, exchangeRateType: "official" },
            }),
        ]);

        const result = await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);

        expect(result.accepted).toBe(1);
        const [stored] = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toMatchObject({ amountUsd: null, exchangeRate: null, exchangeRateType: "custom" });
    });

    it("treats omitted legacy nullable fields as null when pending custom arrives first", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);

        const result = await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 100, {
                fields: {
                    amountUsd: 2.5,
                    currency: "VES",
                    exchangeRate: 40,
                    exchangeRateType: "official",
                    recurringAnchorDay: null,
                    transferId: null,
                },
            }),
        ]);

        expect(result.skipped).toBe(1);
        const [stored] = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toMatchObject({ amountUsd: null, exchangeRate: null, exchangeRateType: "custom" });
    });

    it("treats omitted legacy nullable fields as null when official arrives first", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 100, {
                fields: {
                    amountUsd: 2.5,
                    currency: "VES",
                    exchangeRate: 40,
                    exchangeRateType: "official",
                    recurringAnchorDay: null,
                    transferId: null,
                },
            }),
        ]);

        const result = await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);

        expect(result.accepted).toBe(1);
        const [stored] = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toMatchObject({ amountUsd: null, exchangeRate: null, exchangeRateType: "custom" });
    });

    it("re-emits pending custom after the losing device passed its original sequence", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);
        const consumed = await pullAs(t, owner, 0);

        const result = await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 100, {
                fields: { amountUsd: 2.5, currency: "VES", exchangeRate: 40, exchangeRateType: "official" },
            }),
        ]);
        const correction = await pullAs(t, owner, consumed.cursor);

        expect(result).toMatchObject({ accepted: 0, skipped: 1 });
        expect(correction.rows).toHaveLength(1);
        expect(correction.rows[0]).toMatchObject({
            fields: { amountUsd: null, exchangeRate: null, exchangeRateType: "custom" },
            localId: "t1",
        });
        expect(correction.cursor).toBeGreaterThan(consumed.cursor);
    });

    it("coalesces duplicate losing backfills into one correction emission", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);
        const consumed = await pullAs(t, owner, 0);
        const legacyBackfill = transactionRow("t1", 100, {
            fields: { amountUsd: 2.5, currency: "VES", exchangeRate: 40, exchangeRateType: "official" },
        });

        const result = await pushAs(t, owner, DEVICE_B, [legacyBackfill, legacyBackfill]);
        const correction = await pullAs(t, owner, consumed.cursor);

        expect(result).toMatchObject({ accepted: 0, skipped: 2 });
        expect(correction.rows).toHaveLength(1);
        await expect(pullAs(t, owner, correction.cursor)).resolves.toMatchObject({ rows: [] });
    });

    it("re-emits one correction for an identical losing backfill in a later push", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);
        const consumed = await pullAs(t, owner, 0);
        const legacyBackfill = transactionRow("t1", 100, {
            fields: { amountUsd: 2.5, currency: "VES", exchangeRate: 40, exchangeRateType: "official" },
        });
        await pushAs(t, owner, DEVICE_B, [legacyBackfill]);
        const firstCorrection = await pullAs(t, owner, consumed.cursor);

        const retry = await pushAs(t, owner, DEVICE_B, [legacyBackfill]);
        const secondCorrection = await pullAs(t, owner, firstCorrection.cursor);

        expect(retry).toMatchObject({ accepted: 0, skipped: 1 });
        expect(secondCorrection.rows).toHaveLength(1);
        expect(secondCorrection.rows[0]).toMatchObject({
            fields: { amountUsd: null, exchangeRate: null, exchangeRateType: "custom" },
        });
        await expect(pullAs(t, owner, secondCorrection.cursor)).resolves.toMatchObject({ rows: [] });
    });

    it("keeps normal deviceId tie-breaking when an equal-timestamp official edit changes a business field", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);

        const result = await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 100, {
                fields: {
                    amountUsd: 2.5,
                    currency: "VES",
                    exchangeRate: 40,
                    exchangeRateType: "official",
                    note: "intentional policy edit",
                },
            }),
        ]);

        expect(result.accepted).toBe(1);
        const [stored] = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toMatchObject({ exchangeRateType: "official", note: "intentional policy edit" });
    });

    it("accepts a genuinely newer user edit from pending custom to official", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: { amountUsd: null, currency: "VES", exchangeRate: null, exchangeRateType: "custom" },
            }),
        ]);

        const result = await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 101, {
                fields: { amountUsd: 2.5, currency: "VES", exchangeRate: 40, exchangeRateType: "official" },
            }),
        ]);

        expect(result.accepted).toBe(1);
        const [stored] = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toMatchObject({ amountUsd: 2.5, exchangeRate: 40, exchangeRateType: "official" });
    });
});

describe("pullSince", () => {
    it("refuses a caller with no session", async () => {
        const t = harness();

        await expect(t.query(api.sync.pullSince, { cursor: 0 })).rejects.toThrow(ConvexError);
    });

    it("merge-sorts six streams into one seq-ordered log", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100),
            categoryRow("c1", 101),
            {
                deletedAt: null,
                fields: {
                    amount: 100,
                    amountUsd: 100,
                    categoryId: "c1",
                    currency: "USD",
                    dateCreated: null,
                    green: false,
                    name: null,
                    rollover: false,
                    startDate: null,
                    type: 0,
                },
                localId: "b1",
                table: "budgets",
                updatedAt: 102,
            },
            transactionRow("t2", 103),
        ]);

        const page = await pullAs(t, owner, 0);

        expect(page.rows.map((row) => [row.table, row.localId])).toStrictEqual([
            ["transactions", "t1"],
            ["categories", "c1"],
            ["budgets", "b1"],
            ["transactions", "t2"],
        ]);
        expect(page.cursor).toBe(4);
        expect(page.hasMore).toBeFalsy();
    });

    it("walks only the tables a scoped re-read names", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100),
            categoryRow("c1", 101),
            {
                deletedAt: null,
                fields: { accountId: "acct-1", dateCreated: 5, transactionId: "t1" },
                localId: "plan-1",
                table: "installmentPlans",
                updatedAt: 102,
            },
        ]);

        const page = await authenticatedAs(t, owner).query(api.sync.pullSince, {
            cursor: 0,
            tables: ["installmentPlans", "installments"],
        });

        expect(page.rows.map((row) => [row.table, row.localId])).toStrictEqual([["installmentPlans", "plan-1"]]);
        expect(page.cursor).toBe(3);
    });

    it("serves only what is strictly after the cursor", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100),
            transactionRow("t2", 101),
            transactionRow("t3", 102),
        ]);

        const page = await pullAs(t, owner, 2);

        expect(page.rows.map((row) => row.localId)).toStrictEqual(["t3"]);
    });

    it("pages a log longer than the limit without dropping a row", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(
            t,
            owner,
            DEVICE_A,
            Array.from({ length: 7 }, (_, i) => transactionRow(`t${i}`, 100 + i))
        );

        const seen: string[] = [];
        let cursor = 0;
        for (let guard = 0; guard < 10; guard += 1) {
            const { cursor: nextCursor, hasMore, rows } = await pullAs(t, owner, cursor, 3);
            seen.push(...rows.map((row) => row.localId));
            cursor = nextCursor;
            if (!hasMore) {
                break;
            }
        }

        expect(seen).toStrictEqual(["t0", "t1", "t2", "t3", "t4", "t5", "t6"]);
    });

    it("carries the full field payload, tombstone included", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                deletedAt: 150,
                fields: { amount: 9.99, note: "gone" },
            }),
        ]);

        const page = await pullAs(t, owner, 0);

        expect(page.rows[0].deletedAt).toBe(150);
        expect(page.rows[0].deviceId).toBe(DEVICE_A);
        expect(page.rows[0].fields.note).toBe("gone");
        expect(page.rows[0].fields.amount).toBe(9.99);
    });

    it("serves appMeta under the key it was pushed with", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            {
                deletedAt: null,
                fields: { value: "1" },
                localId: "currencyChosen",
                table: "appMeta",
                updatedAt: 100,
            },
        ]);

        const page = await pullAs(t, owner, 0);

        expect(page.rows[0].localId).toBe("currencyChosen");
        expect(page.rows[0].deletedAt).toBeNull();
        expect(page.rows[0].fields.value).toBe("1");
    });

    it("serves the first rows after the cursor across gaps, shared seqs and table scopes", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        const tables = ["transactions", "categories", "accounts", "appMeta"] as const;
        await pushAs(
            t,
            owner,
            DEVICE_A,
            Array.from({ length: 60 }, (_, i): PushRows[number] => {
                const table = tables[i % tables.length];
                if (table === "appMeta") {
                    return { deletedAt: null, fields: { value: `${i}` }, localId: `k${i}`, table, updatedAt: i };
                }
                if (table === "accounts") {
                    return { deletedAt: null, fields: accountFields(), localId: `a${i}`, table, updatedAt: i };
                }
                return table === "categories" ? categoryRow(`c${i}`, i) : transactionRow(`t${i}`, i);
            })
        );

        let state = 7;
        const random = () => {
            state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
            return state / 2_147_483_648;
        };
        const stored = await t.run(async (ctx) => {
            const docs = (await Promise.all(tables.map((table) => ctx.db.query(table).collect()))).flat();
            let seq = 0;
            for (const doc of docs.toSorted((a, b) => a.seq - b.seq)) {
                const roll = random();
                if (roll < 0.15) {
                    seq += 10_000;
                } else if (roll >= 0.3) {
                    seq += roll < 0.65 ? 1 : Math.ceil(random() * 40);
                }
                await ctx.db.patch(doc._id, { seq });
            }
            return Promise.all(tables.map((table) => ctx.db.query(table).withIndex("by_user_and_seq").collect()));
        });

        const seqs = [...new Set(stored.flat().map((doc) => doc.seq))];
        const cursors = [0, ...seqs.filter((_, i) => i % 3 === 0), ...seqs.slice(-2), Math.max(...seqs) + 1];
        const scopes = [undefined, ["transactions"], ["categories", "transactions", "appMeta"]] as const;
        const client = authenticatedAs(t, owner);
        for (const scope of scopes) {
            const named =
                scope ??
                SYNCED_TABLES.filter((table): table is (typeof tables)[number] =>
                    tables.some((seeded) => seeded === table)
                );
            const log = named
                .flatMap((table) =>
                    stored[tables.indexOf(table)].map((doc) => ({
                        localId: "localId" in doc ? doc.localId : doc.key,
                        seq: doc.seq,
                        table,
                    }))
                )
                .toSorted((a, b) => a.seq - b.seq);
            for (const limit of [1, 2, 5, 13, 1000]) {
                for (const cursor of cursors) {
                    const after = log.filter((row) => row.seq > cursor);
                    const expected = after.slice(0, limit);
                    const page = await client.query(api.sync.pullSince, {
                        cursor,
                        limit,
                        ...(scope && { tables: [...scope] }),
                    });
                    expect({
                        cursor: page.cursor,
                        hasMore: page.hasMore,
                        rows: page.rows.map(({ localId, seq, table }) => ({ localId, seq, table })),
                    }).toStrictEqual({
                        cursor: expected.at(-1)?.seq ?? cursor,
                        hasMore: after.length >= limit,
                        rows: expected,
                    });
                }
            }
        }
    });

    it("leaves the cursor where it was when nothing is new", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);

        const page = await pullAs(t, owner, 1);

        expect(page.rows).toStrictEqual([]);
        expect(page.cursor).toBe(1);
        expect(page.hasMore).toBeFalsy();
    });
});

describe("signed-out answers", () => {
    const revoked = (identity: SeededIdentity) => ({ ...identity, sessionId: "session-that-was-revoked" });

    it("answers pushV2 with null and writes nothing, while push keeps throwing", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [transactionRow("live", 100)]);

        await expect(
            authenticatedAs(t, revoked(owner)).mutation(api.sync.pushV2, {
                deviceId: DEVICE_B,
                rows: [transactionRow("revoked", 200)],
            })
        ).resolves.toBeNull();
        await expect(
            t.mutation(api.sync.pushV2, { deviceId: DEVICE_B, rows: [transactionRow("signed-out", 300)] })
        ).resolves.toBeNull();
        await expect(
            authenticatedAs(t, revoked(owner)).mutation(api.sync.push, {
                deviceId: DEVICE_B,
                rows: [transactionRow("refused", 400)],
            })
        ).rejects.toThrow(ConvexError);

        const stored = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored.map((row) => row.localId)).toStrictEqual(["live"]);
    });

    it("answers pullSinceV2 with null, never an empty page", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);

        await expect(authenticatedAs(t, revoked(owner)).query(api.sync.pullSinceV2, { cursor: 0 })).resolves.toBeNull();
        await expect(t.query(api.sync.pullSinceV2, { cursor: 0 })).resolves.toBeNull();
        await expect(authenticatedAs(t, revoked(owner)).query(api.sync.pullSince, { cursor: 0 })).rejects.toThrow(
            ConvexError
        );
    });

    it("answers the same as the originals while the session is live", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);

        const [legacy, live] = await Promise.all([
            authenticatedAs(t, owner).query(api.sync.pullSince, { cursor: 0 }),
            authenticatedAs(t, owner).query(api.sync.pullSinceV2, { cursor: 0 }),
        ]);
        expect(live).toStrictEqual(legacy);

        const pushed = await authenticatedAs(t, owner).mutation(api.sync.pushV2, {
            deviceId: DEVICE_A,
            rows: [transactionRow("t2", 200)],
        });
        expect(pushed).toStrictEqual({ accepted: 1, nextSeq: 3, skipped: 0 });
        await expect(authenticatedAs(t, owner).query(api.sync.pullSinceV2, { cursor: 1 })).resolves.toMatchObject({
            rows: [{ localId: "t2" }],
        });
    });
});

describe("currentSeq", () => {
    it("is zero for an account that has never pushed", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await expect(authenticatedAs(t, owner).query(api.sync.currentSeq, {})).resolves.toBe(0);
    });

    it("moves when any device pushes", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);

        await expect(authenticatedAs(t, owner).query(api.sync.currentSeq, {})).resolves.toBe(2);
    });

    it("answers zero to a caller with no session instead of another account's watermark", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100)]);

        await expect(t.query(api.sync.currentSeq, {})).resolves.toBe(0);
    });
});

describe("the Pro gate", () => {
    it("refuses a push from an account without Pro, and writes nothing", async () => {
        const t = harness();
        const free = await seedAuthUser(t);

        await expect(
            authenticatedAs(t, free).mutation(api.sync.push, { deviceId: DEVICE_A, rows: [transactionRow("a", 1)] })
        ).rejects.toThrow("Pro");

        const rows = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(rows).toStrictEqual([]);
    });

    it("refuses a pull from an account without Pro", async () => {
        const t = harness();
        const free = await seedAuthUser(t);

        await expect(authenticatedAs(t, free).query(api.sync.pullSince, { cursor: 0 })).rejects.toThrow("Pro");
    });

    it("lets the same account through the moment the entitlement lands", async () => {
        const t = harness();
        const owner = await seedAuthUser(t);
        await expect(
            authenticatedAs(t, owner).mutation(api.sync.push, { deviceId: DEVICE_A, rows: [transactionRow("a", 1)] })
        ).rejects.toThrow("Pro");

        await grantPro(t, owner);

        await expect(
            authenticatedAs(t, owner).mutation(api.sync.push, { deviceId: DEVICE_A, rows: [transactionRow("a", 1)] })
        ).resolves.toMatchObject({ accepted: 1, skipped: 0 });
        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(1);
    });
});

describe("push during account deletion", () => {
    async function seedJob(t: TestClient, userId: string, phase: "prepared" | "providersRevoked", n: number) {
        await t.run(
            async (ctx) =>
                await ctx.db.insert("accountDeletionJobs", {
                    errorCode: null,
                    expiresAt: Date.now() + 86_400_000,
                    googleReceiptChallengeHash: `challenge-${phase}-${n}`,
                    googleReceiptDigest: null,
                    phase,
                    provider: null,
                    secretHash: `secret-${phase}-${n}`,
                    userId,
                })
        );
    }

    it("cannot be walked past by burying the purging job under a page of prepared ones", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        for (let n = 0; n < DELETION_JOBS_PER_USER; n += 1) {
            await seedJob(t, owner.userId, "prepared", n);
        }
        await seedJob(t, owner.userId, "providersRevoked", 0);

        await expect(
            authenticatedAs(t, owner).mutation(api.sync.push, { deviceId: DEVICE_A, rows: [transactionRow("a", 1)] })
        ).rejects.toThrow("being deleted");
    });
});

describe("review flag", () => {
    it("keeps the flag through an edit from a build that predates it, and pulls it back", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100, { fields: { unreviewed: true } })]);
        const result = await pushAs(t, owner, DEVICE_B, [transactionRow("t1", 200, { fields: { note: "renamed" } })]);

        expect(result.accepted).toBe(1);
        const page = await pullAs(t, owner, 0);
        expect(page.rows[0].fields).toMatchObject({ note: "renamed", unreviewed: true });
    });

    it("clears the flag for every reader once a newer write marks the entry reviewed", async () => {
        const t = harness();
        const owner = await seedProUser(t);

        await pushAs(t, owner, DEVICE_A, [transactionRow("t1", 100, { fields: { unreviewed: true } })]);
        await pushAs(t, owner, DEVICE_B, [transactionRow("t1", 200, { fields: { unreviewed: false } })]);

        const page = await pullAs(t, owner, 0);
        expect(page.rows[0].fields).toMatchObject({ unreviewed: false });
    });

    it("still settles a pending custom policy tie when only one side knows the flag", async () => {
        const t = harness();
        const owner = await seedProUser(t);
        await pushAs(t, owner, DEVICE_A, [
            transactionRow("t1", 100, {
                fields: {
                    amountUsd: null,
                    currency: "VES",
                    exchangeRate: null,
                    exchangeRateType: "custom",
                    unreviewed: false,
                },
            }),
        ]);

        const result = await pushAs(t, owner, DEVICE_B, [
            transactionRow("t1", 100, {
                fields: { amountUsd: 2.5, currency: "VES", exchangeRate: 40, exchangeRateType: "official" },
            }),
        ]);

        expect(result.skipped).toBe(1);
        const [stored] = await t.run((ctx) => ctx.db.query("transactions").collect());
        expect(stored).toMatchObject({ exchangeRateType: "custom", unreviewed: false });
    });
});
