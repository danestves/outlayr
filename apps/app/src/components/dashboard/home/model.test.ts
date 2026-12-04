import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "@/lib/ledger-books";

import type { CategoryBudget } from "../../../lib/dashboard-series";
import { prepareLedger } from "../../../lib/dashboard-series-ledger";
import { periodOf } from "../../../lib/dashboard-series-period";
import {
    budgetRows,
    categoryChoices,
    categorySpend,
    everyDay,
    rangeBudgets,
    setupState,
    snapWhatIf,
    sparks,
    spendSplit,
    wholePercents,
    whatIfStep,
} from "./model";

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

describe("sparks", () => {
    it("leaves the unfinished month out of the flows but keeps today's balance", () => {
        const lines = sparks(ledger, period, SCOPE);
        expect(lines.spent).toHaveLength(11);
        expect(lines.spent.at(-1)).toBe(40);
        expect(lines.kept.at(-1)).toBe(-40);
        expect(lines.netWorth).toHaveLength(12);
        expect(lines.netWorth.at(-1)).toBe(360);
    });

    it("draws every month of a finished period", () => {
        const september = { days: 30, from: "2026-09-01", key: "2026-09", to: "2026-09-30" };
        const lines = sparks(ledger, september, SCOPE);
        expect(lines.spent).toHaveLength(12);
        expect(lines.spent.at(-1)).toBe(40);
    });
});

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

describe("wholePercents", () => {
    it("adds up to 100 when every share rounds the same way", () => {
        expect(wholePercents([1, 1, 1])).toStrictEqual([34, 33, 33]);
        expect(wholePercents([1, 1, 1, 1, 1, 1, 1]).reduce((sum, each) => sum + each, 0)).toBe(100);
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

    it("counts the picked categories only", () => {
        const split = spendSplit(ledger, period, SCOPE, ["food"], 3);

        expect(split.total).toBe(30);
        expect(split.slices.map((slice) => slice.id)).toStrictEqual(["food"]);
        expect(split.rest).toBeNull();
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

    it("measures up to today, so a day still to come never reads as nothing spent", () => {
        const { measured } = everyDay(ledger, period, SCOPE, []);

        expect(measured).toHaveLength(10);
        expect(measured.at(-1)?.day).toBe("2026-10-10");
    });

    it("offsets a Thursday first by the week start the user set", () => {
        const lead = (firstWeekday: number) => everyDay({ ...ledger, firstWeekday }, period, SCOPE, []).lead;

        expect(lead(1)).toBe(4);
        expect(lead(2)).toBe(3);
    });

    it("narrows to the picked categories", () => {
        const days = everyDay(ledger, period, SCOPE, ["food"]);

        expect(days.average).toBe(3);
        expect(days.top?.day).toBe("2026-10-02");
        expect(days.runnerUp).toBeNull();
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

    it("orders by spending, then the larger limit, whether or not a budget is over", () => {
        const { rows } = budgetRows(
            flat,
            new Map([
                ["coffee", standing(90, 60)],
                ["gym", standing(90, 200)],
                ["food", standing(500, 400)],
                ["rent", standing(1800, 1800)],
            ])
        );

        expect(rows.map((row) => row.category.id)).toStrictEqual(["rent", "food", "gym", "coffee"]);
    });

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

describe("categoryChoices", () => {
    const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

    it("offers only categories with spending and never income", () => {
        const choices = categoryChoices(ledger, period, SCOPE, []);

        expect([...ids(choices.recent), ...ids(choices.all)].toSorted()).toStrictEqual(["food", "rent"]);
    });

    it("leaves recent categories with nothing spent this period out of the list", () => {
        const september = { days: 30, from: "2026-09-01", key: "2026-09", to: "2026-09-30" };
        const choices = categoryChoices(ledger, september, SCOPE, []);

        expect([...ids(choices.recent), ...ids(choices.all)]).toStrictEqual(["travel"]);
    });

    it("pins what is picked even with nothing spent this period", () => {
        const { recent } = categoryChoices(ledger, period, SCOPE, ["travel"]);

        expect(ids(recent)[0]).toBe("travel");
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

    it("walks account, entry, budget and asks for the account even when an entry came first", () => {
        expect(setup([], [], 0)?.step).toBe("account");
        expect(setup([account], [], 0)?.step).toBe("entry");
        expect(setup([account], [], 1)).toMatchObject({ firstSpendTopId: "food", spent: 10, step: "budget" });
        expect(setup([], [], 1)).toMatchObject({ done: { account: false, entry: true }, step: "account" });
    });

    it("ends once all three are done, or once the ledger is in real use without them", () => {
        expect(setup([account], [budget], 1)).toBeNull();
        expect(setup([], [], 6)).toBeNull();
        expect(setup([account], [], 6)).toBeNull();
    });
});

describe("what-if amounts", () => {
    it("picks a round step that scales with income", () => {
        expect(whatIfStep(4855.21)).toBe(20);
        expect(whatIfStep(4_000_000)).toBe(10_000);
        expect(whatIfStep(120)).toBe(0.5);
    });

    it("never steps below a cent or divides by nothing", () => {
        expect(whatIfStep(3)).toBe(0.01);
        expect(whatIfStep(0)).toBe(0.01);
    });

    it("snaps a keyboard move that started off the grid", () => {
        expect(snapWhatIf(3661, 20, 4855.21)).toBe(3660);
        expect(snapWhatIf(3621, 20, 4855.21)).toBe(3620);
    });

    it("reaches both ends exactly, so End means all of income", () => {
        expect(snapWhatIf(4855.21, 20, 4855.21)).toBe(4855.21);
        expect(snapWhatIf(4850, 20, 4855.21)).toBe(4855.21);
        expect(snapWhatIf(0, 20, 4855.21)).toBe(0);
    });

    it("keeps cents clean on small steps", () => {
        expect(snapWhatIf(0.30000000000000004, 0.1, 10)).toBe(0.3);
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
