import type { Doc, TableNames } from "@outlayr/backend/convex/_generated/dataModel";
import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "@/lib/ledger-books";

import type { CategoryBudget } from "../../../../lib/dashboard-series";
import { prepareLedger } from "../../../../lib/dashboard-series-ledger";
import { periodOf } from "../../../../lib/dashboard-series-period";
import { usualSpend } from "../answers";
import { findingsOf } from "./findings";
import { paceOf } from "./model";
import type { Subscriptions } from "./model";

const at = (iso: string) => Date.parse(iso);
const NOW = at("2026-11-20T15:00:00Z");
const ALL = { accounts: [] } as const;
const OCTOBER = periodOf("2026-10", 1);

let sequence = 0;
const docOf = <Table extends TableNames>(row: Omit<Doc<Table>, "_creationTime" | "_id">) =>
    ({ _creationTime: 0, _id: `doc-${(sequence += 1)}`, ...row }) as unknown as Doc<Table>;
const envelope = (localId: string) => {
    sequence += 1;
    return { deletedAt: null, deviceId: "device", localId, seq: sequence, updatedAt: 0, userId: "owner" };
};

const category = (localId: string, name: string) =>
    docOf<"categories">({
        ...envelope(localId),
        color: "#4f9d69",
        dateCreated: 0,
        emoji: null,
        icon: null,
        income: false,
        name,
        parentId: null,
        sortOrder: 0,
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

const entry = (localId: string, iso: string, amount: number, categoryId: string, income = false) =>
    docOf<"transactions">({
        ...envelope(localId),
        accountId: "chase",
        amount,
        amountUsd: amount,
        categoryId,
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
        income,
        month: 0,
        note: "",
        onceRecurring: false,
        recurringCoefficient: 1,
        recurringEndDate: null,
        recurringType: RECURRING_TYPE.none,
    });

const booksWith = (transactions: LedgerBooks["transactions"], fields: Partial<LedgerBooks> = {}): LedgerBooks => ({
    accounts: [],
    appMeta: [{ key: "timeZone", value: "UTC" }],
    budgetPlans: [],
    budgets: [],
    categories: [category("food", "Groceries")],
    exchangeRates: [],
    installmentAllocations: [],
    installmentPlans: [],
    installments: [],
    savingsGoals: [],
    mainBudget: [],
    outsideMoves: [],
    outsidePayments: [],
    transactions,
    transfers: [],
    ...fields,
});

const monthOf = (label: string, iso: string, amount: number) => entry(label, iso, amount, "food");
const priorMonths = [
    monthOf("jul", "2026-07-01T12:00:00Z", 100),
    monthOf("aug", "2026-08-15T12:00:00Z", 100),
    monthOf("sep", "2026-09-15T12:00:00Z", 100),
];

const NO_SUBSCRIPTIONS: Subscriptions = { charges: [], next: null, perMonth: 0, perYear: 0 };

const chargeOf = (perMonth: number) =>
    ({
        accountId: "chase",
        amount: perMonth,
        cadence: "month",
        currency: "USD",
        every: 1,
        fee: null,
        id: "netflix",
        kind: "expense",
        look: {},
        nextCharge: "2026-11-22",
        note: "Netflix",
        valued: perMonth,
    }) as unknown as Subscriptions["charges"][number];

const reportOf = (
    ledger: ReturnType<typeof prepareLedger>,
    options: {
        budgets?: ReadonlyMap<string, CategoryBudget>;
        incomeTracking?: boolean;
        subscriptions?: Subscriptions;
    } = {}
) => {
    const budgets = options.budgets ?? new Map<string, CategoryBudget>();
    const usual = usualSpend(ledger, OCTOBER, ALL);
    return findingsOf({
        budgets,
        incomeTracking: options.incomeTracking ?? false,
        ledger,
        pace: paceOf(ledger, OCTOBER, ALL),
        period: OCTOBER,
        scope: ALL,
        subscriptions: options.subscriptions ?? NO_SUBSCRIPTIONS,
        usual,
    });
};

const spendOf = (october: number) =>
    prepareLedger(booksWith([...priorMonths, monthOf("oct", "2026-10-15T12:00:00Z", october)]), NOW);

describe("findings ranking", () => {
    const rows = Array.from({ length: 10 }, (_, index) =>
        monthOf(`food-${index}`, `2026-10-${String(index + 5).padStart(2, "0")}T12:00:00Z`, 50)
    );
    const priorRows = ["07", "08", "09"].flatMap((month) =>
        Array.from({ length: 10 }, (_, index) =>
            monthOf(`${month}-${index}`, `2026-${month}-${String(index + 5).padStart(2, "0")}T12:00:00Z`, 50)
        )
    );
    const ledger = prepareLedger(booksWith([...priorRows, ...rows], { budgets: [budget("food", 400)] }), NOW);
    const budgets = new Map<string, CategoryBudget>([
        [
            "food",
            {
                effectiveLimit: 400,
                from: "2026-10-01",
                limit: 400,
                overBudget: true,
                period: "month",
                remaining: -100,
                runOut: null,
                spent: 500,
                to: "2026-10-31",
            },
        ],
    ]);
    const report = reportOf(ledger, {
        budgets,
        subscriptions: { charges: [chargeOf(1000)], next: chargeOf(1000), perMonth: 1000, perYear: 12_000 },
    });

    it("orders by impact, largest first", () => {
        expect(report.findings.map((finding) => finding.kind)).toStrictEqual([
            "subscriptions",
            "overBudget",
            "biggest",
        ]);
        expect(report.findings.map((finding) => finding.impact)).toStrictEqual([1000, 100, 50]);
    });

    it("names each finding with an id a link can carry", () => {
        expect(report.findings.map((finding) => finding.id)).toStrictEqual(["subscriptions", "over:food", "biggest"]);
    });
});

describe("the quiet flag", () => {
    it("holds while spending stays inside three percent of usual", () => {
        const report = reportOf(spendOf(102.9));
        expect(report.quiet).toBe(true);
        expect(report.findings.some((finding) => finding.kind === "pace")).toBe(false);
        expect(report.pace).toStrictEqual({ spent: 102.9, usual: 100 });
    });

    it("falls past three percent", () => {
        const report = reportOf(spendOf(103.1));
        expect(report.quiet).toBe(false);
        expect(report.findings.some((finding) => finding.kind === "pace")).toBe(true);
    });

    it("stays out while a budget or a category is out of line", () => {
        const ledger = prepareLedger(
            booksWith([...priorMonths, monthOf("oct", "2026-10-15T12:00:00Z", 100)], { budgets: [budget("food", 50)] }),
            NOW
        );
        const budgets = new Map<string, CategoryBudget>([
            [
                "food",
                {
                    effectiveLimit: 50,
                    from: "2026-10-01",
                    limit: 50,
                    overBudget: true,
                    period: "month",
                    remaining: -50,
                    runOut: null,
                    spent: 100,
                    to: "2026-10-31",
                },
            ],
        ]);
        expect(reportOf(ledger, { budgets }).quiet).toBe(false);
    });
});

describe("the kept finding", () => {
    it("waits for income tracking and for income", () => {
        expect(reportOf(spendOf(100)).findings.some((finding) => finding.kind === "kept")).toBe(false);
        expect(
            reportOf(spendOf(100), { incomeTracking: true }).findings.some((finding) => finding.kind === "kept")
        ).toBe(false);
    });

    it("reads the share of income kept", () => {
        const ledger = prepareLedger(
            booksWith([
                ...priorMonths,
                monthOf("oct", "2026-10-15T12:00:00Z", 100),
                entry("pay", "2026-10-01T12:00:00Z", 1000, "food", true),
            ]),
            NOW
        );
        const kept = reportOf(ledger, { incomeTracking: true }).findings.find((finding) => finding.kind === "kept");
        expect(kept).toMatchObject({ income: 1000, kept: 900, share: 0.9 });
    });

    it("stays out when income tracking is off", () => {
        const ledger = prepareLedger(
            booksWith([
                ...priorMonths,
                monthOf("oct", "2026-10-15T12:00:00Z", 100),
                entry("pay", "2026-10-01T12:00:00Z", 1000, "food", true),
            ]),
            NOW
        );
        expect(reportOf(ledger).findings.some((finding) => finding.kind === "kept")).toBe(false);
    });
});

describe("findings without a usual", () => {
    it("keeps what needs no history and leaves the rest out", () => {
        const ledger = prepareLedger(
            booksWith([monthOf("oct", "2026-10-15T12:00:00Z", 100), monthOf("oct-2", "2026-10-16T12:00:00Z", 50)]),
            NOW
        );
        const report = reportOf(ledger);
        expect(report.findings.map((finding) => finding.kind)).toStrictEqual(["biggest"]);
        expect(report.quiet).toBe(false);
    });
});

describe("versus findings while the period runs", () => {
    const NOVEMBER = periodOf("2026-11", 1);
    const months = ["08", "09", "10"];
    const ledger = prepareLedger(
        booksWith(
            [
                ...["rent", "insurance", "phone"].flatMap((bill) =>
                    months.map((month) => entry(`${bill}-${month}`, `2026-${month}-01T12:00:00Z`, 1000, bill))
                ),
                ...months.map((month) => entry(`food-${month}`, `2026-${month}-10T12:00:00Z`, 100, "food")),
                entry("food-nov", "2026-11-10T12:00:00Z", 600, "food"),
            ],
            {
                categories: [
                    category("food", "Groceries"),
                    category("rent", "Rent"),
                    category("insurance", "Insurance"),
                    category("phone", "Phone"),
                ],
            }
        ),
        NOW
    );
    const usual = usualSpend(ledger, NOVEMBER, ALL);
    const report = findingsOf({
        budgets: new Map(),
        incomeTracking: false,
        ledger,
        pace: paceOf(ledger, NOVEMBER, ALL),
        period: NOVEMBER,
        scope: ALL,
        subscriptions: NO_SUBSCRIPTIONS,
        usual,
    });
    const versus = report.findings.filter((finding) => finding.kind === "versus").map((finding) => finding.id);

    it("leaves out bills not yet paid this period", () => {
        expect(versus).not.toContain("versus:rent");
        expect(versus).not.toContain("versus:insurance");
    });

    it("keeps a category already past its usual, even behind three unpaid bills", () => {
        expect(versus).toContain("versus:food");
    });
});
