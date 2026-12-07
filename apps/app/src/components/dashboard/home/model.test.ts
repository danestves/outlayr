import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "@/lib/ledger-books";

import type { CategoryBudget } from "../../../lib/dashboard-series";
import { prepareLedger } from "../../../lib/dashboard-series-ledger";
import { periodOf } from "../../../lib/dashboard-series-period";
import { budgetRows, categorySpend, everyDay, rangeBudgets, setupState, spendSplit } from "./model";

const NOW = Date.parse("2026-10-10T15:00:00Z");
const period = { days: 31, from: "2026-10-01", key: "2026-10", to: "2026-10-31" };
const SCOPE = { accounts: [] };

const envelope = (localId: string, seq: number) => ({
    deletedAt: null,
    deviceId: "device",
    localId,
    seq,
    updatedAt: 0,
    userId: "owner",
});

const category = (localId: string, income = false) => ({
    ...envelope(localId, 1),
    color: "#000000",
    emoji: null,
    icon: null,
    income,
    name: localId,
    parentId: null,
    sortOrder: 0,
});

const entry = (seq: number, day: string, categoryId: string, amount: number, income = false) => ({
    ...envelope(`entry-${seq}`, seq),
    accountId: "chase",
    amount,
    amountUsd: amount,
    categoryId,
    currency: "USD",
    date: Date.parse(`${day}T12:00:00Z`),
    day: Date.parse(`${day}T00:00:00Z`),
    exchangeRate: null,
    income,
    note: "",
    onceRecurring: false,
    recurringCoefficient: 1,
    recurringEndDate: null,
    recurringType: 0,
});

const ledger = prepareLedger(
    {
        accounts: [
            { ...envelope("chase", 1), currency: "USD", initialBalance: 0, initialBalanceDate: 0, name: "Chase" },
        ],
        appMeta: [{ key: "timeZone", value: "UTC" }],
        budgetPlans: [],
        budgets: [],
        categories: [category("food"), category("rent"), category("travel"), category("salary", true)],
        exchangeRates: [],
        installmentAllocations: [],
        installmentPlans: [],
        installments: [],
        savingsGoals: [],
        transactionSplits: [],
        mainBudget: [],
        outsideMoves: [],
        outsidePayments: [],
        transactions: [
            entry(5, "2026-09-05", "travel", 40),
            entry(1, "2026-10-01", "rent", 70),
            entry(2, "2026-10-02", "food", 30),
            entry(3, "2026-10-08", "salary", 500, true),
            entry(4, "2026-10-20", "food", 900),
        ],
        transfers: [],
    } as unknown as LedgerBooks,
    NOW
);

describe("categorySpend", () => {
    it("counts only the picked categories up to today and shares them against all spending", () => {
        const food = categorySpend(ledger, period, SCOPE, ["food"]);

        expect(food).toMatchObject({ delta: null, prior: 0, share: 0.3, shareChange: 0.3, value: 30 });
    });

    it("compares against the same slice of the month before", () => {
        const travel = categorySpend(ledger, period, SCOPE, ["travel"]);

        expect(travel).toMatchObject({ delta: -1, prior: 40, share: 0, shareChange: -1, value: 0 });
    });
});

describe("spendSplit", () => {
    it("keeps the top categories and the rest summing to the period's total", () => {
        const split = spendSplit(ledger, period, SCOPE, [], 1);

        expect(split.slices.map((slice) => slice.id)).toStrictEqual(["rent"]);
        const [top] = split.slices;
        expect(top?.amount).toBe(70);
        expect(split.rest?.amount).toBe(30);
        expect((top?.amount ?? 0) + (split.rest?.amount ?? 0)).toBe(split.total);
        expect((top?.share ?? 0) + (split.rest?.share ?? 0)).toBeCloseTo(1);
    });
});

describe("everyDay", () => {
    it("averages over the days elapsed and leaves future entries out", () => {
        const days = everyDay(ledger, period, SCOPE, []);

        expect(days.average).toBe(10);
        expect(days.top).toMatchObject({ amount: 70, day: "2026-10-01", topId: "rent" });
        expect(days.runnerUp).toMatchObject({ amount: 30, day: "2026-10-02" });
        expect(days.cells).toHaveLength(31);
    });

    it("offsets a Thursday first by the week start the user set", () => {
        const lead = (firstWeekday: number) => everyDay({ ...ledger, firstWeekday }, period, SCOPE, []).lead;

        expect(lead(1)).toBe(4);
        expect(lead(2)).toBe(3);
    });

    it("skips the top day's repeats in a quarter, so rent each month is not its own runner up", () => {
        const books = {
            ...ledger.books,
            transactions: [
                entry(1, "2026-08-01", "rent", 70),
                entry(2, "2026-09-01", "rent", 70),
                entry(3, "2026-10-01", "rent", 70),
                entry(4, "2026-10-02", "food", 30),
            ],
        } as unknown as LedgerBooks;
        const days = everyDay(prepareLedger(books, NOW), periodOf("2026-10/quarter", 1), SCOPE, []);

        expect(days.top).toMatchObject({ amount: 70, day: "2026-08-01" });
        expect(days.runnerUp).toMatchObject({ amount: 30, day: "2026-10-02" });
    });
});

describe("budgetRows", () => {
    const standing = (spent: number, effectiveLimit: number): CategoryBudget => ({
        effectiveLimit,
        from: "2026-10-01",
        limit: effectiveLimit,
        overBudget: spent > effectiveLimit,
        period: "monthly",
        remaining: effectiveLimit - spent,
        runOut: null,
        spent,
        to: "2026-10-31",
    });
    const target = (id: string, topId = id) => ({ color: "#767676", id, name: id, topId });
    const flat = {
        budgetTargets: new Map(["rent", "food", "coffee", "gym"].map((id) => [id, target(id)])),
        currency: "USD",
    };

    it("counts a subcategory's spending once when its parent has a budget too", () => {
        const nested = {
            ...flat,
            budgetTargets: new Map([
                ["food", target("food")],
                ["costco", target("costco", "food")],
                ["rent", target("rent")],
            ]),
        };

        const { left, limit } = budgetRows(
            nested,
            new Map([
                ["food", standing(300, 400)],
                ["costco", standing(200, 150)],
                ["rent", standing(1000, 1000)],
            ])
        );

        expect({ left, limit }).toStrictEqual({ left: 100, limit: 1400 });
    });

    it("keeps a subcategory budget in the total when its parent has none", () => {
        const { left, limit } = budgetRows(
            {
                ...flat,
                budgetTargets: new Map([["costco", target("costco", "food")]]),
            },
            new Map([["costco", standing(200, 150)]])
        );

        expect({ left, limit }).toStrictEqual({ left: -50, limit: 150 });
    });
});

describe("setupState", () => {
    const account = {
        ...envelope("chase", 1),
        currency: "USD",
        initialBalance: 0,
        initialBalanceDate: 0,
        name: "Chase",
    };
    const budget = { ...envelope("limit", 1), categoryId: "food" };
    const setup = (accounts: unknown[], budgets: unknown[], entries: number) =>
        setupState(
            prepareLedger(
                {
                    ...ledger.books,
                    accounts,
                    budgets,
                    transactions: Array.from({ length: entries }, (_, index) =>
                        entry(index + 1, "2026-10-02", "food", 10)
                    ),
                } as unknown as LedgerBooks,
                NOW
            )
        );

    it("ends once all three are done, or once the ledger is in real use without them", () => {
        expect(setup([account], [budget], 1)).toBeNull();
        expect(setup([], [], 6)).toBeNull();
        expect(setup([account], [], 6)).toBeNull();
    });
});

describe("rangeBudgets", () => {
    const books = {
        ...ledger.books,
        budgets: [
            {
                ...envelope("food-limit", 1),
                amount: 100,
                amountUsd: 100,
                categoryId: "food",
                currency: "USD",
                dateCreated: 0,
                green: false,
                name: null,
                rollover: false,
                startDate: Date.parse("2026-08-01T00:00:00Z"),
                type: BUDGET_TYPE.month,
            },
        ],
        transactions: [
            entry(1, "2026-08-10", "food", 50),
            entry(2, "2026-09-10", "food", 120),
            entry(3, "2026-10-02", "food", 30),
        ],
    } as unknown as LedgerBooks;
    const food = (key: string) => rangeBudgets(prepareLedger(books, NOW), periodOf(key, 1)).get("food");

    it("sums each month's limit and spending, so one bad month does not flag the quarter", () => {
        expect(food("2026-10/quarter")).toMatchObject({ limit: 300, overBudget: false, remaining: 100, spent: 200 });
    });

    it("leaves months that have not started out of the limit", () => {
        expect(food("2026-12/quarter")).toMatchObject({ limit: 100, spent: 30 });
    });

    it("reads every budget month a custom range touches up to the range end, so limit and spending cover the same days", () => {
        expect(food("2026-08-15..2026-09-12")).toMatchObject({ limit: 200, spent: 170 });
        expect(food("2026-08-15..2026-09-09")).toMatchObject({ limit: 200, spent: 50 });
    });
});
