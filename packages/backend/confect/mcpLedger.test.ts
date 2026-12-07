/// <reference types="vite/client" />
import { accountBalance } from "@outlayr/money/account-balance";
import { accountsOverview } from "@outlayr/money/account-overview";
import { effectiveLimit, rolloverCarry } from "@outlayr/money/budget-rollover";
import { lastMsBefore, spentForCategory, spentForMain } from "@outlayr/money/budget-spent";
import type { ExpenseContribution } from "@outlayr/money/budget-spent";
import { advanceBudgetWindow, BUDGET_TYPE } from "@outlayr/money/budget-window";
import { toCells } from "@outlayr/money/currency-totals";
import type { CurrencyEntry } from "@outlayr/money/currency-totals";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { roundMoney } from "@outlayr/money/round";
import { monthlySubscriptionCost } from "@outlayr/money/subscription-cost";
import { buildRateTable, limitIn } from "@outlayr/money/valuation";
import { convexTest } from "convex-test";
import type { WithoutSystemFields } from "convex/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { internal } from "../convex/_generated/api";
import type { Doc } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { EXPORT_ROW_LIMIT } from "./mcpLedger";

const modules = import.meta.glob("../convex/**/*.ts");

const HOUR = 3_600_000;
const at = (iso: string) => Date.parse(iso);

const USER = "user-mcp";
const user = { connectionId: "test", scopes: ["ledger:read"], userId: USER };
const NOW = at("2026-10-09T15:00:00Z");
const CARACAS = -4 * HOUR;

type Row<
    Table extends
        | "accounts"
        | "budgets"
        | "categories"
        | "mainBudget"
        | "tags"
        | "transactionTags"
        | "transactions"
        | "transfers",
> = WithoutSystemFields<Doc<Table>>;

let seq = 0;
function envelope(localId: string, userId = USER) {
    seq += 1;
    return { deletedAt: null, deviceId: "device", localId, seq, updatedAt: 0, userId };
}

const midnightOf = (instant: number, offsetMs: number) => {
    const local = new Date(instant + offsetMs);
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offsetMs;
};

function entry(localId: string, fields: Partial<Row<"transactions">> & { amount: number; date: number }) {
    return {
        ...envelope(localId),
        accountId: null,
        amountUsd: fields.amount,
        categoryId: null,
        currency: "USD",
        customColor: null,
        day: midnightOf(fields.date, 0),
        details: null,
        emoji: null,
        exchangeRate: null,
        exchangeRateType: null,
        icon: null,
        imageColor: null,
        imageKey: null,
        income: false,
        month: 0,
        note: localId,
        onceRecurring: false,
        recurringCoefficient: 1,
        recurringEndDate: null,
        recurringType: RECURRING_TYPE.none,
        ...fields,
    } satisfies Row<"transactions">;
}

function categoryRow(localId: string, parentId: string | null = null) {
    return {
        ...envelope(localId),
        color: null,
        dateCreated: null,
        emoji: null,
        icon: null,
        income: false,
        name: localId,
        parentId,
        sortOrder: 0,
    } satisfies Row<"categories">;
}

function accountRow(localId: string, fields: Partial<Row<"accounts">> = {}) {
    return {
        ...envelope(localId),
        currency: "USD",
        customColor: null,
        dateCreated: 0,
        emoji: null,
        icon: null,
        imageColor: null,
        imageKey: null,
        initialBalance: 0,
        initialBalanceDate: at("2026-09-01T12:00:00Z"),
        initialBalanceUsd: 0,
        kind: "asset",
        name: localId,
        sortOrder: 0,
        ...fields,
    } satisfies Row<"accounts">;
}

function tagRow(localId: string, name: string, fields: Partial<Row<"tags">> = {}) {
    return {
        ...envelope(localId),
        color: null,
        name,
        sortOrder: 0,
        ...fields,
    } satisfies Row<"tags">;
}

function linkRow(localId: string, tagId: string, transactionId: string, fields: Partial<Row<"transactionTags">> = {}) {
    return {
        ...envelope(localId),
        restoredAt: null,
        tagId,
        transactionId,
        ...fields,
    } satisfies Row<"transactionTags">;
}

const RATES = [
    { date: "2026-09-01", quote: "EUR", rate: 0.9 },
    { date: "2026-10-01", quote: "EUR", rate: 0.92 },
];

interface Seed {
    accounts?: Row<"accounts">[];
    budgets?: Row<"budgets">[];
    categories?: Row<"categories">[];
    currency?: string;
    mainBudget?: Row<"mainBudget">[];
    tags?: Row<"tags">[];
    timeZone?: string;
    transactionTags?: Row<"transactionTags">[];
    transactions?: Row<"transactions">[];
    transfers?: Row<"transfers">[];
}

async function seeded(seed: Seed) {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
        for (const row of RATES) {
            await ctx.db.insert("exchangeRates", {
                ...row,
                fetchedAt: 0,
                rateType: "official",
                source: "openexchangerates",
            });
        }
        await ctx.db.insert("exchangeRates", {
            date: "2026-09-01",
            fetchedAt: 0,
            quote: "EUR",
            rate: 5,
            rateType: "eur_reference",
            source: "cotizave",
        });
        for (const [key, value] of Object.entries({ currency: seed.currency, timeZone: seed.timeZone })) {
            if (value) {
                await ctx.db.insert("appMeta", { deviceId: "device", key, seq: 0, updatedAt: 0, userId: USER, value });
            }
        }
        for (const row of seed.accounts ?? []) {
            await ctx.db.insert("accounts", row);
        }
        for (const row of seed.budgets ?? []) {
            await ctx.db.insert("budgets", row);
        }
        for (const row of seed.categories ?? []) {
            await ctx.db.insert("categories", row);
        }
        for (const row of seed.mainBudget ?? []) {
            await ctx.db.insert("mainBudget", row);
        }
        for (const row of seed.tags ?? []) {
            await ctx.db.insert("tags", row);
        }
        for (const row of seed.transactions ?? []) {
            await ctx.db.insert("transactions", row);
        }
        for (const row of seed.transactionTags ?? []) {
            await ctx.db.insert("transactionTags", row);
        }
        for (const row of seed.transfers ?? []) {
            await ctx.db.insert("transfers", row);
        }
    });
    return t;
}

const datedEntry = (row: Row<"transactions">): CurrencyEntry => ({ ...row, date: new Date(row.date) });

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
});

afterEach(() => {
    vi.useRealTimers();
});

describe("account_balances", () => {
    function account(localId: string, fields: Partial<Row<"accounts">>) {
        return {
            ...envelope(localId),
            currency: "USD",
            customColor: null,
            dateCreated: 0,
            emoji: null,
            icon: null,
            imageColor: null,
            imageKey: null,
            initialBalance: 0,
            initialBalanceDate: at("2026-09-01T12:00:00Z"),
            initialBalanceUsd: 0,
            kind: "asset",
            name: localId,
            sortOrder: 0,
            ...fields,
        } satisfies Row<"accounts">;
    }

    it("values each account the way the Accounts screen and the Log's overview do", async () => {
        const checking = account("checking", { initialBalance: 1000, initialBalanceUsd: 1000, sortOrder: 0 });
        const card = account("card", { currency: "EUR", kind: "liability", sortOrder: 1 });
        const checkingFlow = [
            entry("coffee", { accountId: "checking", amount: 25.5, date: at("2026-09-15T12:00:00Z") }),
            entry("salary", { accountId: "checking", amount: 2000, date: at("2026-10-01T12:00:00Z"), income: true }),
            entry("museum", {
                accountId: "checking",
                amount: 10,
                amountUsd: 10.87,
                currency: "EUR",
                date: at("2026-10-03T12:00:00Z"),
            }),
        ];
        const cardFlow = [
            entry("dinner", {
                accountId: "card",
                amount: 50,
                amountUsd: 54.35,
                currency: "EUR",
                date: at("2026-10-04T12:00:00Z"),
            }),
        ];
        const move = {
            ...envelope("move"),
            date: at("2026-10-05T12:00:00Z"),
            dateCreated: 0,
            day: midnightOf(at("2026-10-05T12:00:00Z"), 0),
            exchangeRate: null,
            exchangeRateType: null,
            fromAccountId: "checking",
            fromAmount: 100,
            fromAmountUsd: 100,
            fromCurrency: "USD",
            month: 0,
            note: "",
            toAccountId: "card",
            toAmount: 92,
            toAmountUsd: 100,
            toCurrency: "EUR",
        } satisfies Row<"transfers">;
        const t = await seeded({
            accounts: [card, checking, { ...account("closed", {}), deletedAt: 1 }],
            currency: "EUR",
            transactions: [
                ...checkingFlow,
                ...cardFlow,
                entry("later", { accountId: "checking", amount: 70, date: at("2026-10-09T20:00:00Z") }),
                {
                    ...entry("gone", { accountId: "checking", amount: 80, date: at("2026-10-02T12:00:00Z") }),
                    deletedAt: 1,
                },
                {
                    ...entry("theirs", { accountId: "checking", amount: 90, date: at("2026-10-02T12:00:00Z") }),
                    userId: "someone-else",
                },
            ],
            transfers: [move, { ...move, ...envelope("future"), date: at("2026-10-10T12:00:00Z") }],
        });

        const result = await t.query(internal.mcpLedger.accountBalances, { user });

        const eur = buildRateTable(RATES);
        const outbound = { amount: 100, amountUsd: 100, currency: "USD", date: new Date(move.date), income: false };
        const inbound = { amount: 92, amountUsd: 100, currency: "EUR", date: new Date(move.date), income: true };
        const checkingCells = [...toCells(checkingFlow.map(datedEntry)), ...toCells([outbound])];
        const cardCells = [...toCells(cardFlow.map(datedEntry)), ...toCells([inbound])];
        const overview = accountsOverview(
            [checking, card].map((row) => ({ ...row, id: row.localId })),
            [
                ...checkingCells.map((cell) => ({ ...cell, accountId: "checking" })),
                ...cardCells.map((cell) => ({ ...cell, accountId: "card" })),
            ],
            "EUR",
            eur,
            new Date(NOW)
        );
        const [checkingRow, cardRow] = overview?.rows ?? [];
        expect(result).toStrictEqual({
            accounts: [
                {
                    balance: roundMoney(accountBalance(checking, checkingCells, buildRateTable([])).total, 2),
                    balanceInMainCurrency: roundMoney(checkingRow?.balance ?? Number.NaN, 2),
                    currency: "USD",
                    exact: true,
                    id: "checking",
                    kind: "asset",
                    name: "checking",
                    version: checking.seq,
                },
                {
                    balance: roundMoney(accountBalance(card, cardCells, eur).total, 2),
                    balanceInMainCurrency: roundMoney(cardRow?.balance ?? Number.NaN, 2),
                    currency: "EUR",
                    exact: true,
                    id: "card",
                    kind: "liability",
                    name: "card",
                    version: card.seq,
                },
            ],
            currency: "EUR",
            net: roundMoney(overview?.total ?? Number.NaN, 2),
            owed: roundMoney(overview?.owe ?? Number.NaN, 2),
            owned: roundMoney(overview?.own ?? Number.NaN, 2),
        });
    });

    it("counts what people owe the user as owned and what the user owes them as owed", async () => {
        const t = await seeded({
            accounts: [
                account("checking", { initialBalance: 1000, initialBalanceUsd: 1000 }),
                account("ana", { initialBalance: 80, initialBalanceUsd: 80, kind: "person", sortOrder: 1 }),
                account("pedro", { initialBalance: -50, initialBalanceUsd: -50, kind: "person", sortOrder: 2 }),
            ],
            currency: "USD",
        });

        const result = await t.query(internal.mcpLedger.accountBalances, { user });

        expect(result.accounts.map((row) => [row.name, row.kind])).toStrictEqual([
            ["checking", "asset"],
            ["ana", "person"],
            ["pedro", "person"],
        ]);
        expect({ net: result.net, owed: result.owed, owned: result.owned }).toStrictEqual({
            net: 1030,
            owed: 50,
            owned: 1080,
        });
    });

    it("leaves an archived account out of the balances and net worth", async () => {
        const t = await seeded({
            accounts: [
                account("checking", { initialBalance: 1000, initialBalanceUsd: 1000 }),
                account("old", { archivedAt: 1, initialBalance: 400, initialBalanceUsd: 400, sortOrder: 1 }),
            ],
            currency: "USD",
        });

        const result = await t.query(internal.mcpLedger.accountBalances, { user });

        expect(result.accounts.map((row) => row.name)).toStrictEqual(["checking"]);
        expect(result.net).toBe(1000);
    });

    it("moves a person's balance by what was settled outside Outlayr, either way", async () => {
        const t = await seeded({
            accounts: [account("pedro", { initialBalance: -50, initialBalanceUsd: -50, kind: "person" })],
            currency: "USD",
        });
        const move = (localId: string, amount: number, date: number, deletedAt: number | null = null) => ({
            ...envelope(localId),
            accountId: "pedro",
            amount,
            amountUsd: amount,
            date,
            deletedAt,
            note: "",
        });
        await t.run(async (ctx) => {
            for (const row of [
                move("paid", 30, at("2026-10-01T12:00:00Z")),
                move("borrowed", -20, at("2026-10-02T12:00:00Z")),
                move("undone", 100, at("2026-10-03T12:00:00Z"), 1),
                move("later", 10, at("2026-10-10T12:00:00Z")),
            ]) {
                await ctx.db.insert("outsideMoves", row);
            }
        });

        const result = await t.query(internal.mcpLedger.accountBalances, { user });

        expect(result.accounts).toStrictEqual([expect.objectContaining({ balance: -40, name: "pedro" })]);
    });

    it("values a USDT account at the VES P2P rate, not the official one", async () => {
        const t = await seeded({
            accounts: [account("wallet", { currency: "USDT", initialBalance: 100, initialBalanceUsd: 100 })],
            currency: "VES",
        });
        await t.run(async (ctx) => {
            for (const [rateType, rate] of [
                ["official", 400],
                ["binance", 500],
            ] as const) {
                await ctx.db.insert("exchangeRates", {
                    date: "2026-09-01",
                    fetchedAt: 0,
                    quote: "VES",
                    rate,
                    rateType,
                    source: "binance",
                });
            }
        });

        const result = await t.query(internal.mcpLedger.accountBalances, { user });

        expect(result).toMatchObject({ currency: "VES", net: 50_000 });
    });
});

describe("budget_status", () => {
    const category = (localId: string, parentId: string | null = null) =>
        ({
            ...envelope(localId),
            color: null,
            dateCreated: null,
            emoji: null,
            icon: null,
            income: false,
            name: localId,
            parentId,
            sortOrder: 0,
        }) satisfies Row<"categories">;

    function budget(
        localId: string,
        fields: Partial<Row<"budgets">> & { amount: number; startDate: number; type: number }
    ) {
        return {
            ...envelope(localId),
            amountUsd: fields.amount,
            categoryId: null,
            currency: "USD",
            dateCreated: fields.startDate,
            green: false,
            name: null,
            rollover: false,
            ...fields,
        } satisfies Row<"budgets">;
    }

    it("rolls stale windows forward and carries what each closed window left", async () => {
        const aug = at("2026-08-01T00:00:00Z");
        const sep = at("2026-09-01T00:00:00Z");
        const sunday = at("2026-09-06T00:00:00Z");
        const { categoryId: _, ...overall } = budget("overall", {
            amount: 1000,
            rollover: true,
            startDate: aug,
            type: BUDGET_TYPE.month,
        });
        const food = budget("food-budget", {
            amount: 300,
            categoryId: "food",
            name: " Eating out ",
            rollover: true,
            startDate: sep,
            type: BUDGET_TYPE.month,
        });
        const rent = budget("rent-budget", {
            amount: 200,
            categoryId: "rent",
            startDate: sunday,
            type: BUDGET_TYPE.week,
        });
        const expenses = [
            entry("aug-groceries", { amount: 100, categoryId: "groceries", date: at("2026-08-10T12:00:00Z") }),
            entry("sep-food", { amount: 50, categoryId: "food", date: at("2026-09-05T12:00:00Z") }),
            entry("sep-groceries", { amount: 120, categoryId: "groceries", date: at("2026-09-20T12:00:00Z") }),
            entry("oct-food", { amount: 40, categoryId: "food", date: at("2026-10-02T12:00:00Z") }),
            entry("oct-rent", { amount: 150, categoryId: "rent", date: at("2026-10-07T12:00:00Z") }),
            entry("oct-groceries", { amount: 30, categoryId: "groceries", date: at("2026-10-08T12:00:00Z") }),
        ];
        const t = await seeded({
            budgets: [rent, food],
            categories: [
                category("food"),
                category("groceries", "food"),
                category("rent"),
                { ...category("stale", "food"), deletedAt: 1 },
            ],
            mainBudget: [overall],
            transactions: [
                ...expenses,
                entry("refund", { amount: 500, categoryId: "food", date: at("2026-10-03T12:00:00Z"), income: true }),
                entry("planned", { amount: 500, categoryId: "food", date: at("2026-10-20T12:00:00Z") }),
                {
                    ...entry("gone", { amount: 500, categoryId: "food", date: at("2026-10-03T12:00:00Z") }),
                    deletedAt: 1,
                },
            ],
        });

        const result = await t.query(internal.mcpLedger.budgetStatus, { user });

        const now = new Date(NOW);
        const usd = buildRateTable([]);
        const contributions: ExpenseContribution[] = expenses.map((row) => ({
            amount: row.amount,
            categoryId: row.categoryId,
            date: new Date(row.date),
            parentId: row.categoryId === "groceries" ? "food" : null,
        }));
        const expected = (row: typeof food | typeof overall, spentThrough: (start: Date, last: Date) => number) => {
            const window = advanceBudgetWindow(new Date(row.startDate ?? NOW), row.type, now);
            const limit = limitIn(row, window.start, "USD", usd);
            const carry = row.rollover
                ? rolloverCarry({
                      anchor: new Date(row.dateCreated ?? NOW),
                      current: window,
                      limit,
                      spentIn: (start, end) => spentThrough(start, lastMsBefore(end)),
                      type: row.type,
                  }).credit
                : 0;
            const spent = spentThrough(window.start, now);
            return {
                carryOver: carry,
                effectiveLimit: effectiveLimit(limit, carry),
                limit,
                remaining: effectiveLimit(limit, carry) - spent,
                spent,
            };
        };
        const byCategory = (categoryId: string) => (start: Date, last: Date) =>
            spentForCategory(contributions, categoryId, start, last);

        expect(result.overall).toStrictEqual({
            ...expected(overall, (start, last) => spentForMain(contributions, start, last)),
            configuredAmount: overall.amount,
            configuredCurrency: overall.currency,
            id: overall.localId,
            version: overall.seq,
            from: "2026-10-01",
            name: null,
            overBudget: false,
            period: "month",
            rollover: true,
            to: "2026-10-31",
        });
        expect(result.categories).toStrictEqual([
            {
                ...expected(food, byCategory("food")),
                category: "food",
                categoryId: "food",
                configuredAmount: food.amount,
                configuredCurrency: food.currency,
                id: food.localId,
                version: food.seq,
                from: "2026-10-01",
                name: "Eating out",
                overBudget: false,
                period: "month",
                rollover: true,
                subcategories: ["groceries"],
                to: "2026-10-31",
            },
            {
                ...expected(rent, byCategory("rent")),
                category: "rent",
                categoryId: "rent",
                configuredAmount: rent.amount,
                configuredCurrency: rent.currency,
                id: rent.localId,
                version: rent.seq,
                from: "2026-10-04",
                name: null,
                overBudget: false,
                period: "week",
                rollover: false,
                subcategories: [],
                to: "2026-10-10",
            },
        ]);
    });

    it("files each entry on its own side of a DST change in the stored zone", async () => {
        vi.setSystemTime(at("2026-11-05T15:00:00Z"));
        const newYork = (localId: string, amount: number, iso: string, offsetMs: number) =>
            entry(localId, { amount, date: at(iso), day: midnightOf(at(iso), offsetMs) });
        const { categoryId: _, ...overall } = budget("overall", {
            amount: 100,
            startDate: at("2026-09-01T04:00:00Z"),
            type: BUDGET_TYPE.month,
        });
        const t = await seeded({
            mainBudget: [overall],
            timeZone: "America/New_York",
            transactions: [
                newYork("halloween-night", 60, "2026-11-01T02:00:00Z", -4 * HOUR),
                newYork("after-midnight", 25, "2026-11-01T04:30:00Z", -4 * HOUR),
                newYork("election-day", 10, "2026-11-04T17:00:00Z", -5 * HOUR),
            ],
        });

        const result = await t.query(internal.mcpLedger.budgetStatus, { user });

        expect(result.overall).toMatchObject({ from: "2026-11-01", spent: 35, to: "2026-11-30" });
    });

    it("cuts windows at the user's midnight, not UTC's", async () => {
        const madrid = 2 * HOUR;
        const madridEntry = (iso: string, fields: Partial<Row<"transactions">> & { amount: number; date: number }) =>
            entry(iso, { ...fields, day: midnightOf(fields.date, madrid) });
        const lateSeptember = madridEntry("late-september", { amount: 60, date: at("2026-09-30T21:00:00Z") });
        const earlyOctober = madridEntry("early-october", { amount: 25, date: at("2026-09-30T23:00:00Z") });
        const { categoryId: _, ...overall } = budget("overall", {
            amount: 100,
            rollover: true,
            startDate: at("2026-08-31T22:00:00Z"),
            type: BUDGET_TYPE.month,
        });
        const t = await seeded({ mainBudget: [overall], transactions: [lateSeptember, earlyOctober] });

        const result = await t.query(internal.mcpLedger.budgetStatus, { user });

        expect(result.overall).toMatchObject({
            carryOver: overall.amount - lateSeptember.amount,
            from: "2026-10-01",
            spent: earlyOctober.amount,
            to: "2026-10-31",
        });
    });
});

describe("recent_transactions", () => {
    const niueDate = at("2026-10-09T12:00:00Z");
    const niueEntry = () => entry("niue", { amount: 12, date: niueDate, day: midnightOf(niueDate, -11 * HOUR) });

    it("dates a Niue entry by the stored zone, where the fold alone reads Tonga", async () => {
        const t = await seeded({ timeZone: "Pacific/Niue", transactions: [niueEntry()] });

        await expect(t.query(internal.mcpLedger.recentTransactions, { user })).resolves.toMatchObject([
            { date: "2026-10-09" },
        ]);
    });

    it("falls back to the fold when the stored zone is unknown", async () => {
        const t = await seeded({ timeZone: "Atlantis/Lost_City", transactions: [niueEntry()] });

        await expect(t.query(internal.mcpLedger.recentTransactions, { user })).resolves.toMatchObject([
            { date: "2026-10-10" },
        ]);
    });

    it("dates an evening entry on the user's day, not UTC's", async () => {
        const date = at("2026-10-09T02:00:00Z");
        const t = await seeded({
            transactions: [entry("evening", { amount: 12, date, day: midnightOf(date, CARACAS) })],
        });

        await expect(t.query(internal.mcpLedger.recentTransactions, { user })).resolves.toMatchObject([
            { date: "2026-10-08" },
        ]);
    });

    it("keeps a late entry on its day after the clocks go back", async () => {
        const t = await seeded({
            transactions: [
                entry("late", { amount: 12, date: at("2026-04-05T11:30:00Z"), day: at("2026-04-04T11:00:00Z") }),
            ],
        });

        await expect(t.query(internal.mcpLedger.recentTransactions, { user })).resolves.toMatchObject([
            { date: "2026-04-05" },
        ]);
    });
});

describe("search_transactions", () => {
    const seedRows = () => [
        entry("groceries", {
            amount: 40,
            categoryId: "groceries",
            date: at("2026-10-02T12:00:00Z"),
            note: "Weekly Groceries",
        }),
        entry("restaurant", { amount: 60, categoryId: "food", date: at("2026-10-05T12:00:00Z"), note: "Dinner out" }),
        entry("salary", { amount: 1000, date: at("2026-10-03T12:00:00Z"), income: true, note: "October salary" }),
        entry("rent", { amount: 700, categoryId: "rent", date: at("2026-09-15T12:00:00Z"), note: "September rent" }),
        {
            ...entry("deleted", {
                amount: 55,
                categoryId: "food",
                date: at("2026-10-04T12:00:00Z"),
                note: "Deleted dinner",
            }),
            deletedAt: 1,
        },
        entry("theirs", {
            amount: 60,
            categoryId: "food",
            date: at("2026-10-05T12:00:00Z"),
            note: "Dinner out",
            userId: "someone-else",
        }),
        entry("coffee", { amount: 5, categoryId: "food", date: at("2026-10-06T12:00:00Z"), note: "Morning coffee" }),
    ];

    async function searched(args: Record<string, unknown> = {}) {
        const t = await seeded({
            accounts: [accountRow("checking")],
            categories: [categoryRow("food"), categoryRow("groceries", "food"), categoryRow("rent")],
            transactions: seedRows(),
        });
        return t.query(internal.mcpLedger.searchTransactions, { ...args, user });
    }

    it("filters by note, category with its subcategories, date, amount and kind", async () => {
        const ids = (result: Awaited<ReturnType<typeof searched>>) => result.entries.map((row) => row.id);

        await expect(searched({ query: "GROCERIES" })).resolves.toMatchObject({ entries: [{ id: "groceries" }] });
        expect(ids(await searched({ categoryId: "food" }))).toStrictEqual(["coffee", "restaurant", "groceries"]);
        expect(ids(await searched({ from: "2026-10-02", to: "2026-10-05" }))).toStrictEqual([
            "restaurant",
            "salary",
            "groceries",
        ]);
        expect(ids(await searched({ maxAmount: 100, minAmount: 50 }))).toStrictEqual(["restaurant"]);
        expect(ids(await searched({ kind: "income" }))).toStrictEqual(["salary"]);
        expect(ids(await searched()).toSorted()).toStrictEqual(["coffee", "groceries", "rent", "restaurant", "salary"]);
    });

    it("follows nextCursor across pages until it is null", async () => {
        const rows = Array.from({ length: 9 }, (_, index) => {
            const day = String(index + 1).padStart(2, "0");
            const date = at(`2026-09-${day}T12:00:00Z`);
            return index % 2 === 0
                ? entry(`match-${index}`, { amount: 10, date, note: "Match this" })
                : entry(`other-${index}`, { amount: 10, date, note: "Something else" });
        });
        const t = await seeded({ transactions: rows });
        const found: string[] = [];
        let cursor: string | null = null;
        do {
            const page: { entries: { id: string }[]; nextCursor: string | null } = await t.query(
                internal.mcpLedger.searchTransactions,
                { cursor: cursor ?? undefined, limit: 2, query: "match", user }
            );
            found.push(...page.entries.map((row) => row.id));
            cursor = page.nextCursor;
        } while (cursor !== null);

        expect(found).toStrictEqual(["match-8", "match-6", "match-4", "match-2", "match-0"]);
    });

    it("narrows to a tag name and lists each entry's tags", async () => {
        const t = await seeded({
            categories: [categoryRow("food")],
            tags: [tagRow("urgent", "Urgent"), tagRow("work", "Work"), tagRow("gone", "Work", { deletedAt: 1 })],
            transactions: [
                entry("later", {
                    amount: 10,
                    categoryId: "food",
                    date: at("2026-10-05T12:00:00Z"),
                    note: "Later",
                }),
                entry("earlier", {
                    amount: 11,
                    categoryId: "food",
                    date: at("2026-10-02T12:00:00Z"),
                    note: "Earlier",
                }),
                entry("gone-link", {
                    amount: 12,
                    categoryId: "food",
                    date: at("2026-10-03T12:00:00Z"),
                    note: "Gone link",
                }),
            ],
            transactionTags: [
                linkRow("link-1", "urgent", "later"),
                linkRow("link-2", "work", "later"),
                linkRow("link-3", "urgent", "earlier"),
                linkRow("link-4", "urgent", "gone-link", { deletedAt: 1 }),
            ],
        });

        const urgent = await t.query(internal.mcpLedger.searchTransactions, { tag: "URGENT", user });
        expect(urgent.entries.map((row) => row.id)).toStrictEqual(["later", "earlier"]);
        expect(urgent.entries.find((row) => row.id === "later")?.tags).toStrictEqual(["Urgent", "Work"]);
        const work = await t.query(internal.mcpLedger.searchTransactions, { tag: " work ", user });
        expect(work.entries.map((row) => row.id)).toStrictEqual(["later"]);
    });
});

describe("list_tags", () => {
    it("counts live entries per live tag and ignores tombstones", async () => {
        const t = await seeded({
            tags: [tagRow("food", "Food"), tagRow("work", "Work"), tagRow("gone", "Gone", { deletedAt: 1 })],
            transactions: [
                entry("first", { amount: 1, date: at("2026-10-01T12:00:00Z") }),
                entry("second", { amount: 1, date: at("2026-10-02T12:00:00Z") }),
                { ...entry("deleted", { amount: 1, date: at("2026-10-03T12:00:00Z") }), deletedAt: 1 },
            ],
            transactionTags: [
                linkRow("link-1", "food", "first"),
                linkRow("link-2", "food", "first"),
                linkRow("link-3", "food", "second"),
                linkRow("link-4", "work", "first"),
                linkRow("link-5", "food", "deleted"),
                linkRow("link-6", "gone", "first"),
                linkRow("link-7", "food", "first", { deletedAt: 1 }),
            ],
        });

        await expect(t.query(internal.mcpEntries.listTags, { user })).resolves.toStrictEqual([
            { entries: 2, id: "food", name: "Food" },
            { entries: 1, id: "work", name: "Work" },
        ]);
    });
});

describe("export_csv", () => {
    it("exports the inclusive range edges newest first and skips tombstones", async () => {
        const t = await seeded({
            categories: [categoryRow("food")],
            transactions: [
                entry("before", { amount: 1, date: at("2026-09-30T12:00:00Z"), note: "Before" }),
                entry("first", {
                    amount: 2,
                    categoryId: "food",
                    date: at("2026-10-01T12:00:00Z"),
                    note: "First",
                }),
                entry("last", {
                    amount: 3,
                    categoryId: "food",
                    date: at("2026-10-31T12:00:00Z"),
                    note: "Last",
                }),
                entry("after", { amount: 4, date: at("2026-11-01T12:00:00Z"), note: "After" }),
                {
                    ...entry("gone", { amount: 5, date: at("2026-10-15T12:00:00Z"), note: "Gone" }),
                    deletedAt: 1,
                },
            ],
        });

        const result = await t.query(internal.mcpLedger.exportCsv, {
            from: "2026-10-01",
            to: "2026-10-31",
            user,
        });

        expect(result).toMatchObject({ rows: 2, truncated: false });
        const lines = result.csv.trimEnd().split("\n");
        expect(lines).toHaveLength(3);
        expect(lines[1]).toContain("2026-10-31T12:00:00.000Z");
        expect(lines[2]).toContain("2026-10-01T12:00:00.000Z");
        expect(result.csv).not.toContain("Before");
        expect(result.csv).not.toContain("After");
        expect(result.csv).not.toContain("Gone");
    });

    it("guards a cell that starts like a formula", async () => {
        const t = await seeded({
            transactions: [entry("formula", { amount: 1, date: at("2026-10-05T12:00:00Z"), note: "=1+1" })],
        });

        const { csv } = await t.query(internal.mcpLedger.exportCsv, {
            from: "2026-10-01",
            to: "2026-10-31",
            user,
        });

        expect(csv).toContain("'=1+1");
    });

    it("caps the export at 2000 rows and flags that more matched", async () => {
        const rows = Array.from({ length: EXPORT_ROW_LIMIT + 1 }, (_, index) =>
            entry(`row-${index}`, { amount: 1, date: at("2026-10-05T12:00:00Z"), note: `Row ${index}` })
        );
        const t = await seeded({ transactions: rows });

        const result = await t.query(internal.mcpLedger.exportCsv, {
            from: "2026-10-01",
            to: "2026-10-31",
            user,
        });

        expect(result).toMatchObject({ rows: EXPORT_ROW_LIMIT, truncated: true });
        expect(result.csv.trimEnd().split("\n")).toHaveLength(EXPORT_ROW_LIMIT + 1);
    });
});

describe("spending_trend", () => {
    it("splits spending and income by month and converts to the main currency", async () => {
        const t = await seeded({
            currency: "EUR",
            transactions: [
                entry("aug", { amount: 500, currency: "EUR", date: at("2026-08-20T12:00:00Z") }),
                entry("sep-usd", { amount: 10, currency: "USD", date: at("2026-09-20T12:00:00Z") }),
                entry("oct-usd", { amount: 100, currency: "USD", date: at("2026-10-03T12:00:00Z") }),
                entry("oct-eur", { amount: 50, currency: "EUR", date: at("2026-10-04T12:00:00Z") }),
                entry("oct-pay", {
                    amount: 1000,
                    currency: "USD",
                    date: at("2026-10-05T12:00:00Z"),
                    income: true,
                }),
                entry("future", { amount: 999, currency: "EUR", date: at("2026-10-20T12:00:00Z") }),
            ],
        });

        const result = await t.query(internal.mcpLedger.spendingTrend, { months: 2, user });

        expect(result).toStrictEqual({
            currency: "EUR",
            months: [
                { earned: 0, month: "2026-09", spent: 9 },
                { earned: 920, month: "2026-10", spent: 142 },
            ],
        });
    });

    it("counts an entry split across categories for the part in the one asked about", async () => {
        const t = await seeded({
            categories: [categoryRow("food"), categoryRow("home")],
            transactions: [entry("run", { amount: 100, categoryId: "food", date: at("2026-10-03T12:00:00Z") })],
        });
        await t.run(async (ctx) => {
            for (const [categoryId, amount] of [
                ["food", 70],
                ["home", 30],
            ] as const) {
                await ctx.db.insert("transactionSplits", {
                    ...envelope(`part-${categoryId}`),
                    amount,
                    categoryId,
                    sortOrder: 0,
                    transactionId: "run",
                });
            }
        });
        const spent = async (categoryId?: string) =>
            (await t.query(internal.mcpLedger.spendingTrend, { categoryId, months: 1, user })).months[0]?.spent;

        await expect(spent("food")).resolves.toBe(70);
        await expect(spent("home")).resolves.toBe(30);
        await expect(spent()).resolves.toBe(100);
    });
});

describe("net_worth_history", () => {
    it("counts an entry only from its month on, and an account only from the month it opened", async () => {
        const t = await seeded({
            accounts: [
                accountRow("checking", {
                    initialBalance: 500,
                    initialBalanceDate: at("2026-07-01T12:00:00Z"),
                    initialBalanceUsd: 500,
                }),
                accountRow("savings", {
                    initialBalance: 1000,
                    initialBalanceDate: at("2026-10-01T12:00:00Z"),
                    initialBalanceUsd: 1000,
                }),
            ],
            transactions: [
                entry("aug", { accountId: "checking", amount: 100, date: at("2026-08-15T12:00:00Z") }),
                entry("sep", {
                    accountId: "checking",
                    amount: 50,
                    date: at("2026-09-10T12:00:00Z"),
                    income: true,
                }),
                entry("oct", { accountId: "checking", amount: 20, date: at("2026-10-05T12:00:00Z") }),
                entry("later", { accountId: "checking", amount: 999, date: at("2026-10-20T12:00:00Z") }),
            ],
        });

        const result = await t.query(internal.mcpLedger.netWorthHistory, { months: 3, user });

        expect(result).toStrictEqual({
            currency: "USD",
            months: [
                { exact: true, month: "2026-08", net: 400, owed: 0, owned: 400 },
                { exact: true, month: "2026-09", net: 450, owed: 0, owned: 450 },
                { exact: true, month: "2026-10", net: 1430, owed: 0, owned: 1430 },
            ],
        });
    });
});

describe("upcoming_charges", () => {
    it("lands each schedule on the user's calendar and costs the month like the Upcoming list", async () => {
        const local = (iso: string) => at(iso) - CARACAS;
        const scheduled = (localId: string, iso: string, fields: Partial<Row<"transactions">> = {}) =>
            entry(localId, {
                amount: 10,
                date: local(iso),
                day: midnightOf(local(iso), CARACAS),
                onceRecurring: true,
                ...fields,
            });
        const rows = [
            scheduled("streaming", "2026-09-30T20:00:00Z", {
                amount: 15.99,
                recurringAnchorDay: 31,
                recurringType: RECURRING_TYPE.monthly,
            }),
            scheduled("gym", "2026-10-05T12:00:00Z", {
                amount: 10,
                amountUsd: 10.87,
                currency: "EUR",
                recurringCoefficient: 2,
                recurringType: RECURRING_TYPE.weekly,
            }),
            scheduled("domain", "2026-03-03T12:00:00Z", { amount: 12, recurringType: RECURRING_TYPE.yearly }),
            scheduled("dentist", "2026-10-20T12:00:00Z", { amount: 80, onceRecurring: false }),
            scheduled("cancelled", "2026-09-01T12:00:00Z", {
                recurringEndDate: local("2026-09-15T12:00:00Z"),
                recurringType: RECURRING_TYPE.monthly,
            }),
            scheduled("salary", "2026-10-01T12:00:00Z", {
                amount: 3000,
                income: true,
                recurringType: RECURRING_TYPE.monthly,
            }),
        ];
        const t = await seeded({
            currency: "EUR",
            transactions: [
                ...rows,
                {
                    ...scheduled("deleted", "2026-10-01T12:00:00Z", { recurringType: RECURRING_TYPE.monthly }),
                    deletedAt: 1,
                },
                scheduled("one-off", "2026-10-02T12:00:00Z", { onceRecurring: false }),
            ],
        });

        const result = await t.query(internal.mcpLedger.upcomingCharges, { user });

        expect(result.charges.map((charge) => [charge.note, charge.nextCharge])).toStrictEqual([
            ["cancelled", "2026-10-01"],
            ["gym", "2026-10-19"],
            ["dentist", "2026-10-20"],
            ["streaming", "2026-10-31"],
            ["salary", "2026-11-01"],
            ["domain", "2027-03-03"],
        ]);
        expect(result.charges.find((charge) => charge.note === "gym")).toMatchObject({
            amount: 10,
            currency: "EUR",
            repeats: { cadence: "weekly", every: 2 },
        });
        const expected = monthlySubscriptionCost(
            rows.map((row) => ({
                ...row,
                date: new Date(row.date),
                recurringEndDate: row.recurringEndDate === null ? null : new Date(row.recurringEndDate),
            })),
            "EUR",
            buildRateTable(RATES),
            new Date(NOW)
        );
        expect(result.monthlyCost).toStrictEqual(
            expected.map((bucket) => ({
                amount: roundMoney(-bucket.amount, 2),
                currency: bucket.currencyCode,
                schedules: bucket.transactionCount,
            }))
        );
    });
});
