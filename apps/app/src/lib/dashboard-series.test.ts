import type { Doc, TableNames } from "@outlayr/backend/convex/_generated/dataModel";
import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import { accountBalances, ledgerGlance, ledgerOverview } from "@outlayr/money/ledger-view";
import type { LedgerOpening } from "@outlayr/money/ledger-view";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { describe, expect, it } from "vite-plus/test";

import { accountEntries, rangeDays, spentByCategory } from "../components/dashboard/accounts/model";
import { everyDay } from "../components/dashboard/home/model";
import { heatOf } from "../components/dashboard/insights/breakdown/model";
import { categoryBudget, categoryBudgets, categoryDetail, kpis, spendSeries } from "./dashboard-series";
import { cashFlow, categorySpend, monthlyTotals, netWorthHistory } from "./dashboard-series-insights";
import { endOfDay, prepareLedger } from "./dashboard-series-ledger";
import type { Ledger } from "./dashboard-series-ledger";
import { netWorthPoints } from "./dashboard-series-net-worth";
import { periodOf } from "./dashboard-series-period";
import type { LedgerBooks } from "./ledger-books";

const at = (iso: string) => Date.parse(iso);
const NOW = at("2026-10-20T15:00:00Z");
const ALL = { accounts: [] } as const;
const ALL_CATEGORIES = { ...ALL, category: null } as const;

let sequence = 0;
const envelope = (localId: string) => {
    sequence += 1;
    return { deletedAt: null, deviceId: "device", localId, seq: sequence, updatedAt: 0, userId: "owner" };
};
const docOf = <Table extends TableNames>(row: Omit<Doc<Table>, "_creationTime" | "_id">) =>
    ({ _creationTime: 0, _id: `doc-${(sequence += 1)}`, ...row }) as unknown as Doc<Table>;

const category = (
    localId: string,
    fields: { color: string | null; income?: boolean; name: string; parentId?: string }
) =>
    docOf<"categories">({
        ...envelope(localId),
        dateCreated: 0,
        emoji: null,
        icon: null,
        income: false,
        parentId: null,
        sortOrder: 0,
        ...fields,
    });

const account = (localId: string, name: string, fields: Partial<Doc<"accounts">> = {}) =>
    docOf<"accounts">({
        ...envelope(localId),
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
        name,
        sortOrder: 0,
        ...fields,
    });

interface EntryFields {
    accountId?: string;
    amountUsd?: number | null;
    categoryId?: string | null;
    currency?: string;
    deletedAt?: number | null;
    income?: boolean;
    note?: string;
}

const entry = (localId: string, iso: string, amount: number, fields: EntryFields = {}) =>
    docOf<"transactions">({
        ...envelope(localId),
        accountId: "chase",
        amount,
        amountUsd: amount,
        categoryId: null,
        currency: "USD",
        customColor: null,
        date: at(iso),
        day: at(iso),
        details: null,
        emoji: null,
        exchangeRate: null,
        exchangeRateType: null,
        icon: null,
        imageColor: null,
        imageKey: null,
        income: false,
        month: 0,
        note: "",
        onceRecurring: false,
        recurringCoefficient: 1,
        recurringEndDate: null,
        recurringType: RECURRING_TYPE.none,
        ...fields,
    });

const transfer = (localId: string, iso: string, amount: number) =>
    docOf<"transfers">({
        ...envelope(localId),
        date: at(iso),
        dateCreated: 0,
        day: at(iso),
        exchangeRate: null,
        exchangeRateType: null,
        fromAccountId: "chase",
        fromAmount: amount,
        fromAmountUsd: amount,
        fromCurrency: "USD",
        month: 0,
        note: "",
        toAccountId: "cash",
        toAmount: amount,
        toAmountUsd: amount,
        toCurrency: "USD",
    });

const part = (transactionId: string, categoryId: string, amount: number, sortOrder = 0) =>
    docOf<"transactionSplits">({
        ...envelope(`part-${transactionId}-${sortOrder}`),
        amount,
        categoryId,
        sortOrder,
        transactionId,
    });

const budget = (categoryId: string, limit: number) =>
    docOf<"budgets">({
        ...envelope(`budget-${categoryId}`),
        amount: limit,
        amountUsd: limit,
        categoryId,
        currency: "USD",
        dateCreated: 0,
        green: false,
        name: null,
        rollover: false,
        startDate: at("2026-10-01T04:00:00Z"),
        type: BUDGET_TYPE.month,
    });

const NO_BOOKS: LedgerBooks = {
    accounts: [],
    appMeta: [],
    budgetPlans: [],
    budgets: [],
    categories: [],
    exchangeRates: [],
    installmentAllocations: [],
    installmentPlans: [],
    installments: [],
    mainBudget: [],
    outsideMoves: [],
    outsidePayments: [],
    savingsGoals: [],
    transactionSplits: [],
    transactions: [],
    transfers: [],
};

const caracas = [{ key: "timeZone", value: "America/Caracas" }];

const books = (fields: Partial<LedgerBooks> = {}): LedgerBooks => ({
    ...NO_BOOKS,
    accounts: [account("chase", "Chase"), account("cash", "Cash")],
    appMeta: caracas,
    categories: [
        category("rent", { color: "#e2643f", name: "Rent" }),
        category("groceries", { color: "#4f9d69", name: "Groceries" }),
        category("costco", { color: null, name: "Costco", parentId: "groceries" }),
        category("paycheck", { color: "#3a9bb5", income: true, name: "Paycheck" }),
        category("refund", { color: "#b58a3a", income: true, name: "Refund" }),
    ],
    ...fields,
});

const october = () =>
    books({
        budgets: [budget("groceries", 150)],
        transactions: [
            entry("jun", "2026-06-20T16:00:00Z", 5, { categoryId: "rent" }),
            entry("jul", "2026-07-05T16:00:00Z", 100, { categoryId: "groceries" }),
            entry("aug", "2026-08-05T16:00:00Z", 200, { categoryId: "groceries" }),
            entry("sep", "2026-09-05T16:00:00Z", 300, { categoryId: "groceries" }),
            entry("sep-rent", "2026-09-01T16:00:00Z", 1850, { categoryId: "rent" }),
            entry("rent", "2026-10-01T16:00:00Z", 1850, { categoryId: "rent" }),
            entry("pay", "2026-10-01T16:00:00Z", 3000, { categoryId: "paycheck", income: true }),
            entry("costco", "2026-10-03T16:00:00Z", 100, { categoryId: "costco", note: "Costco" }),
            entry("costco-cash", "2026-10-05T16:00:00Z", 40, {
                accountId: "cash",
                categoryId: "groceries",
                note: "Costco ",
            }),
            entry("refund", "2026-10-08T16:00:00Z", 25, { categoryId: "refund", income: true }),
            entry("loose", "2026-10-09T16:00:00Z", 10),
            entry("euro", "2026-10-10T16:00:00Z", 50, {
                amountUsd: 54,
                categoryId: "groceries",
                currency: "EUR",
                note: "Whole Foods",
            }),
            entry("deleted", "2026-10-06T16:00:00Z", 999, { categoryId: "rent", deletedAt: 1 }),
            entry("future", "2026-10-25T16:00:00Z", 777, { categoryId: "rent" }),
        ],
        transfers: [transfer("move", "2026-10-12T16:00:00Z", 200)],
    });

const oct = periodOf("2026-10", 1);

describe("the numbers agree with the ledger overview", () => {
    const ledger = prepareLedger(october(), NOW);
    const { summary } = ledgerOverview(october(), NOW);

    it("totals spending and income the way the Log does", () => {
        const { income, spent } = kpis(ledger, oct, ALL);

        expect(spent.value).toBe(summary.spent);
        expect(income.value).toBe(summary.income);
        expect([spent.value, income.value]).toStrictEqual([2054, 3025]);
    });

    it("breaks spending into the same categories, subcategories under their parent", () => {
        const shown = categorySpend(ledger, oct, ALL).map(({ label, value }) => ({ amount: value, category: label }));

        expect(shown).toStrictEqual(summary.spentByCategory);
    });

    it("reads a budget the way the budget list does and finds the day it ran out", () => {
        const [standing] = ledgerOverview(october(), NOW).budgets.categories;
        const groceries = categoryBudget(ledger, "groceries", oct);

        expect(groceries).toMatchObject({
            effectiveLimit: standing?.effectiveLimit,
            overBudget: true,
            remaining: standing?.remaining,
            runOut: { day: "2026-10-10", daysEarly: 21 },
            spent: standing?.spent,
        });
    });
});

describe("what counts", () => {
    it("limits every figure to the chosen accounts", () => {
        const ledger = prepareLedger(october(), NOW);

        expect(kpis(ledger, oct, { accounts: ["cash"] }).spent.value).toBe(40);
        expect(spendSeries(ledger, oct, { accounts: ["cash"], category: null }).spent).toBe(40);
    });

    it("converts into the ledger currency at the entry's day", () => {
        const eur = books({
            appMeta: [...caracas, { key: "currency", value: "EUR" }],
            exchangeRates: [
                docOf<"exchangeRates">({
                    date: "2026-10-01",
                    fetchedAt: 0,
                    quote: "EUR",
                    rate: 0.9,
                    rateType: "official",
                    source: "openexchangerates",
                }),
            ],
            transactions: [entry("coffee", "2026-10-02T16:00:00Z", 100)],
        });

        expect(kpis(prepareLedger(eur, NOW), oct, ALL).spent.value).toBe(90);
    });
});

describe("budgets on any category", () => {
    const ledger = prepareLedger(
        books({
            budgets: [budget("costco", 50), budget("rent", 2000)],
            transactions: [entry("a", "2026-10-03T16:00:00Z", 80, { categoryId: "costco" })],
        }),
        NOW
    );

    it("reads a subcategory's budget from its own spending and a budget with no spending", () => {
        const standings = categoryBudgets(ledger, oct);

        expect(standings.get("costco")).toMatchObject({ overBudget: true, spent: 80 });
        expect(standings.get("rent")).toMatchObject({ overBudget: false, spent: 0 });
    });
});

describe("an account opened partway through the history", () => {
    const opened = prepareLedger(
        books({
            accounts: [
                account("chase", "Chase"),
                account("new", "New", { initialBalance: 10_000, initialBalanceDate: at("2026-09-15T16:00:00Z") }),
                account("zero", "Zero", { initialBalanceDate: at("2026-09-20T16:00:00Z") }),
            ],
            transactions: [entry("early", "2026-08-10T16:00:00Z", 500, { accountId: "zero", income: true })],
        }),
        NOW
    );
    const worth = (key: string) => netWorthHistory(opened, oct, ALL).find((row) => row.key === key)?.netWorth;

    it("joins net worth on the day it opened, and an account without a balance counts from its first entry", () => {
        expect([worth("2026-07"), worth("2026-08"), worth("2026-09")]).toStrictEqual([0, 500, 10_500]);
    });

    it("counts every account today, so the figure matches the accounts list", () => {
        expect(worth("2026-10")).toBe(10_500);
        expect(kpis(opened, oct, ALL).netWorth.value).toBe(10_500);
    });

    it("starts the accounts page's All range at that first entry", () => {
        const zero = prepareLedger(
            books({
                accounts: [account("zero", "Zero", { initialBalanceDate: at("2026-09-20T16:00:00Z") })],
                transactions: [entry("early", "2026-08-10T16:00:00Z", 500, { accountId: "zero", income: true })],
            }),
            NOW
        );
        expect(rangeDays(zero, "all")[0]).toBe("2026-08-31");
    });

    it("starts a month's change from the accounts that existed before it", () => {
        expect(kpis(opened, periodOf("2026-09", 1), ALL).netWorth).toMatchObject({ prior: 500, value: 10_500 });
    });
});

describe("net worth history labels", () => {
    it("names each point by the period it closes, as the monthly bars do when the month starts on the 25th", () => {
        const payday = prepareLedger(books({ appMeta: [...caracas, { key: "firstDayOfMonth", value: "25" }] }), NOW);
        const history = netWorthHistory(payday, periodOf("2026-09", 25), ALL);

        expect(history.slice(-2).map(({ date, key }) => [date, key])).toStrictEqual([
            ["2026-09-24", "2026-08"],
            ["2026-10-20", "2026-09"],
        ]);
    });
});

describe("deleted categories", () => {
    const filed = (deleted: string) =>
        prepareLedger(
            books({
                categories: [
                    category("groceries", { color: "#4f9d69", name: "Groceries" }),
                    category("costco", { color: null, name: "Costco", parentId: "groceries" }),
                    category("rent", { color: "#e2643f", name: "Rent" }),
                ].map((row) => (row.localId === deleted ? { ...row, deletedAt: 1 } : row)),
                transactions: [
                    entry("a", "2026-10-03T16:00:00Z", 100, { categoryId: "costco" }),
                    entry("b", "2026-10-04T16:00:00Z", 30, { categoryId: "rent" }),
                ],
            }),
            NOW
        );
    const labels = (deleted: string) =>
        categorySpend(filed(deleted), oct, ALL).map(({ label, value }) => [label, value]);

    it("reads entries of a deleted category, and subcategories of a deleted parent, as uncategorized", () => {
        expect(labels("rent")).toStrictEqual([
            ["Groceries", 100],
            ["Uncategorized", 30],
        ]);
        expect(labels("groceries")).toStrictEqual([
            ["Uncategorized", 100],
            ["Rent", 30],
        ]);
    });

    it("opens a budget on a subcategory of a deleted parent where its entries are", () => {
        const ledger = prepareLedger(
            books({
                budgets: [budget("costco", 50)],
                categories: [
                    { ...category("groceries", { color: "#4f9d69", name: "Groceries" }), deletedAt: 1 },
                    category("costco", { color: null, name: "Costco", parentId: "groceries" }),
                ],
                transactions: [entry("a", "2026-10-03T16:00:00Z", 100, { categoryId: "costco" })],
            }),
            NOW
        );

        expect(ledger.budgetTargets.get("costco")?.topId).toBe(ledger.rows[0]?.topId);
    });
});

describe("days and months", () => {
    const lateOctober = at("2026-11-02T15:00:00Z");
    const night = books({ transactions: [entry("late", "2026-11-01T02:00:00Z", 30)] });

    it("puts a late evening in the ledger's zone on its own day, not the next UTC day", () => {
        const ledger = prepareLedger(night, lateOctober);

        expect(kpis(ledger, oct, ALL).spent.value).toBe(30);
        expect(kpis(ledger, periodOf("2026-11", 1), ALL).spent.value).toBe(0);
    });

    it("starts the month on the first day the ledger sets", () => {
        const payday = books({
            appMeta: [...caracas, { key: "firstDayOfMonth", value: "15" }],
            transactions: [entry("before", "2026-10-15T03:00:00Z", 20), entry("on", "2026-10-15T12:00:00Z", 7)],
        });
        const ledger = prepareLedger(payday, lateOctober);

        expect(kpis(ledger, periodOf("2026-09", 15), ALL).spent.value).toBe(20);
        expect(kpis(ledger, periodOf("2026-10", 15), ALL).spent.value).toBe(7);
    });

    it("compares a running month with the same days of the one before", () => {
        const { spent } = kpis(prepareLedger(october(), NOW), oct, ALL);

        expect(spent.prior).toBe(1850 + 300);
        const earlier = prepareLedger(
            books({ transactions: [entry("a", "2026-09-05T16:00:00Z", 100), entry("b", "2026-09-25T16:00:00Z", 900)] }),
            NOW
        );
        expect(kpis(earlier, oct, ALL).spent.prior).toBe(100);
    });
});

describe("a month without income", () => {
    const september = periodOf("2026-09", 1);
    const ledger = prepareLedger(october(), NOW);

    it("draws the whole outflow from savings and keeps nothing", () => {
        const flow = cashFlow(ledger, september, ALL);

        expect(flow.income).toBe(0);
        expect(flow.links.find((link) => link.source === "savings")?.value).toBe(2150);
        expect(flow.nodes.some((node) => node.id === "kept")).toBe(false);
    });

    it("reports no change in income and a negative kept", () => {
        const { income, kept } = kpis(ledger, september, ALL);

        expect([income.value, income.delta, kept.value, kept.share]).toStrictEqual([0, null, -2150, null]);
    });
});

describe("monthly totals for one account", () => {
    it("starts at that account's first entry, not the ledger's", () => {
        const ledger = prepareLedger(
            books({
                accounts: [account("chase", "Chase"), account("cash", "Cash")],
                transactions: [
                    entry("old", "2026-01-10T16:00:00Z", 50, { accountId: "chase" }),
                    entry("new", "2026-09-10T16:00:00Z", 900, { accountId: "cash" }),
                ],
            }),
            NOW
        );

        expect(monthlyTotals(ledger, oct, { accounts: ["cash"] }).map((month) => month.key)).toStrictEqual([
            "2026-09",
            "2026-10",
        ]);
    });
});

describe("an empty ledger", () => {
    const ledger = prepareLedger(NO_BOOKS, NOW);

    it("reads as zeros and empty lists, never throwing", () => {
        const { income, kept, netWorth, spent } = kpis(ledger, oct, ALL);

        expect([income.value, kept.value, netWorth.value, spent.value]).toStrictEqual([0, 0, 0, 0]);
        expect(spendSeries(ledger, oct, ALL_CATEGORIES).categories).toStrictEqual([]);
        expect(categorySpend(ledger, oct, ALL)).toStrictEqual([]);
        expect(cashFlow(ledger, oct, ALL).links).toStrictEqual([]);
        expect(monthlyTotals(ledger, oct, ALL)).toStrictEqual([{ ended: false, income: 0, key: "2026-10", spent: 0 }]);
        expect(netWorthHistory(ledger, oct, ALL)).toHaveLength(12);
        expect(categoryDetail(ledger, "groceries", oct, ALL).average).toBeNull();
    });
});

describe("category detail", () => {
    const detail = categoryDetail(prepareLedger(october(), NOW), "groceries", oct, ALL);

    it("merges a merchant's spellings and ranks merchants by amount", () => {
        expect(detail.merchants.map(({ amount, count, name }) => ({ amount, count, name }))).toStrictEqual([
            { amount: 140, count: 2, name: "Costco" },
            { amount: 54, count: 1, name: "Whole Foods" },
        ]);
    });

    it("finds the peak day and the shares by account", () => {
        expect(detail.peak).toStrictEqual({ amount: 100, date: "2026-10-03" });
        expect(detail.byAccount.map(({ id, share }) => [id, Math.round(share * 100)])).toStrictEqual([
            ["chase", 79],
            ["cash", 21],
        ]);
    });

    it("sets this month against the mean of the three before it", () => {
        expect(detail.months.map(({ amount }) => amount)).toStrictEqual([100, 200, 300, 194]);
        expect([detail.average, detail.versus]).toStrictEqual([200, -6]);
    });

    it("gives no average until the three months before lie inside the history", () => {
        const recent = prepareLedger(
            books({ transactions: [entry("only", "2026-09-05T16:00:00Z", 300, { categoryId: "groceries" })] }),
            NOW
        );

        expect(categoryDetail(recent, "groceries", oct, ALL).average).toBeNull();
    });
});

describe("net worth over time", () => {
    const rate = (quote: string, date: string, value: number) =>
        docOf<"exchangeRates">({
            date,
            fetchedAt: 0,
            quote,
            rate: value,
            rateType: "official",
            source: "openexchangerates",
        });
    const replayed = (ledger: Ledger, accounts: readonly string[], instant: number) =>
        accountBalances(
            accounts.length === 0
                ? ledger.books
                : { ...ledger.books, accounts: ledger.books.accounts.filter((row) => accounts.includes(row.localId)) },
            ledger.currency,
            ledger.rates,
            { now: instant, offsetAt: ledger.offsetAt }
        );
    it("keeps a row with no currency apart from one with an empty code", () => {
        const on = "2026-10-03T16:00:00Z";
        const ledger = prepareLedger(
            books({
                transactions: [
                    { ...entry("none", on, 10, { accountId: "chase" }), currency: null },
                    { ...entry("empty", on, 7, { accountId: "chase" }), currency: "" },
                ],
            }),
            NOW
        );
        const [point] = netWorthPoints(ledger, { accounts: [] }, [NOW]);

        expect(point?.net).toBe(replayed(ledger, [], NOW).net);
    });

    it("counts a person who owes you in own but not in what the accounts hold", () => {
        const ledger = prepareLedger(
            books({
                accounts: [
                    account("chase", "Chase", { initialBalance: 100 }),
                    account("ana", "Ana", { initialBalance: 50, kind: "person" }),
                ],
            }),
            NOW
        );

        const [point] = netWorthPoints(ledger, ALL, [NOW]);

        expect([point?.own, point?.held]).toStrictEqual([150, 100]);
    });

    const newYork = [{ key: "timeZone", value: "America/New_York" }];
    const world = (currency: string) =>
        books({
            accounts: [
                account("chase", "Chase", { initialBalance: 1200.5, sortOrder: 0 }),
                account("euro", "Euro", { currency: "EUR", initialBalance: 800, sortOrder: 1 }),
                account("card", "Card", { initialBalance: -150, sortOrder: 2 }),
            ],
            appMeta: [...newYork, { key: "currency", value: currency }],
            exchangeRates: [
                rate("EUR", "2026-01-01", 0.9),
                rate("EUR", "2026-06-01", 0.95),
                rate("EUR", "2026-10-15", 0.88),
                rate("MXN", "2026-01-01", 18),
            ],
            installmentAllocations: [],
            installmentPlans: [
                docOf<"installmentPlans">({
                    ...envelope("plan"),
                    accountId: "card",
                    dateCreated: 0,
                    transactionId: "t",
                }),
            ],
            outsideMoves: [
                docOf<"outsideMoves">({
                    ...envelope("move"),
                    accountId: "euro",
                    amount: 40.25,
                    amountUsd: 44,
                    date: at("2026-11-01T05:30:00Z"),
                    note: "",
                }),
            ],
            outsidePayments: [
                docOf<"outsidePayments">({
                    ...envelope("paid"),
                    amount: 33.33,
                    amountUsd: 33.33,
                    date: at("2026-03-08T07:00:00Z"),
                    planId: "plan",
                }),
            ],
            transactions: [
                entry("a", "2026-03-08T06:59:00Z", 19.99, { accountId: "chase" }),
                entry("b", "2026-03-08T07:00:00Z", 1500, { accountId: "chase", income: true }),
                entry("c", "2026-03-09T03:59:59Z", 7.1, { accountId: "euro", amountUsd: 7.9, currency: "EUR" }),
                entry("d", "2026-03-09T04:00:00Z", 12.34, { accountId: "card" }),
                entry("e", "2026-10-31T23:00:00Z", 64.2, { accountId: "euro", amountUsd: 71, currency: "EUR" }),
                entry("f", "2026-11-01T05:30:00Z", 410, { accountId: "chase", amountUsd: 22, currency: "MXN" }),
                entry("g", "2026-11-01T06:30:00Z", 88.88, { accountId: "chase", income: true }),
                entry("h", "2026-11-02T04:59:59Z", 3.5, { accountId: "chase", amountUsd: null, currency: "MXN" }),
                entry("i", "2026-11-02T05:00:00Z", 45, {
                    accountId: "euro",
                    amountUsd: 49,
                    currency: "EUR",
                    income: true,
                }),
                ...[0, 1, 2, 3, 4].map((minute) =>
                    entry(`cent-${minute}`, `2026-10-20T10:0${minute}:00Z`, 0.01, {
                        accountId: "euro",
                        amountUsd: 0.01,
                    })
                ),
                entry("gone", "2026-11-01T12:00:00Z", 999, { accountId: "chase", deletedAt: 1 }),
                entry("loose", "2026-11-01T12:00:00Z", 10, { accountId: undefined }),
            ],
            transfers: [
                {
                    ...transfer("swap", "2026-03-08T07:00:00Z", 100),
                    fromAccountId: "chase",
                    toAccountId: "euro",
                    toAmount: 91,
                    toAmountUsd: 100,
                    toCurrency: "EUR",
                },
                { ...transfer("pay-card", "2026-11-01T06:00:00Z", 60.6), fromAccountId: "chase", toAccountId: "card" },
            ],
        });
    const days = ["2026-03-07", "2026-03-08", "2026-03-09", "2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03"];
    const instantsOf = (ledger: Ledger) => [
        ...days.map((day) => endOfDay(ledger, day)),
        ledger.now,
        endOfDay(ledger, days[0] ?? "") - 1,
    ];

    it.each([
        { accounts: [], currency: "USD" },
        { accounts: [], currency: "EUR" },
        { accounts: ["chase", "euro"], currency: "USD" },
        { accounts: ["card"], currency: "EUR" },
    ])(
        "matches replaying the balances at each date, in $currency for $accounts across both DST changes",
        ({ accounts, currency }) => {
            const ledger = prepareLedger(world(currency), NOW);
            const instants = instantsOf(ledger).toReversed();

            const points = netWorthPoints(ledger, { accounts }, instants);

            expect(points.map((point) => point.net)).toStrictEqual(
                instants.map((instant) => replayed(ledger, accounts, instant).net)
            );
            expect(points.map((point) => point.accounts.map((each) => each.balance))).toStrictEqual(
                instants.map((instant) =>
                    replayed(ledger, accounts, instant).accounts.map((each) => each.balanceInMainCurrency)
                )
            );
        }
    );
});

describe("a transfer between currencies on an account's entries", () => {
    it("books each leg at its own frozen value", () => {
        const ledger = prepareLedger(
            books({
                accounts: [account("chase", "Chase"), account("cash", "Cash", { currency: "EUR" })],
                transfers: [
                    {
                        ...transfer("t", "2026-10-10T16:00:00Z", 100),
                        toAmount: 90,
                        toAmountUsd: 98,
                        toCurrency: "EUR",
                    },
                ],
            }),
            NOW
        );
        const main = (id: string) => accountEntries(ledger, id, "2026-10-01", "2026-10-31")[0]?.main;
        expect([main("chase"), main("cash")]).toStrictEqual([-100, 98]);
    });
});

describe("spentByCategory", () => {
    it("adds an account's spending in its own currency", () => {
        const ledger = prepareLedger(
            books({
                accounts: [account("euro", "Euro", { currency: "EUR" })],
                categories: [category("food", { color: null, name: "Food" })],
                transactions: [
                    entry("e", "2026-10-10T16:00:00Z", 90, {
                        accountId: "euro",
                        amountUsd: 98,
                        categoryId: "food",
                        currency: "EUR",
                    }),
                ],
            }),
            NOW
        );
        expect(spentByCategory(ledger, "euro", "2026-10-01", "2026-10-31").map((share) => share.value)).toStrictEqual([
            90,
        ]);
    });

    it("rolls subcategories up to their parent, split or not", () => {
        const ledger = prepareLedger(
            books({
                accounts: [account("cash", "Cash")],
                categories: [
                    category("food", { color: null, name: "Food" }),
                    category("market", { color: null, name: "Market", parentId: "food" }),
                    category("home", { color: null, name: "Home" }),
                ],
                transactionSplits: [part("run", "market", 70, 0), part("run", "home", 30, 1)],
                transactions: [
                    entry("run", "2026-10-04T16:00:00Z", 100, { accountId: "cash", categoryId: "home" }),
                    entry("fruit", "2026-10-05T16:00:00Z", 5, { accountId: "cash", categoryId: "market" }),
                ],
            }),
            NOW
        );
        expect(
            spentByCategory(ledger, "cash", "2026-10-01", "2026-10-31").map(({ id, value }) => [id, value])
        ).toStrictEqual([
            ["food", 75],
            ["home", 30],
        ]);
    });
});

describe("an entry split across categories", () => {
    const split = (parts: readonly (readonly [string, number])[]) =>
        prepareLedger(
            books({
                categories: [
                    category("groceries", { color: null, name: "Groceries" }),
                    category("home", { color: null, name: "Home" }),
                ],
                transactionSplits: parts.map(([categoryId, amount], index) => part("run", categoryId, amount, index)),
                transactions: [entry("run", "2026-10-04T16:00:00Z", 100, { categoryId: "groceries" })],
            }),
            NOW
        );

    it("counts each part under its own category and the whole entry everywhere else", () => {
        const ledger = split([
            ["groceries", 70],
            ["home", 30],
        ]);

        expect(kpis(ledger, oct, ALL).spent.value).toBe(100);
        expect(categorySpend(ledger, oct, ALL).map(({ label, value }) => [label, value])).toStrictEqual([
            ["Groceries", 70],
            ["Home", 30],
        ]);
        const day = everyDay(ledger, oct, ALL, []).cells.find((cell) => cell.day === "2026-10-04");
        expect(day?.amount).toBe(100);
    });

    it("gives a category's merchants only the part filed under it", () => {
        const ledger = split([
            ["groceries", 70],
            ["home", 30],
        ]);
        const matrix = heatOf(ledger, ALL, oct, { category: "home", dimension: "merchant", metric: "spent" });

        expect(matrix.rows.map((row) => row.values.at(-1))).toStrictEqual([30]);
    });

    it("lists a category's entry once and its parts still add up to the figure", () => {
        const ledger = prepareLedger(
            books({
                categories: [
                    category("groceries", { color: null, name: "Groceries" }),
                    category("costco", { color: null, name: "Costco", parentId: "groceries" }),
                    category("market", { color: null, name: "Market", parentId: "groceries" }),
                ],
                transactionSplits: [part("run", "costco", 70, 0), part("run", "market", 30, 1)],
                transactions: [entry("run", "2026-10-04T16:00:00Z", 100, { categoryId: "costco" })],
            }),
            NOW
        );
        const detail = categoryDetail(ledger, "groceries", oct, ALL);

        expect(detail.spent).toBe(100);
        expect(detail.count).toBe(1);
        expect(detail.merchants).toStrictEqual([{ amount: 100, count: 1, name: "Groceries", share: 1 }]);
    });
});

describe("a ledger rebuilt after one table changes", () => {
    const eurRate = (date: string, value: number) =>
        docOf<"exchangeRates">({
            date,
            fetchedAt: 0,
            quote: "EUR",
            rate: value,
            rateType: "official",
            source: "openexchangerates",
        });
    const outsidePayment = (amount: number) =>
        docOf<"outsidePayments">({
            ...envelope("paid"),
            amount,
            amountUsd: amount,
            date: at("2026-10-04T16:00:00Z"),
            planId: "plan",
        });
    const base = (): LedgerBooks => ({
        ...october(),
        appMeta: [...caracas, { key: "currency", value: "EUR" }],
        exchangeRates: [eurRate("2026-01-01", 0.9)],
        installmentPlans: [
            docOf<"installmentPlans">({
                ...envelope("plan"),
                accountId: "chase",
                dateCreated: 0,
                transactionId: "rent",
            }),
        ],
        outsidePayments: [outsidePayment(30)],
    });
    const opening: LedgerOpening = {
        cells: [
            {
                accountId: "chase",
                amount: 500,
                amountUsd: 500,
                count: 1,
                currencyCode: "USD",
                dateKey: "2026-06-01",
                income: true,
                unconvertedAmount: 0,
                unconvertedCount: 0,
            },
        ],
        cutoff: at("2026-07-01T04:00:00Z"),
    };
    // Copies of every table share no cache entry with the edited books, so they compute from scratch.
    const fromScratch = (shelf: LedgerBooks): LedgerBooks =>
        Object.fromEntries(Object.entries(shelf).map(([table, rows]) => [table, [...rows]])) as unknown as LedgerBooks;
    const figures = ({ books: _books, offsetAt: _offsetAt, rates: _rates, ...rest }: Ledger) => rest;

    it.each([
        [
            "a category",
            (shelf: LedgerBooks) => ({
                ...shelf,
                categories: shelf.categories.map((row) =>
                    row.localId === "groceries" ? { ...row, name: "Food", color: "#000000" } : row
                ),
            }),
        ],
        [
            "a subcategory's parent",
            (shelf: LedgerBooks) => ({
                ...shelf,
                categories: shelf.categories.map((row) =>
                    row.localId === "costco" ? { ...row, parentId: "rent" } : row
                ),
            }),
        ],
        [
            "a split",
            (shelf: LedgerBooks) => ({
                ...shelf,
                transactionSplits: [part("rent", "groceries", 1000), part("rent", "rent", 850, 1)],
            }),
        ],
        ["a budget", (shelf: LedgerBooks) => ({ ...shelf, budgets: [budget("rent", 2000)] })],
        ["a rate", (shelf: LedgerBooks) => ({ ...shelf, exchangeRates: [eurRate("2026-01-01", 0.5)] })],
        [
            "an account",
            (shelf: LedgerBooks) => ({
                ...shelf,
                accounts: [...shelf.accounts, account("euro", "Euro", { currency: "EUR", initialBalance: 50 })],
            }),
        ],
        [
            "a transfer",
            (shelf: LedgerBooks) => ({ ...shelf, transfers: [transfer("move", "2026-10-12T16:00:00Z", 300)] }),
        ],
        [
            "an installment plan",
            (shelf: LedgerBooks) => ({
                ...shelf,
                installmentPlans: shelf.installmentPlans.map((row) => ({ ...row, accountId: "cash" })),
            }),
        ],
        ["an outside payment", (shelf: LedgerBooks) => ({ ...shelf, outsidePayments: [outsidePayment(45)] })],
        [
            "an outside move",
            (shelf: LedgerBooks) => ({
                ...shelf,
                outsideMoves: [
                    docOf<"outsideMoves">({
                        ...envelope("move"),
                        accountId: "cash",
                        amount: 12,
                        amountUsd: 12,
                        date: at("2026-10-07T16:00:00Z"),
                        note: "",
                    }),
                ],
            }),
        ],
        ["the ledger currency", (shelf: LedgerBooks) => ({ ...shelf, appMeta: caracas })],
        [
            "the time zone",
            (shelf: LedgerBooks) => ({
                ...shelf,
                appMeta: [
                    { key: "timeZone", value: "Asia/Tokyo" },
                    { key: "currency", value: "EUR" },
                ],
            }),
        ],
    ])("follows %s while the other tables stay the same", (_, edit) => {
        const before = base();
        prepareLedger(before, NOW);
        ledgerGlance(before, NOW);
        const after = edit(before);

        expect(figures(prepareLedger(after, NOW))).toStrictEqual(figures(prepareLedger(fromScratch(after), NOW)));
        expect(ledgerGlance(after, NOW)).toStrictEqual(ledgerGlance(fromScratch(after), NOW));
    });

    it("follows the clock while every table stays the same", () => {
        const shelf = base();
        prepareLedger(shelf, NOW);
        ledgerGlance(shelf, NOW);
        const later = at("2026-10-26T15:00:00Z");

        expect(figures(prepareLedger(shelf, later))).toStrictEqual(figures(prepareLedger(fromScratch(shelf), later)));
        expect(ledgerGlance(shelf, later)).toStrictEqual(ledgerGlance(fromScratch(shelf), later));
    });

    it("follows the opening while every table stays the same", () => {
        const shelf = base();
        prepareLedger(shelf, NOW);
        ledgerGlance(shelf, NOW);

        expect(figures(prepareLedger(shelf, NOW, opening))).toStrictEqual(
            figures(prepareLedger(fromScratch(shelf), NOW, opening))
        );
        expect(ledgerGlance(shelf, NOW, opening)).toStrictEqual(ledgerGlance(fromScratch(shelf), NOW, opening));
    });

    it("keeps the valued entries and the balances when only a budget changes", () => {
        const shelf = base();
        const before = prepareLedger(shelf, NOW);
        const glance = ledgerGlance(shelf, NOW);
        const budgeted = { ...shelf, budgets: [budget("rent", 2000)] };

        expect(prepareLedger(budgeted, NOW).rows).toBe(before.rows);
        expect(ledgerGlance(budgeted, NOW).balances).toBe(glance.balances);
    });
});
