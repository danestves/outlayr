/// <reference types="vite/client" />

import mcpTest from "@convex-dev/mcp/test";
import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { mcp } from "./mcp";
import { authenticatedAs, revokePro, seedAuthUser, seedProUser } from "./test.helpers";
import type { SeededIdentity } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");

beforeEach(() => {
    vi.stubEnv("CONVEX_SITE_URL", "https://example.convex.site");
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
});

function setup() {
    const t = convexTest(schema, modules);
    mcpTest.register(t);
    revenuecatTest.register(t);
    return t;
}

type Client = ReturnType<typeof setup>;

async function connect(t: Client, userId: string, scopes?: string[]) {
    const { apiKey } = await t.action(internal.mcp.createApiKeyForUser, { scopes, userId });
    return async (method: string, params: Record<string, unknown> = {}) => {
        const response = await t.fetch("/mcp", {
            body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
            headers: {
                accept: "application/json, text/event-stream",
                authorization: `Bearer ${apiKey}`,
                "content-type": "application/json",
                "mcp-protocol-version": "2025-06-18",
            },
            method: "POST",
        });
        return {
            body: (await response.json()) as { result?: { content: { text: string }[]; isError?: boolean } },
            status: response.status,
        };
    };
}

async function seedCategory(t: Client, owner: SeededIdentity, localId: string, name: string, income = false) {
    await authenticatedAs(t, owner).mutation(api.sync.push, {
        deviceId: "phone",
        rows: [
            {
                deletedAt: null,
                fields: {
                    color: null,
                    dateCreated: null,
                    emoji: null,
                    icon: null,
                    income,
                    name,
                    parentId: null,
                    sortOrder: 0,
                },
                localId,
                table: "categories",
                updatedAt: 1,
            },
        ],
    });
}

async function seedTransfer(t: Client, owner: SeededIdentity) {
    await authenticatedAs(t, owner).mutation(api.sync.push, {
        deviceId: "phone",
        rows: [
            {
                deletedAt: null,
                fields: {
                    date: Date.parse("2026-10-05T12:00:00Z"),
                    dateCreated: 1,
                    day: Date.parse("2026-10-05T04:00:00Z"),
                    exchangeRate: 1,
                    exchangeRateType: null,
                    fromAccountId: "cash",
                    fromAmount: 100,
                    fromAmountUsd: 100,
                    fromCurrency: "USD",
                    installmentPlanId: null,
                    month: Date.parse("2026-10-01T04:00:00Z"),
                    note: "",
                    toAccountId: "bank",
                    toAmount: 100,
                    toAmountUsd: 100,
                    toCurrency: "USD",
                },
                localId: "move",
                table: "transfers",
                updatedAt: 1,
            },
            {
                deletedAt: null,
                fields: {
                    accountId: "cash",
                    amount: 100,
                    amountUsd: 100,
                    categoryId: null,
                    currency: "USD",
                    customColor: null,
                    date: Date.parse("2026-10-05T12:00:00Z"),
                    day: Date.parse("2026-10-05T04:00:00Z"),
                    details: null,
                    emoji: null,
                    exchangeRate: null,
                    exchangeRateType: null,
                    icon: null,
                    imageColor: null,
                    imageKey: null,
                    income: false,
                    month: Date.parse("2026-10-01T04:00:00Z"),
                    note: "Moved",
                    onceRecurring: false,
                    recurringCoefficient: 1,
                    recurringEndDate: null,
                    recurringType: 0,
                    transferId: "move",
                },
                localId: "leg",
                table: "transactions",
                updatedAt: 1,
            },
        ],
    });
}

const storedEntry = (t: Client, userId: string, localId: string) =>
    t.run((ctx) =>
        ctx.db
            .query("transactions")
            .withIndex("by_user_and_localId", (q) => q.eq("userId", userId).eq("localId", localId))
            .unique()
    );

async function seedSavings(t: Client, owner: SeededIdentity, settings: readonly (readonly [string, string])[]) {
    await authenticatedAs(t, owner).mutation(api.sync.push, {
        deviceId: "phone",
        rows: [
            {
                deletedAt: null,
                localId: "savings",
                table: "accounts",
                updatedAt: 1,
                fields: {
                    currency: "USD",
                    customColor: null,
                    dateCreated: 0,
                    emoji: null,
                    icon: null,
                    imageColor: null,
                    imageKey: null,
                    initialBalance: 500,
                    initialBalanceDate: 0,
                    initialBalanceUsd: 500,
                    kind: "asset",
                    name: "Savings",
                    sortOrder: 0,
                },
            },
        ],
    });
    await t.run(async (ctx) => {
        for (const [key, value] of settings) {
            await ctx.db.insert("appMeta", {
                deviceId: "phone",
                key,
                seq: 0,
                updatedAt: 0,
                userId: owner.userId,
                value,
            });
        }
    });
}

describe("the MCP server", () => {
    it("declares scopes and annotations for every tool", () => {
        expect(mcp.lint()).toStrictEqual([]);
    });

    it("shares the caller's person only while every device on the account shares analytics", async () => {
        const t = setup();
        const owner = await seedAuthUser(t, { email: "owner@example.com", name: "Owner" });
        const stranger = await seedAuthUser(t, { email: "stranger@example.com", name: "Stranger" });
        const sharedBy = (userId: string) => t.query(internal.analyticsChoices.sharedBy, { userId });
        const set = (identity: SeededIdentity, deviceId: string, share: boolean, profileId = "personal") =>
            authenticatedAs(t, identity).mutation(api.analyticsChoices.set, { deviceId, profileId, share });

        await expect(sharedBy(owner.userId)).resolves.toBeNull();
        await set(stranger, "phone", true);
        await expect(sharedBy(owner.userId)).resolves.toBeNull();

        await set(owner, "phone", true);
        await expect(sharedBy(owner.userId)).resolves.toStrictEqual({ email: "owner@example.com", name: "Owner" });

        await set(owner, "tablet", false);
        await set(owner, "tablet", true, "work");
        await expect(sharedBy(owner.userId)).resolves.toBeNull();

        await authenticatedAs(t, owner).mutation(api.analyticsChoices.clear, { deviceId: "tablet" });
        await expect(sharedBy(owner.userId)).resolves.not.toBeNull();
        await authenticatedAs(t, owner).mutation(api.analyticsChoices.clear, { deviceId: "phone" });
        await expect(sharedBy(owner.userId)).resolves.toBeNull();
    });

    it("asks for every advertised scope when a device sign-in names none", async () => {
        const t = setup();
        const response = await t.fetch("/mcp/oauth/device", {
            body: new URLSearchParams({ client_id: "mcp-agent" }).toString(),
            headers: { "content-type": "application/x-www-form-urlencoded" },
            method: "POST",
        });
        expect(response.ok).toBeTruthy();
        const result = (await response.json()) as { verification_uri_complete: string };
        const requestId = new URL(result.verification_uri_complete).searchParams.get("request");
        const request = await t.query(api.mcp.getAuthRequest, { requestId: requestId ?? "" });
        expect(request?.scopes.map(({ name }) => name).toSorted()).toStrictEqual([
            "ledger:edit",
            "ledger:goals:read",
            "ledger:manage",
            "ledger:read",
            "ledger:write",
        ]);
    });

    it("logs and reads one user's entries over /mcp without leaking them to another user", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [
                {
                    deletedAt: null,
                    fields: {
                        color: null,
                        dateCreated: null,
                        emoji: null,
                        icon: null,
                        income: false,
                        name: "Coffee",
                        parentId: null,
                        sortOrder: 0,
                    },
                    localId: "coffee",
                    table: "categories",
                    updatedAt: 1,
                },
            ],
        });
        const ownerCall = await connect(t, owner.userId);
        const strangerCall = await connect(t, stranger.userId);

        const logged = await ownerCall("tools/call", {
            arguments: { amount: 4.5, category: "Coffee", kind: "expense", note: "Blue Bottle" },
            name: "log_entry",
        });
        const mine = await ownerCall("tools/call", { arguments: {}, name: "recent_transactions" });
        const theirs = await strangerCall("tools/call", { arguments: {}, name: "recent_transactions" });

        expect(logged.body.result?.isError).toBeUndefined();
        expect(mine.body.result?.content[0]?.text).toContain("Blue Bottle");
        expect(theirs.body.result?.content[0]?.text).toBe("[]");
    });

    it("keeps reads free after Pro lapses but refuses changes other than removing merchant rules", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const call = await connect(t, owner.userId);
        const created = await call("tools/call", {
            arguments: { idempotencyKey: "coffee", kind: "expense", name: "Coffee" },
            name: "create_category",
        });
        const { id: categoryId } = JSON.parse(created.body.result?.content[0]?.text ?? "{}") as { id: string };
        const rule = await call("tools/call", {
            arguments: { categoryId, descriptor: "SQ *BLUE BOTTLE", displayName: "Blue Bottle" },
            name: "set_merchant_rule",
        });
        expect(rule.body.result?.isError).toBeUndefined();
        await revokePro(t, owner);

        const read = await call("tools/call", { arguments: {}, name: "recent_transactions" });
        const write = await call("tools/call", {
            arguments: { amount: 4.5, categoryId, kind: "expense", note: "Blue Bottle" },
            name: "log_entry",
        });
        const manage = await call("tools/call", {
            arguments: { idempotencyKey: "tea", kind: "expense", name: "Tea" },
            name: "create_category",
        });
        const listed = await call("tools/call", { arguments: {}, name: "list_merchant_rules" });
        const {
            rules: [{ id: ruleId } = { id: "" }],
        } = JSON.parse(listed.body.result?.content[0]?.text ?? "{}") as { rules: { id: string }[] };
        const removed = await call("tools/call", { arguments: { ruleId }, name: "remove_merchant_rule" });
        const whoami = await call("tools/call", { arguments: {}, name: "whoami" });

        expect(read.body.result?.isError).toBeUndefined();
        for (const refused of [write, manage]) {
            expect(refused.body.result?.isError).toBeTruthy();
            expect(refused.body.result?.content[0]?.text).toContain("needs Outlayr Pro, a paid plan");
        }
        expect(JSON.parse(removed.body.result?.content[0]?.text ?? "{}")).toStrictEqual({ removed: true });
        expect(JSON.parse(whoami.body.result?.content[0]?.text ?? "{}")).toStrictEqual({ email: owner.email });
    });

    it("keeps a read-only connection from writing", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const readOnly = await connect(t, owner.userId, ["ledger:read"]);

        const listed = await readOnly("tools/list");
        const write = await readOnly("tools/call", {
            arguments: { amount: 1, category: "Coffee", kind: "expense" },
            name: "log_entry",
        });

        expect(JSON.stringify(listed.body)).not.toContain("log_entry");
        expect(write.status).toBeGreaterThanOrEqual(400);
    });

    it("refuses a budget write without ledger read permission", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const manageOnly = await connect(t, owner.userId, ["ledger:manage"]);
        const budget = await manageOnly("tools/call", {
            arguments: {
                amount: 100,
                currency: "USD",
                idempotencyKey: "budget",
                period: "month",
                rollover: false,
                scope: "overall",
            },
            name: "create_budget",
        });
        expect(budget.body.result?.isError).toBeTruthy();
    });

    it("requires separate approval to manage a ledger and keeps changes in the owner's sync stream", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const legacy = await connect(t, owner.userId, ["ledger:read", "ledger:write"]);
        const manager = await connect(t, owner.userId, ["ledger:read", "ledger:manage"]);
        const argumentsForCategory = {
            color: "#AE703A",
            icon: "Bone01",
            idempotencyKey: "pet-category",
            kind: "expense",
            name: "Pet care",
        };

        const denied = await legacy("tools/call", { arguments: argumentsForCategory, name: "create_category" });
        expect(denied.status).toBeGreaterThanOrEqual(400);
        const deniedGoals = await legacy("tools/call", { arguments: {}, name: "list_goals" });
        expect(deniedGoals.status).toBeGreaterThanOrEqual(400);

        const first = await manager("tools/call", { arguments: argumentsForCategory, name: "create_category" });
        expect(first.body.result?.isError).toBeUndefined();
        const mismatch = await manager("tools/call", {
            arguments: { ...argumentsForCategory, name: "Travel" },
            name: "create_category",
        });
        expect(mismatch.body.result?.isError).toBeTruthy();
        const retry = await manager("tools/call", { arguments: argumentsForCategory, name: "create_category" });
        expect(retry.body).toStrictEqual(first.body);

        const { rows } = await authenticatedAs(t, owner).query(api.sync.pullSince, { cursor: 0 });
        const category = rows.find((row) => row.table === "categories");
        expect(rows.filter((row) => row.table === "categories")).toHaveLength(1);
        expect(category?.fields).toMatchObject({ color: "#AE703A", icon: "Bone01", name: "Pet care" });
        const artwork = await manager("tools/call", {
            arguments: {
                categoryId: category?.localId,
                expectedVersion: category?.seq,
                patch: { color: null, emoji: "🐶" },
            },
            name: "update_category",
        });
        expect(artwork.body.result?.isError).toBeUndefined();
        expect(artwork.body.result?.content[0]?.text).toContain("🐶");

        const create = await manager("tools/call", {
            arguments: {
                amount: 100,
                categoryId: category?.localId,
                currency: "USD",
                idempotencyKey: "pet-budget",
                period: "month",
                rollover: false,
                scope: "category",
            },
            name: "create_budget",
        });
        expect(create.body.result?.isError).toBeUndefined();
        const user = { connectionId: "test", scopes: ["ledger:read"], userId: owner.userId };
        const { categories } = await t.query(internal.mcpLedger.budgetStatus, { user });
        const [budget] = categories;
        expect(budget).toMatchObject({ categoryId: category?.localId, remaining: 100 });

        const change = { budgetId: budget?.id, expectedVersion: budget?.version, patch: { amount: 250 } };
        const updated = await manager("tools/call", { arguments: change, name: "update_budget" });
        expect(updated.body.result?.isError).toBeUndefined();
        const stale = await manager("tools/call", {
            arguments: { ...change, patch: { amount: 125 } },
            name: "update_budget",
        });
        expect(stale.body.result?.isError).toBeTruthy();
        await expect(t.query(internal.mcpLedger.budgetStatus, { user })).resolves.toMatchObject({
            categories: [{ configuredAmount: 250, remaining: 250 }],
        });
    });

    it("uses a personal merchant rule for future logging without sharing it across connections", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const stranger = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage"], userId: owner.userId };
        const coffee = await t.mutation(internal.mcpManagement.createCategory, {
            idempotencyKey: "coffee",
            kind: "expense",
            name: "Coffee",
            user,
        });
        const groceries = await t.mutation(internal.mcpManagement.createCategory, {
            idempotencyKey: "groceries",
            kind: "expense",
            name: "Groceries",
            user,
        });
        const ownerCall = await connect(t, owner.userId);
        const strangerCall = await connect(t, stranger.userId);
        const strangerUser = { ...user, userId: stranger.userId };
        const strangerCategory = await t.mutation(internal.mcpManagement.createCategory, {
            idempotencyKey: "coffee",
            kind: "expense",
            name: "Coffee",
            user: strangerUser,
        });
        const imageKey = `transaction-photos/${owner.userId}/coffee.jpg`;
        await t.run((ctx) => ctx.db.insert("photoSizes", { bytes: 1024, key: imageKey, userId: owner.userId }));
        await expect(
            t.mutation(internal.mcpManagement.setMerchantRule, {
                categoryId: strangerCategory.id,
                descriptor: "Coffee",
                displayName: "Coffee",
                imageKey,
                user: strangerUser,
            })
        ).rejects.toThrow("photo uploaded to your Outlayr account");
        const note = "SQ *BLUE BOTTLE";
        const base = { amount: 5, currency: "USD", kind: "expense", note };
        await ownerCall("tools/call", { arguments: { ...base, categoryId: groceries.id }, name: "log_entry" });
        const rule = await ownerCall("tools/call", {
            arguments: {
                categoryId: coffee.id,
                descriptor: note,
                displayName: "Blue Bottle Coffee",
                icon: "Coffee02",
                imageKey,
            },
            name: "set_merchant_rule",
        });
        expect(rule.body.result?.isError).toBeUndefined();

        const defaulted = await ownerCall("tools/call", { arguments: base, name: "log_entry" });
        const overridden = await ownerCall("tools/call", {
            arguments: { ...base, categoryId: groceries.id },
            name: "log_entry",
        });
        const search = await ownerCall("tools/call", { arguments: { query: "blue bottle" }, name: "search_merchants" });
        const outside = await strangerCall("tools/call", {
            arguments: { ...base, categoryId: strangerCategory.id },
            name: "log_entry",
        });

        const { rows } = await authenticatedAs(t, owner).query(api.sync.pullSince, { cursor: 0 });
        expect(rows).toStrictEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    table: "transactions",
                    fields: expect.objectContaining({ icon: "Coffee02", imageKey, note: "Blue Bottle Coffee" }),
                }),
            ])
        );
        const groceryNotes = rows
            .filter((row) => row.table === "transactions" && row.fields.categoryId === groceries.id)
            .map((row) => row.fields.note);
        expect(groceryNotes).toStrictEqual([note, note]);
        expect(defaulted.body.result?.content[0]?.text).toContain(coffee.id);
        expect(overridden.body.result?.content[0]?.text).toContain(groceries.id);
        expect(search.body.result?.content[0]?.text).toContain(note);
        expect(search.body.result?.content[0]?.text).toContain("Blue Bottle Coffee");
        expect(outside.body.result?.content[0]?.text).toContain(note);
        const firstPage = await t.query(internal.mcpManagement.searchMerchants, { limit: 1, query: "", user });
        expect(firstPage.nextCursor).toStrictEqual(expect.any(String));
        const secondPage = await t.query(internal.mcpManagement.searchMerchants, {
            cursor: firstPage.nextCursor ?? "",
            limit: 1,
            query: "",
            user,
        });
        expect(secondPage.merchants).toHaveLength(1);
        expect(secondPage.nextCursor).not.toBe(firstPage.nextCursor);
        const {
            rules: [personal],
        } = await t.query(internal.mcpManagement.listMerchantRules, { user });
        expect(personal?.displayName).toBe("Blue Bottle Coffee");
        await expect(
            t.mutation(internal.mcpManagement.removeMerchantRule, {
                ruleId: personal?.id ?? "",
                user: strangerUser,
            })
        ).resolves.toStrictEqual({ removed: false });
        await expect(
            t.mutation(internal.mcpManagement.removeMerchantRule, {
                ruleId: personal?.id ?? "",
                user,
            })
        ).resolves.toStrictEqual({ removed: true });
    });

    it("tracks a goal in its own currency when the main currency has no exchange rate", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage"], userId: owner.userId };
        await seedSavings(t, owner, [["currency", "EUR"]]);
        const goal = await t.mutation(internal.mcpManagement.createGoal, {
            accountId: "savings",
            idempotencyKey: "trip",
            kind: "savings",
            name: "Trip",
            targetAmount: 1000,
            targetDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
            user,
        });
        expect(goal).toMatchObject({ balance: 500, currency: "USD", exact: true, progress: 0.5, remaining: 500 });
    });

    it("keeps a goal deadline on the requested day when local midnight is skipped", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2027-08-01T12:00:00Z"));
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage"], userId: owner.userId };
        await seedSavings(t, owner, [["timeZone", "America/Santiago"]]);
        const base = { accountId: "savings", kind: "savings", name: "Trip", targetAmount: 1000, user } as const;
        const created = await t.mutation(internal.mcpManagement.createGoal, {
            ...base,
            idempotencyKey: "created",
            targetDate: "2027-09-05",
        });
        const moved = await t.mutation(internal.mcpManagement.createGoal, {
            ...base,
            idempotencyKey: "moved",
            targetDate: "2027-10-01",
        });
        const updated = await t.mutation(internal.mcpManagement.updateGoal, {
            expectedVersion: moved.version,
            goalId: moved.id,
            patch: { targetDate: "2027-09-05" },
            user,
        });
        expect([created.targetDate, updated.targetDate]).toStrictEqual(["2027-09-05", "2027-09-05"]);
        const stored = await t.run((ctx) =>
            ctx.db
                .query("savingsGoals")
                .withIndex("by_user_and_seq", (q) => q.eq("userId", owner.userId))
                .collect()
        );
        const days = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" });
        expect(stored.map((row) => days.format(row.targetDate ?? 0))).toStrictEqual(["2027-09-05", "2027-09-05"]);
    });

    it("keeps a budget start on the requested day when local midnight is skipped", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2027-09-06T12:00:00Z"));
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage", "ledger:read"], userId: owner.userId };
        await seedSavings(t, owner, [["timeZone", "America/Santiago"]]);
        const budget = await t.mutation(internal.mcpManagement.createBudget, {
            amount: 100,
            currency: "USD",
            idempotencyKey: "midnight",
            period: "month",
            rollover: false,
            scope: "overall",
            startDate: "2027-09-05",
            user,
        });
        expect(budget.from).toBe("2027-09-05");
    });

    it("keeps a legacy budget's limit when only its period changes", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage", "ledger:read"], userId: owner.userId };
        await t.run(async (ctx) => {
            await ctx.db.insert("appMeta", {
                deviceId: "phone",
                key: "currency",
                seq: 0,
                updatedAt: 0,
                userId: owner.userId,
                value: "USD",
            });
            await ctx.db.insert("mainBudget", {
                amount: 100,
                amountUsd: 120,
                currency: null,
                dateCreated: 0,
                deletedAt: null,
                deviceId: "phone",
                green: false,
                localId: "legacy",
                name: null,
                rollover: false,
                seq: 0,
                startDate: null,
                type: BUDGET_TYPE.month,
                updatedAt: 0,
                userId: owner.userId,
            });
        });
        await t.mutation(internal.mcpManagement.updateBudget, {
            budgetId: "legacy",
            expectedVersion: 0,
            patch: { period: "week" },
            user,
        });
        const [row] = await t.run((ctx) => ctx.db.query("mainBudget").collect());
        expect(row).toMatchObject({ amount: 100, amountUsd: 120, currency: null, type: BUDGET_TYPE.week });
    });

    it("lets a user remove their own merchant rule after Pro ends but not add one", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage"], userId: owner.userId };
        const coffee = await t.mutation(internal.mcpManagement.createCategory, {
            idempotencyKey: "coffee",
            kind: "expense",
            name: "Coffee",
            user,
        });
        const rule = { categoryId: coffee.id, descriptor: "SQ *BLUE BOTTLE", displayName: "Blue Bottle", user };
        const saved = await t.mutation(internal.mcpManagement.setMerchantRule, rule);
        await revokePro(t, owner);
        await expect(t.mutation(internal.mcpManagement.setMerchantRule, rule)).rejects.toThrow("requires Outlayr Pro");
        await expect(
            t.mutation(internal.mcpManagement.removeMerchantRule, { ruleId: saved.id, user })
        ).resolves.toStrictEqual({ removed: true });
    });

    it("preserves a goal's opening balance when its target changes", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage"], userId: owner.userId };
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [
                {
                    deletedAt: null,
                    localId: "savings",
                    table: "accounts",
                    updatedAt: 1,
                    fields: {
                        currency: "USD",
                        customColor: null,
                        dateCreated: 0,
                        emoji: null,
                        icon: null,
                        imageColor: null,
                        imageKey: null,
                        initialBalance: 500,
                        initialBalanceDate: 0,
                        initialBalanceUsd: 500,
                        kind: "asset",
                        name: "Savings",
                        sortOrder: 0,
                    },
                },
            ],
        });
        const day = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
        const args = {
            accountId: "savings",
            idempotencyKey: "emergency",
            kind: "savings",
            name: "Emergency fund",
            targetAmount: 1000,
            targetDate: day,
        } as const;
        const manager = await connect(t, owner.userId, ["ledger:manage", "ledger:read"]);
        const denied = await manager("tools/call", { arguments: args, name: "create_goal" });
        expect(denied.body.result?.isError).toBeTruthy();
        const initial = await t.mutation(internal.mcpManagement.createGoal, { ...args, user });
        const updated = await t.mutation(internal.mcpManagement.updateGoal, {
            expectedVersion: initial.version,
            goalId: initial.id,
            patch: { targetAmount: 1500 },
            user,
        });
        expect(updated).toMatchObject({
            id: initial.id,
            balance: 500,
            remaining: 1000,
            startAmount: 500,
            targetAmount: 1500,
        });
        await expect(t.query(internal.mcpManagement.listGoals, { accountId: "savings", user })).resolves.toMatchObject({
            goals: [updated],
        });
        await t.run(async (ctx) => {
            const account = await ctx.db
                .query("accounts")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", "savings"))
                .unique();
            if (account) {
                await ctx.db.patch(account._id, { kind: "person", initialBalance: 500, initialBalanceUsd: 500 });
            }
        });
        const payoff = await t.mutation(internal.mcpManagement.createGoal, {
            accountId: "savings",
            idempotencyKey: "payoff",
            kind: "payoff",
            name: "Repay",
            targetDate: day,
            user,
        });
        expect(payoff).toMatchObject({ balance: 500, startAmount: 500, targetAmount: 0, remaining: 500 });
        await expect(
            t.mutation(internal.mcpManagement.createGoal, {
                accountId: "savings",
                idempotencyKey: "payoff-again",
                kind: "payoff",
                name: "Repay",
                targetDate: day,
                user,
            })
        ).rejects.toThrow("already has a payoff plan");
    });

    it("anchors periods to the ledger's local calendar and refreezes on a period change", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-01T02:00:00Z"));
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage", "ledger:read"], userId: owner.userId };
        await t.run(async (ctx) => {
            for (const [key, value] of [
                ["timeZone", "America/Los_Angeles"],
                ["firstWeekday", "2"],
                ["firstDayOfMonth", "15"],
            ] as const) {
                await ctx.db.insert("appMeta", {
                    deviceId: "phone",
                    key,
                    seq: 0,
                    updatedAt: 0,
                    userId: owner.userId,
                    value,
                });
            }
            for (const [date, rate] of [
                ["2026-01-01", 0.5],
                ["2026-09-15", 0.8],
                ["2026-09-28", 1],
            ] as const) {
                await ctx.db.insert("exchangeRates", {
                    date,
                    fetchedAt: 0,
                    quote: "EUR",
                    rate,
                    rateType: "official",
                    source: "openexchangerates",
                });
            }
        });
        const args = {
            amount: 80,
            currency: "EUR",
            idempotencyKey: "overall",
            period: "month",
            rollover: false,
            scope: "overall",
            user,
        } as const;
        const month = await t.mutation(internal.mcpManagement.createBudget, args);
        expect(month).toMatchObject({ from: "2026-09-15", limit: 100 });
        const week = await t.mutation(internal.mcpManagement.updateBudget, {
            budgetId: month.id,
            expectedVersion: month.version,
            patch: { period: "week" },
            user,
        });
        expect(week).toMatchObject({ from: "2026-09-28", limit: 80 });
        const year = await t.mutation(internal.mcpManagement.updateBudget, {
            budgetId: week.id,
            expectedVersion: week.version,
            patch: { period: "year" },
            user,
        });
        expect(year).toMatchObject({ from: "2026-01-01", limit: 160 });
        await expect(t.mutation(internal.mcpManagement.createBudget, args)).resolves.toMatchObject({
            id: year.id,
            period: "year",
        });
        await expect(t.mutation(internal.mcpManagement.createBudget, { ...args, amount: 81 })).rejects.toThrow(
            "different request"
        );
        await expect(
            t.mutation(internal.mcpManagement.updateBudget, {
                budgetId: year.id,
                expectedVersion: year.version,
                patch: { startDate: "2999-01-01" },
                user,
            })
        ).rejects.toThrow("no later than today");
    });

    it("schedules a budget alert check when an assistant creates a budget", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await t.run((ctx) =>
            ctx.db.insert("budgetAlertTargets", {
                deviceId: "phone",
                environment: "development",
                hideAmounts: false,
                language: "en",
                token: "a".repeat(64),
                userId: owner.userId,
            })
        );
        const user = { connectionId: "test", scopes: ["ledger:manage", "ledger:read"], userId: owner.userId };
        await t.mutation(internal.mcpManagement.createBudget, {
            amount: 100,
            currency: "USD",
            idempotencyKey: "overall",
            period: "month",
            rollover: false,
            scope: "overall",
            user,
        });

        const checks = await t.run(async (ctx) =>
            (await ctx.db.system.query("_scheduled_functions").collect()).filter((row) =>
                row.name.includes("budgetAlerts")
            )
        );
        expect(checks.map((row) => row.args)).toStrictEqual([[{ ledgerKey: owner.userId }]]);
    });

    it("prevents making a parent or a different-kind category into a subcategory", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage"], userId: owner.userId };
        const create = (name: string, kind: "expense" | "income", parentId?: string) =>
            t.mutation(internal.mcpManagement.createCategory, { name, kind, parentId, idempotencyKey: name, user });
        const home = await create("Home", "expense");
        const pets = await create("Pets", "expense", home.id);
        const travel = await create("Travel", "expense");
        const income = await create("Pay", "income");
        await expect(
            t.mutation(internal.mcpManagement.updateCategory, {
                categoryId: home.id,
                expectedVersion: home.version,
                patch: { parentId: travel.id },
                user,
            })
        ).rejects.toThrow("subcategories");
        await expect(
            t.mutation(internal.mcpManagement.updateCategory, {
                categoryId: pets.id,
                expectedVersion: pets.version,
                patch: { parentId: income.id },
                user,
            })
        ).rejects.toThrow("same kind");
    });

    it("recolors a category whose synced sibling shares its name, but refuses an icon the apps cannot draw", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const user = { connectionId: "test", scopes: ["ledger:manage"], userId: owner.userId };
        const food = await t.mutation(internal.mcpManagement.createCategory, {
            idempotencyKey: "food",
            kind: "expense",
            name: "Food",
            user,
        });
        await t.run(async (ctx) => {
            const row = await ctx.db
                .query("categories")
                .withIndex("by_user_and_seq", (q) => q.eq("userId", owner.userId))
                .first();
            if (row) {
                const { _creationTime, _id, ...fields } = row;
                await ctx.db.insert("categories", { ...fields, localId: "food-offline" });
            }
        });
        const update = (patch: { color?: string; icon?: string }) =>
            t.mutation(internal.mcpManagement.updateCategory, {
                categoryId: food.id,
                expectedVersion: food.version,
                patch,
                user,
            });
        await expect(update({ icon: "ShoppingCartPro" })).rejects.toThrow("Outlayr icon names");
        await expect(update({ color: "#AE703A" })).resolves.toMatchObject({ color: "#AE703A", name: "Food" });
    });

    it("creates an account whose opening balance shows in account_balances and retries idempotently", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:edit"]);
        const create = {
            arguments: {
                currency: "USD",
                idempotencyKey: "cash",
                initialBalance: 250.5,
                kind: "asset",
                name: "Cash",
            },
            name: "create_account",
        };

        const created = await call("tools/call", create);
        expect(created.body.result?.isError).toBeUndefined();
        const account = JSON.parse(created.body.result?.content[0]?.text ?? "{}") as {
            currency: string;
            id: string;
            initialBalance: number;
            kind: string;
            version: number;
        };
        expect(account).toMatchObject({
            currency: "USD",
            initialBalance: 250.5,
            kind: "asset",
        });

        const retry = await call("tools/call", create);
        expect(retry.body).toStrictEqual(created.body);
        const mismatch = await call("tools/call", {
            arguments: { ...create.arguments, name: "Wallet" },
            name: "create_account",
        });
        expect(mismatch.body.result?.isError).toBeTruthy();

        const balances = await call("tools/call", { arguments: {}, name: "account_balances" });
        const { accounts } = JSON.parse(balances.body.result?.content[0]?.text ?? "{}") as {
            accounts: { balance: number; currency: string; id: string; version: number }[];
        };
        expect(accounts.find((row) => row.id === account.id)).toMatchObject({
            balance: 250.5,
            currency: "USD",
            version: account.version,
        });
    });

    it("refuses a stale account update and hides an archived account from account_balances", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:edit"]);
        const created = await call("tools/call", {
            arguments: { currency: "USD", initialBalance: 100, kind: "asset", name: "Checking" },
            name: "create_account",
        });
        const account = JSON.parse(created.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };

        const renamed = await call("tools/call", {
            arguments: { accountId: account.id, expectedVersion: account.version, name: "Main checking" },
            name: "update_account",
        });
        expect(renamed.body.result?.isError).toBeUndefined();
        const renamedAccount = JSON.parse(renamed.body.result?.content[0]?.text ?? "{}") as {
            archived: boolean;
            name: string;
            version: number;
        };
        expect(renamedAccount).toMatchObject({ archived: false, name: "Main checking" });

        const stale = await call("tools/call", {
            arguments: { accountId: account.id, expectedVersion: account.version, name: "Old checking" },
            name: "update_account",
        });
        expect(stale.body.result?.isError).toBeTruthy();
        expect(stale.body.result?.content[0]?.text).toContain("Account changed");

        const archived = await call("tools/call", {
            arguments: { accountId: account.id, archived: true, expectedVersion: renamedAccount.version },
            name: "update_account",
        });
        expect(archived.body.result?.isError).toBeUndefined();
        const archivedAccount = JSON.parse(archived.body.result?.content[0]?.text ?? "{}") as {
            archived: boolean;
            version: number;
        };
        expect(archivedAccount.archived).toBeTruthy();

        const hidden = await call("tools/call", { arguments: {}, name: "account_balances" });
        const hiddenView = JSON.parse(hidden.body.result?.content[0]?.text ?? "{}") as {
            accounts: { id: string }[];
        };
        expect(hiddenView.accounts.some((row) => row.id === account.id)).toBeFalsy();

        const restored = await call("tools/call", {
            arguments: { accountId: account.id, archived: false, expectedVersion: archivedAccount.version },
            name: "update_account",
        });
        expect(restored.body.result?.isError).toBeUndefined();
        const restoredAccount = JSON.parse(restored.body.result?.content[0]?.text ?? "{}") as { archived: boolean };
        expect(restoredAccount.archived).toBeFalsy();
        const shown = await call("tools/call", { arguments: {}, name: "account_balances" });
        const shownView = JSON.parse(shown.body.result?.content[0]?.text ?? "{}") as { accounts: { id: string }[] };
        expect(shownView.accounts.some((row) => row.id === account.id)).toBeTruthy();
    });

    it("moves both balances by the right amounts in a cross-currency transfer", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:edit"]);
        const create = async (name: string, currency: string, initialBalance: number) => {
            const created = await call("tools/call", {
                arguments: { currency, idempotencyKey: name, initialBalance, kind: "asset", name },
                name: "create_account",
            });
            return JSON.parse(created.body.result?.content[0]?.text ?? "{}") as { id: string };
        };
        const dollars = await create("Dollars", "USD", 100);
        const euros = await create("Euros", "EUR", 0);

        const moved = await call("tools/call", {
            arguments: {
                amount: 100,
                fromAccountId: dollars.id,
                idempotencyKey: "move",
                toAccountId: euros.id,
                toAmount: 90,
            },
            name: "log_transfer",
        });
        expect(moved.body.result?.isError).toBeUndefined();
        expect(JSON.parse(moved.body.result?.content[0]?.text ?? "{}")).toMatchObject({
            amount: 100,
            currency: "USD",
            from: "Dollars",
            to: "Euros",
            toAmount: 90,
            toCurrency: "EUR",
        });

        const balances = await call("tools/call", { arguments: {}, name: "account_balances" });
        const { accounts } = JSON.parse(balances.body.result?.content[0]?.text ?? "{}") as {
            accounts: { balance: number; currency: string; id: string }[];
        };
        expect(accounts.find((row) => row.id === dollars.id)).toMatchObject({ balance: 0, currency: "USD" });
        expect(accounts.find((row) => row.id === euros.id)).toMatchObject({ balance: 90, currency: "EUR" });
    });

    it("refuses a cross-currency transfer without toAmount", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:edit"]);
        const create = async (name: string, currency: string) => {
            const created = await call("tools/call", {
                arguments: { currency, idempotencyKey: name, kind: "asset", name },
                name: "create_account",
            });
            return JSON.parse(created.body.result?.content[0]?.text ?? "{}") as { id: string };
        };
        const dollars = await create("Dollars", "USD");
        const euros = await create("Euros", "EUR");

        const refused = await call("tools/call", {
            arguments: { amount: 10, fromAccountId: dollars.id, toAccountId: euros.id },
            name: "log_transfer",
        });
        expect(refused.body.result?.isError).toBeTruthy();
        expect(refused.body.result?.content[0]?.text).toContain("toAmount is required");
    });

    it("keeps a token without ledger:edit from entry, account and transfer tools", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        const readOnly = await connect(t, owner.userId, ["ledger:read"]);

        const listed = await readOnly("tools/list");
        const names = (listed.body.result as { tools?: { name: string }[] } | undefined)?.tools?.map(
            (tool) => tool.name
        );
        for (const name of ["create_account", "delete_entry", "log_transfer", "update_account", "update_entry"]) {
            expect(names).not.toContain(name);
        }
        const refused = await Promise.all([
            readOnly("tools/call", {
                arguments: { currency: "USD", kind: "asset", name: "Cash" },
                name: "create_account",
            }),
            readOnly("tools/call", {
                arguments: { accountId: "missing", expectedVersion: 0, name: "Cash" },
                name: "update_account",
            }),
            readOnly("tools/call", {
                arguments: { amount: 1, fromAccountId: "a", toAccountId: "b" },
                name: "log_transfer",
            }),
            readOnly("tools/call", {
                arguments: { entryId: "missing", expectedVersion: 0, note: "Nope" },
                name: "update_entry",
            }),
            readOnly("tools/call", {
                arguments: { entryId: "missing", expectedVersion: 0 },
                name: "delete_entry",
            }),
        ]);
        for (const response of refused) {
            expect(response.status).toBeGreaterThanOrEqual(400);
        }
    });

    it("updates only the fields passed and bumps the entry's version", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedCategory(t, owner, "coffee", "Coffee");
        await seedCategory(t, owner, "groceries", "Groceries");
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:write", "ledger:edit"]);

        const logged = await call("tools/call", {
            arguments: { amount: 5, category: "Coffee", date: "2026-10-01", kind: "expense", note: "Blue Bottle" },
            name: "log_entry",
        });
        const entry = JSON.parse(logged.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };
        const before = await storedEntry(t, owner.userId, entry.id);

        const updated = await call("tools/call", {
            arguments: {
                categoryId: "groceries",
                entryId: entry.id,
                expectedVersion: entry.version,
                note: "Blue Bottle Roasters",
            },
            name: "update_entry",
        });
        expect(updated.body.result?.isError).toBeUndefined();
        expect(JSON.parse(updated.body.result?.content[0]?.text ?? "{}")).toMatchObject({
            amount: 5,
            category: "Groceries",
            categoryId: "groceries",
            currency: "USD",
            date: "2026-10-01",
            id: entry.id,
            kind: "expense",
            note: "Blue Bottle Roasters",
            version: entry.version + 1,
        });

        const after = await storedEntry(t, owner.userId, entry.id);
        expect(after).toMatchObject({
            categoryId: "groceries",
            deviceId: "mcp",
            note: "Blue Bottle Roasters",
            seq: entry.version + 1,
        });
        expect({
            amount: after?.amount,
            amountUsd: after?.amountUsd,
            currency: after?.currency,
            date: after?.date,
            day: after?.day,
            exchangeRate: after?.exchangeRate,
            exchangeRateType: after?.exchangeRateType,
            income: after?.income,
            month: after?.month,
        }).toStrictEqual({
            amount: before?.amount,
            amountUsd: before?.amountUsd,
            currency: before?.currency,
            date: before?.date,
            day: before?.day,
            exchangeRate: before?.exchangeRate,
            exchangeRateType: before?.exchangeRateType,
            income: before?.income,
            month: before?.month,
        });
    });

    it("re-freezes the USD value when an entry's amount changes", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-15T12:00:00Z"));
        const t = setup();
        const owner = await seedProUser(t);
        await seedCategory(t, owner, "coffee", "Coffee");
        await t.run((ctx) =>
            ctx.db.insert("exchangeRates", {
                date: "2026-09-30",
                fetchedAt: 0,
                quote: "EUR",
                rate: 0.9,
                rateType: "official",
                source: "openexchangerates",
            })
        );
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:write", "ledger:edit"]);
        const logged = await call("tools/call", {
            arguments: { amount: 100, category: "Coffee", currency: "EUR", date: "2026-10-02", kind: "expense" },
            name: "log_entry",
        });
        const entry = JSON.parse(logged.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };
        await expect(storedEntry(t, owner.userId, entry.id)).resolves.toMatchObject({
            amountUsd: 111.111111,
            exchangeRate: 0.9,
            exchangeRateType: "official",
        });

        const updated = await call("tools/call", {
            arguments: { amount: 200, entryId: entry.id, expectedVersion: entry.version },
            name: "update_entry",
        });
        expect(updated.body.result?.isError).toBeUndefined();
        await expect(storedEntry(t, owner.userId, entry.id)).resolves.toMatchObject({
            amount: 200,
            amountUsd: 222.222222,
            exchangeRate: 0.9,
            exchangeRateType: "official",
            seq: entry.version + 1,
        });
    });

    it("refuses a stale version for an update and a delete", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedCategory(t, owner, "coffee", "Coffee");
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:write", "ledger:edit"]);
        const logged = await call("tools/call", {
            arguments: { amount: 5, category: "Coffee", kind: "expense", note: "Blue Bottle" },
            name: "log_entry",
        });
        const entry = JSON.parse(logged.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };

        const first = await call("tools/call", {
            arguments: { entryId: entry.id, expectedVersion: entry.version, note: "First" },
            name: "update_entry",
        });
        expect(first.body.result?.isError).toBeUndefined();

        const stale = await call("tools/call", {
            arguments: { entryId: entry.id, expectedVersion: entry.version, note: "Second" },
            name: "update_entry",
        });
        expect(stale.body.result?.isError).toBeTruthy();
        expect(stale.body.result?.content[0]?.text).toContain("Entry changed. Read its current version and try again.");

        const staleDelete = await call("tools/call", {
            arguments: { entryId: entry.id, expectedVersion: entry.version },
            name: "delete_entry",
        });
        expect(staleDelete.body.result?.isError).toBeTruthy();
        expect(staleDelete.body.result?.content[0]?.text).toContain(
            "Entry changed. Read its current version and try again."
        );
        await expect(storedEntry(t, owner.userId, entry.id)).resolves.toMatchObject({ deletedAt: null, note: "First" });
    });

    it("refuses to edit a transfer's entry through update_entry", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedTransfer(t, owner);
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:edit"]);
        const leg = await storedEntry(t, owner.userId, "leg");

        const refused = await call("tools/call", {
            arguments: { entryId: "leg", expectedVersion: leg?.seq ?? -1, note: "Changed" },
            name: "update_entry",
        });
        expect(refused.body.result?.isError).toBeTruthy();
        expect(refused.body.result?.content[0]?.text).toContain("Edit it in the Outlayr app");
        await expect(storedEntry(t, owner.userId, "leg")).resolves.toMatchObject({ note: "Moved", seq: leg?.seq });
    });

    it("refuses to change or delete a repeating entry, which would rewrite every charge", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedCategory(t, owner, "fun", "Fun");
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:write", "ledger:edit"]);
        const logged = await call("tools/call", {
            arguments: { amount: 15, category: "Fun", kind: "expense", note: "Streaming" },
            name: "log_entry",
        });
        const entry = JSON.parse(logged.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };
        await t.run(async (ctx) => {
            const row = await ctx.db
                .query("transactions")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", entry.id))
                .unique();
            if (row) {
                await ctx.db.patch(row._id, { recurringType: 3 });
            }
        });

        for (const [name, extra] of [
            ["update_entry", { amount: 20 }],
            ["delete_entry", {}],
        ] as const) {
            const refused = await call("tools/call", {
                arguments: { entryId: entry.id, expectedVersion: entry.version, ...extra },
                name,
            });
            expect(refused.body.result?.isError).toBeTruthy();
            expect(refused.body.result?.content[0]?.text).toContain("This entry repeats");
        }
        await expect(storedEntry(t, owner.userId, entry.id)).resolves.toMatchObject({ amount: 15, deletedAt: null });
    });

    it("refuses to edit a purchase whose card fee the app would rewrite with it", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedCategory(t, owner, "fun", "Fun");
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:write", "ledger:edit"]);
        const logged = await call("tools/call", {
            arguments: { amount: 100, category: "Fun", kind: "expense", note: "Concert" },
            name: "log_entry",
        });
        const entry = JSON.parse(logged.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };
        await t.run(async (ctx) => {
            const row = await ctx.db
                .query("transactions")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", entry.id))
                .unique();
            if (row) {
                const { _creationTime, _id, ...purchase } = row;
                await ctx.db.insert("transactions", { ...purchase, amount: 3, feeForId: entry.id, localId: "fee" });
            }
        });

        const refused = await call("tools/call", {
            arguments: { amount: 200, entryId: entry.id, expectedVersion: entry.version },
            name: "update_entry",
        });
        expect(refused.body.result?.isError).toBeTruthy();
        expect(refused.body.result?.content[0]?.text).toContain("card fee");
        await expect(storedEntry(t, owner.userId, entry.id)).resolves.toMatchObject({ amount: 100 });
    });

    it("keeps a custom rate when the amount changes", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedCategory(t, owner, "fun", "Fun");
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:write", "ledger:edit"]);
        const logged = await call("tools/call", {
            arguments: { amount: 100, category: "Fun", kind: "expense", note: "Arepas" },
            name: "log_entry",
        });
        const entry = JSON.parse(logged.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };
        await t.run(async (ctx) => {
            const row = await ctx.db
                .query("transactions")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", entry.id))
                .unique();
            if (row) {
                await ctx.db.patch(row._id, {
                    amountUsd: 2.5,
                    currency: "VES",
                    exchangeRate: 40,
                    exchangeRateType: "custom",
                });
            }
        });

        const updated = await call("tools/call", {
            arguments: { amount: 200, entryId: entry.id, expectedVersion: entry.version },
            name: "update_entry",
        });
        expect(updated.body.result?.isError).toBeUndefined();
        await expect(storedEntry(t, owner.userId, entry.id)).resolves.toMatchObject({
            amount: 200,
            amountUsd: 5,
            exchangeRate: 40,
            exchangeRateType: "custom",
        });
    });

    it("deletes an entry's linked transfer and its leg", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedTransfer(t, owner);
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:edit"]);
        const leg = await storedEntry(t, owner.userId, "leg");

        const deleted = await call("tools/call", {
            arguments: { entryId: "leg", expectedVersion: leg?.seq ?? -1 },
            name: "delete_entry",
        });
        expect(deleted.body.result?.isError).toBeUndefined();
        expect(JSON.parse(deleted.body.result?.content[0]?.text ?? "{}")).toStrictEqual({
            deleted: true,
            removed: {
                installmentAllocations: 0,
                installmentPlans: 0,
                installments: 0,
                outsidePayments: 0,
                transactions: 1,
                transfers: 1,
            },
        });
        const legAfter = await storedEntry(t, owner.userId, "leg");
        expect(legAfter).toMatchObject({ deletedAt: expect.any(Number), deviceId: "mcp" });
        expect(legAfter?.seq).toBeGreaterThan(leg?.seq ?? 0);
        const transfer = await t.run((ctx) =>
            ctx.db
                .query("transfers")
                .withIndex("by_user_and_localId", (q) => q.eq("userId", owner.userId).eq("localId", "move"))
                .unique()
        );
        expect(transfer).toMatchObject({ deletedAt: expect.any(Number), deviceId: "mcp" });
        expect(transfer?.seq).toBeGreaterThan(leg?.seq ?? 0);
        const recent = await call("tools/call", { arguments: {}, name: "recent_transactions" });
        expect(recent.body.result?.content[0]?.text).not.toContain("Moved");
    });

    it("deletes an entry so it leaves recent transactions and spending", async () => {
        const t = setup();
        const owner = await seedProUser(t);
        await seedCategory(t, owner, "coffee", "Coffee");
        const call = await connect(t, owner.userId, ["ledger:read", "ledger:write", "ledger:edit"]);
        const logged = await call("tools/call", {
            arguments: { amount: 42, category: "Coffee", kind: "expense", note: "Bag of beans" },
            name: "log_entry",
        });
        const entry = JSON.parse(logged.body.result?.content[0]?.text ?? "{}") as { id: string; version: number };
        const before = await call("tools/call", { arguments: {}, name: "spending_summary" });
        expect(JSON.parse(before.body.result?.content[0]?.text ?? "{}")).toMatchObject({ spent: 42 });

        const deleted = await call("tools/call", {
            arguments: { entryId: entry.id, expectedVersion: entry.version },
            name: "delete_entry",
        });
        expect(deleted.body.result?.isError).toBeUndefined();
        expect(JSON.parse(deleted.body.result?.content[0]?.text ?? "{}")).toStrictEqual({
            deleted: true,
            removed: {
                installmentAllocations: 0,
                installmentPlans: 0,
                installments: 0,
                outsidePayments: 0,
                transactions: 1,
                transfers: 0,
            },
        });

        const recent = await call("tools/call", { arguments: {}, name: "recent_transactions" });
        expect(recent.body.result?.content[0]?.text).toBe("[]");
        const after = await call("tools/call", { arguments: {}, name: "spending_summary" });
        expect(JSON.parse(after.body.result?.content[0]?.text ?? "{}")).toMatchObject({ spent: 0 });
        const deletedEntry = await storedEntry(t, owner.userId, entry.id);
        expect(deletedEntry).toMatchObject({ deletedAt: expect.any(Number), deviceId: "mcp" });
        expect(deletedEntry?.seq).toBeGreaterThan(entry.version);
    });
});
