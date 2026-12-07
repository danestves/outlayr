import type { Doc, TableNames } from "@outlayr/backend/convex/_generated/dataModel";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "@/lib/ledger-books";

import type { CategoryBudget } from "../../../../lib/dashboard-series";
import { prepareLedger } from "../../../../lib/dashboard-series-ledger";
import { periodOf } from "../../../../lib/dashboard-series-period";
import { usualSpend } from "../answers";
import { entriesRanked, findingsOf } from "./findings";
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

const part = (transactionId: string, categoryId: string, amount: number, sortOrder: number) =>
    docOf<"transactionSplits">({
        ...envelope(`part-${sortOrder}`),
        amount,
        categoryId,
        sortOrder,
        transactionId,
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
    transactionSplits: [],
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

describe("the biggest finding", () => {
    it("names the category of the entry's largest part, not its own", () => {
        const ledger = prepareLedger(
            booksWith([entry("split", "2026-10-04T12:00:00Z", 100, "other")], {
                categories: [category("food", "Groceries"), category("home", "Home"), category("other", "Other")],
                transactionSplits: [part("split", "food", 30, 0), part("split", "home", 70, 1)],
            }),
            NOW
        );

        const biggest = reportOf(ledger).findings.find((finding) => finding.kind === "biggest");

        expect(biggest).toMatchObject({ amount: 100, categoryId: "home" });
        expect(biggest?.kind === "biggest" ? biggest.days.reduce((sum, day) => sum + day.spent, 0) : null).toBe(70);
    });

    it("lists its own entry first when its part is smaller than other purchases", () => {
        const others = ["a", "b"].map((id) => entry(id, "2026-10-05T12:00:00Z", 60, "food"));
        const ledger = prepareLedger(
            booksWith([...others, entry("split", "2026-10-04T12:00:00Z", 100, "food")], {
                categories: [category("food", "Groceries"), category("home", "Home")],
                transactionSplits: [part("split", "food", 51, 0), part("split", "home", 49, 1)],
            }),
            NOW
        );
        const biggest = reportOf(ledger).findings.find((finding) => finding.kind === "biggest");
        const food = ledger.parts.filter((row) => row.topId === "food");

        expect(biggest && entriesRanked(biggest, food).map((row) => row.amount)).toStrictEqual([51, 60, 60]);
    });
});

describe("the kept finding", () => {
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
});
