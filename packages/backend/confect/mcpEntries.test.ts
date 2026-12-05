/// <reference types="vite/client" />

import { canonicalUsd } from "@outlayr/money/canonical-usd";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import revenuecatTest from "convex-revenuecat/test";
import { convexTest } from "convex-test";
import type { TestConvex } from "convex-test";
import type { FunctionArgs } from "convex/server";
import * as Effect from "effect/Effect";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { transactionFields } from "./lib/syncTables";
import { authenticatedAs, seedAuthUser, seedProUser } from "./test.helpers";
import type { SeededIdentity } from "./test.helpers";

const modules = import.meta.glob("../convex/**/*.ts");

afterEach(() => {
    vi.useRealTimers();
});

type TestClient = TestConvex<typeof schema>;
type PushRows = FunctionArgs<typeof api.sync.push>["rows"];
type LogArgs = Omit<FunctionArgs<typeof internal.mcpEntries.logEntry>, "user">;

const HOUR = 3_600_000;
const at = (iso: string) => Date.parse(iso);

const category = (localId: string, name: string, income = false): PushRows[number] => ({
    deletedAt: null,
    fields: { color: null, dateCreated: null, emoji: null, icon: null, income, name, parentId: null, sortOrder: 0 },
    localId,
    table: "categories",
    updatedAt: 1,
});

const caracasEntry: PushRows[number] = {
    deletedAt: null,
    fields: {
        accountId: null,
        amount: 4.5,
        amountUsd: 4.5,
        categoryId: "coffee",
        currency: "USD",
        customColor: null,
        date: at("2026-10-08T15:00:00Z"),
        day: at("2026-10-08T04:00:00Z"),
        details: null,
        emoji: null,
        exchangeRate: 1,
        exchangeRateType: null,
        icon: null,
        imageColor: null,
        imageKey: null,
        income: false,
        month: at("2026-10-01T04:00:00Z"),
        note: "Blue Bottle",
        onceRecurring: false,
        recurringCoefficient: 1,
        recurringEndDate: null,
        recurringType: 0,
    },
    localId: "earlier",
    table: "transactions",
    updatedAt: 1,
};

async function ledger(t: TestClient): Promise<SeededIdentity> {
    revenuecatTest.register(t);
    const owner = await seedProUser(t);
    await authenticatedAs(t, owner).mutation(api.sync.push, {
        deviceId: "phone",
        rows: [
            category("groceries", "Groceries"),
            category("coffee", "Coffee"),
            category("salary", "Salary", true),
            { deletedAt: null, fields: { value: "EUR" }, localId: "currency", table: "appMeta", updatedAt: 1 },
            caracasEntry,
        ],
    });
    await t.run(async (ctx) => {
        await ctx.db.insert("exchangeRates", {
            date: "2026-09-30",
            fetchedAt: 0,
            quote: "EUR",
            rate: 0.9,
            rateType: "official",
            source: "openexchangerates",
        });
    });
    return owner;
}

const log = (t: TestClient, who: SeededIdentity, args: LogArgs) =>
    t.mutation(internal.mcpEntries.logEntry, {
        user: { connectionId: "test", scopes: ["ledger:write"], userId: who.userId },
        ...args,
    });

describe("log_entry", () => {
    it("lands as the next seq, with every synced field, for the owner's devices only", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);
        const stranger = await seedProUser(t);
        const before = await authenticatedAs(t, owner).query(api.sync.currentSeq, {});

        const entry = await log(t, owner, {
            amount: -12.345,
            category: "  groceries ",
            currency: "usd",
            date: "2026-10-01",
            kind: "expense",
        });

        expect(entry).toStrictEqual({
            account: null,
            amount: 12.34,
            category: "Groceries",
            categoryId: "groceries",
            currency: "USD",
            date: "2026-10-01",
            id: expect.any(String),
            kind: "expense",
            note: "Groceries",
            repeat: null,
            tags: [],
            version: before,
        });
        const page = await authenticatedAs(t, owner).query(api.sync.pullSince, { cursor: before - 1 });
        expect(page.rows).toHaveLength(1);
        const [row] = page.rows;
        expect(row).toMatchObject({ deletedAt: null, deviceId: "mcp", seq: before, table: "transactions" });
        expect(row?.localId).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
        expect(Object.keys(row?.fields ?? {}).toSorted()).toStrictEqual(Object.keys(transactionFields).toSorted());
        expect(row?.fields).toMatchObject({
            accountId: null,
            amount: 12.34,
            amountUsd: 12.34,
            categoryId: "groceries",
            currency: "USD",
            date: at("2026-10-01T16:00:00Z"),
            day: at("2026-10-01T04:00:00Z"),
            exchangeRate: 1,
            exchangeRateType: null,
            income: false,
            month: at("2026-10-01T04:00:00Z"),
            note: "Groceries",
            onceRecurring: false,
            recurringCoefficient: 1,
            recurringType: 0,
        });
        await expect(authenticatedAs(t, owner).query(api.sync.currentSeq, {})).resolves.toBe(before + 1);
        await expect(authenticatedAs(t, stranger).query(api.sync.pullSince, { cursor: 0 })).resolves.toMatchObject({
            rows: [],
        });
    });

    it("lands an entry on its own midnights across a DST change in the stored zone", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);
        await authenticatedAs(t, owner).mutation(api.sync.push, {
            deviceId: "phone",
            rows: [
                {
                    deletedAt: null,
                    fields: { value: "America/New_York" },
                    localId: "timeZone",
                    table: "appMeta",
                    updatedAt: 1,
                },
            ],
        });
        const before = await authenticatedAs(t, owner).query(api.sync.currentSeq, {});

        const entry = await log(t, owner, {
            amount: 3,
            category: "Coffee",
            currency: "USD",
            date: "2025-11-05",
            kind: "expense",
        });

        expect(entry.date).toBe("2025-11-05");
        const page = await authenticatedAs(t, owner).query(api.sync.pullSince, { cursor: before - 1 });
        expect(page.rows[0]?.fields).toMatchObject({
            date: at("2025-11-05T17:00:00Z"),
            day: at("2025-11-05T05:00:00Z"),
            month: at("2025-11-01T04:00:00Z"),
        });
    });

    it("refuses a caller without Pro and writes nothing", async () => {
        const t = convexTest(schema, modules);
        revenuecatTest.register(t);
        const free = await seedAuthUser(t);

        await expect(log(t, free, { amount: 5, kind: "expense" })).rejects.toThrow(/Outlayr Pro/);
        await expect(t.run((ctx) => ctx.db.query("transactions").collect())).resolves.toHaveLength(0);
    });

    it("refuses an amount past the ledger's 13-digit ceiling", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);

        await expect(log(t, owner, { amount: 1e300, category: "Coffee", kind: "expense" })).rejects.toThrow(
            "amount must be at most 9,999,999,999,999."
        );
    });

    it("matches categories on the entry's own side and lists them on a miss", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);

        await expect(log(t, owner, { amount: 5, category: "Salary", kind: "expense" })).rejects.toThrow(
            'No expense category is named "Salary". Use one of: Groceries, Coffee.'
        );
        await expect(log(t, owner, { amount: 5, kind: "expense", note: "Corner shop" })).rejects.toThrow(
            "Pass a category for this expense. Use one of: Groceries, Coffee."
        );
        await expect(log(t, owner, { amount: 5, kind: "expense", note: "blue bottle" })).resolves.toMatchObject({
            category: "Coffee",
            note: "blue bottle",
        });
        await expect(log(t, owner, { amount: 900, category: "SALARY", kind: "income" })).resolves.toMatchObject({
            category: "Salary",
            kind: "income",
        });
    });

    it("freezes a foreign entry exactly as the device's canonicalUsd would", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);

        await log(t, owner, { amount: 100, category: "Groceries", date: "2026-10-02", kind: "expense" });
        await log(t, owner, { amount: 100, category: "Groceries", currency: "GBP", kind: "expense" });

        const rows = await t.run((ctx) =>
            ctx.db
                .query("transactions")
                .filter((q) => q.eq(q.field("deviceId"), "mcp"))
                .collect()
        );
        const expected = await Effect.runPromise(
            canonicalUsd((quote) => Effect.succeed(quote === "EUR" ? { date: "2026-09-30", rate: 0.9 } : null), {
                amount: 100,
                currency: "EUR",
                date: new Date(at("2026-10-02T16:00:00Z")),
                displayCurrency: "EUR",
            })
        );
        expect(
            rows.map(({ amountUsd, currency, exchangeRate, exchangeRateType }) => ({
                amountUsd,
                currency,
                exchangeRate,
                exchangeRateType,
            }))
        ).toStrictEqual([
            { ...expected, currency: "EUR" },
            { amountUsd: null, currency: "GBP", exchangeRate: null, exchangeRateType: "official" },
        ]);
        expect(expected.amountUsd).toBe(111.111111);
    });

    it("logs a retried call once, and refuses a reused key for a different entry", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);
        const args = { amount: 7, category: "Coffee", idempotencyKey: "call-1", kind: "expense" } as const;

        const first = await log(t, owner, args);
        await expect(log(t, owner, args)).resolves.toStrictEqual(first);
        await expect(log(t, owner, { ...args, amount: 8 })).rejects.toThrow(/already used/);

        const logged = await t.run((ctx) =>
            ctx.db
                .query("transactions")
                .filter((q) => q.eq(q.field("deviceId"), "mcp"))
                .collect()
        );
        expect(logged).toHaveLength(1);
        expect(logged[0]?.date).toBeGreaterThan(Date.now() - HOUR);
    });

    it("reports the original entry was deleted when its request is retried", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);
        const args = { amount: 7, category: "Coffee", idempotencyKey: "delete-and-retry", kind: "expense" } as const;
        await log(t, owner, args);
        await t.run(async (ctx) => {
            const entry = await ctx.db
                .query("transactions")
                .filter((q) => q.eq(q.field("deviceId"), "mcp"))
                .unique();
            if (!entry) {
                throw new Error("Missing logged entry.");
            }
            await ctx.db.patch(entry._id, { deletedAt: Date.now() });
        });
        await expect(log(t, owner, args)).rejects.toThrow("The entry saved with this idempotency key was deleted.");
    });

    it("puts a monthly repeat in upcoming_charges on the entry's day", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-09T15:00:00Z"));
        const t = convexTest(schema, modules);
        const owner = await ledger(t);

        const entry = await log(t, owner, {
            amount: 15.99,
            category: "Groceries",
            date: "2026-10-09",
            kind: "expense",
            repeat: { every: "month" },
        });

        expect(entry.repeat).toStrictEqual({ every: "month", interval: 1, until: null });
        const user = { connectionId: "test", scopes: ["ledger:read"], userId: owner.userId };
        const { charges } = await t.query(internal.mcpLedger.upcomingCharges, { user });
        expect(charges.find((charge) => charge.note === "Groceries")).toMatchObject({
            nextCharge: "2026-11-09",
            repeats: { cadence: "monthly", every: 1 },
        });
        const stored = await t.run((ctx) =>
            ctx.db
                .query("transactions")
                .filter((q) => q.eq(q.field("localId"), entry.id))
                .unique()
        );
        expect(stored).toMatchObject({
            onceRecurring: true,
            recurringAnchorDay: 9,
            recurringCoefficient: 1,
            recurringType: RECURRING_TYPE.monthly,
        });
    });

    it("steps a repeat forward by its interval, two weeks at a time", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-10-09T15:00:00Z"));
        const t = convexTest(schema, modules);
        const owner = await ledger(t);

        const entry = await log(t, owner, {
            amount: 9,
            category: "Coffee",
            date: "2026-10-01",
            kind: "expense",
            repeat: { every: "week", interval: 2 },
        });

        expect(entry.repeat).toStrictEqual({ every: "week", interval: 2, until: null });
        const user = { connectionId: "test", scopes: ["ledger:read"], userId: owner.userId };
        const { charges } = await t.query(internal.mcpLedger.upcomingCharges, { user });
        expect(charges.find((charge) => charge.note === "Coffee")).toMatchObject({
            nextCharge: "2026-10-15",
            repeats: { cadence: "weekly", every: 2 },
        });
    });

    it("refuses a repeat that ends before the entry", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);

        await expect(
            log(t, owner, {
                amount: 9,
                category: "Coffee",
                date: "2026-10-09",
                kind: "expense",
                repeat: { every: "month", until: "2026-10-08" },
            })
        ).rejects.toThrow("until must not be before the entry's date");
    });

    it("creates a tag once and reuses it case-insensitively across entries", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);

        const first = await log(t, owner, {
            amount: 5,
            category: "Coffee",
            kind: "expense",
            tags: ["#Food", "food"],
        });
        const second = await log(t, owner, {
            amount: 6,
            category: "Coffee",
            kind: "expense",
            tags: ["FOOD"],
        });

        expect(first.tags).toStrictEqual(["Food"]);
        expect(second.tags).toStrictEqual(["Food"]);
        const tags = await t.run((ctx) => ctx.db.query("tags").collect());
        expect(tags.map((tag) => tag.name)).toStrictEqual(["Food"]);
        const links = await t.run((ctx) => ctx.db.query("transactionTags").collect());
        expect(links).toHaveLength(2);
        expect(new Set(links.map((link) => link.tagId))).toStrictEqual(new Set([tags[0]?.localId]));
        const user = { connectionId: "test", scopes: ["ledger:read"], userId: owner.userId };
        await expect(t.query(internal.mcpEntries.listTags, { user })).resolves.toStrictEqual([
            { entries: 2, id: tags[0]?.localId, name: "Food" },
        ]);
    });

    it("treats a different repeat on a retried key as a different request", async () => {
        const t = convexTest(schema, modules);
        const owner = await ledger(t);
        const args = {
            amount: 7,
            category: "Coffee",
            idempotencyKey: "repeat-one",
            kind: "expense",
            repeat: { every: "month" },
        } as const;

        const first = await log(t, owner, args);
        await expect(log(t, owner, { ...args, repeat: { every: "week" } })).rejects.toThrow(/already used/);
        await expect(log(t, owner, args)).resolves.toStrictEqual(first);
    });
});
