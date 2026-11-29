import type { Doc } from "@outlayr/backend/convex/_generated/dataModel";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "@/lib/ledger-books";

import { prepareLedger } from "../../../../lib/dashboard-series-ledger";
import { periodOf } from "../../../../lib/dashboard-series-period";
import { axisFor, flowsOf, HEAT_ROWS, heatOf, OTHER_ID, splitByTag, weeksOf } from "./model";

const NOW = Date.parse("2026-10-20T15:00:00Z");

const entry = (localId: string, iso: string, amount: number, categoryId: string | null = null) =>
    ({
        _creationTime: 0,
        _id: localId,
        accountId: "a",
        amount,
        amountUsd: amount,
        categoryId,
        currency: "USD",
        date: Date.parse(iso),
        day: Date.parse(iso),
        deletedAt: null,
        income: false,
        localId,
        note: "",
        recurringType: 0,
    }) as unknown as Doc<"transactions">;

const category = (localId: string, name: string) =>
    ({
        _creationTime: 0,
        _id: localId,
        color: null,
        dateCreated: 0,
        deletedAt: null,
        deviceId: "device",
        emoji: null,
        icon: null,
        income: false,
        localId,
        name,
        parentId: null,
        seq: 1,
        sortOrder: 0,
        updatedAt: 0,
        userId: "owner",
    }) as unknown as Doc<"categories">;

const books = (transactions: Doc<"transactions">[], categories: Doc<"categories">[] = []): LedgerBooks => ({
    accounts: [],
    appMeta: [{ key: "timeZone", value: "UTC" }],
    budgetPlans: [],
    budgets: [],
    categories,
    exchangeRates: [],
    installmentPlans: [],
    installments: [],
    mainBudget: [],
    outsideMoves: [],
    outsidePayments: [],
    savingsGoals: [],
    transactions,
    transfers: [],
});

const MONTHS = ["04", "05", "06", "07", "08", "09", "10"] as const;
const FOOD = [100, 200, 300, 400, 500, 600, 700] as const;
const TAIL = Array.from({ length: HEAT_ROWS + 2 }, (_, index) => `c${String(index + 1).padStart(2, "0")}`);

const ledgerOf = (months: readonly string[], food: readonly number[], tail: readonly string[]) =>
    prepareLedger(
        books(
            [
                ...months.map((month) => entry(`rent-${month}`, `2026-${month}-01T12:00:00Z`, 1000, "rent")),
                ...months.flatMap((month, index) =>
                    // The food row steps up a hundred a month, so the usual is not the selected month.
                    entry(`food-${month}`, `2026-${month}-08T12:00:00Z`, food[index] ?? 0, "food")
                ),
                ...tail.map((id) => entry(`tail-${id}`, "2026-10-09T12:00:00Z", 10, id)),
            ],
            [category("rent", "Rent"), category("food", "Groceries"), ...tail.map((id) => category(id, id))]
        ),
        NOW
    );

const ledger = ledgerOf(MONTHS, FOOD, TAIL);

describe("the heat table's spans", () => {
    it("reads the five months ending with the selected one", () => {
        const matrix = heatOf(ledger, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "category",
            metric: "spent",
        });

        expect(matrix.columns.map((column) => column.key)).toEqual([
            "2026-06",
            "2026-07",
            "2026-08",
            "2026-09",
            "2026-10",
        ]);
    });

    it("adds each column up to the total row", () => {
        const matrix = heatOf(ledger, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "category",
            metric: "spent",
        });

        const sums = matrix.columns.map((_, index) =>
            matrix.rows.reduce((all, row) => all + (row.values[index] ?? 0), 0)
        );
        expect(sums).toEqual(matrix.totals);
    });

    it("folds the groups after the eighth into one row", () => {
        const matrix = heatOf(ledger, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "category",
            metric: "spent",
        });
        const other = matrix.rows.find((row) => row.id === OTHER_ID);

        expect(matrix.rows).toHaveLength(HEAT_ROWS + 1);
        expect(other?.values.at(-1)).toBe(40);
        expect(other?.share).toBeCloseTo(40 / (matrix.totals.at(-1) ?? 1), 5);
    });

    it("averages the three spans before the selected one for the usual", () => {
        const matrix = heatOf(ledger, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "category",
            metric: "spent",
        });
        const food = matrix.rows.find((row) => row.id === "food");

        expect([food?.usual, food?.versus]).toEqual([500, 200]);
    });

    it("leaves the usual empty when the ledger is younger than those three spans", () => {
        const young = ledgerOf(["09", "10"], [600, 700], []);
        const matrix = heatOf(young, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "category",
            metric: "spent",
        });

        expect(matrix.rows.every((row) => row.usual === null && row.versus === null)).toBe(true);
    });
});

describe("tagged spending", () => {
    it("counts an entry with two tags once as tagged and in both tags, and leaves out a tag taken off it", () => {
        const flows = flowsOf(ledger, { accounts: [] }, "spent", "2026-09-01", "2026-10-20", null);
        const link = (tagId: string, deletedAt: number | null = null) => ({
            deletedAt,
            tagId,
            transactionId: "food-10",
        });
        const tag = (localId: string) => ({ color: null, deletedAt: null, localId, name: localId, sortOrder: 0 });
        const split = splitByTag(ledger, flows, {
            links: [link("a"), link("b"), link("c", 1)],
            tags: [tag("a"), tag("b"), tag("c")],
        });

        expect(split.tagged).toHaveLength(1);
        expect(split.untagged).toHaveLength(flows.length - 1);
        expect(split.groups.map((group) => group.amount)).toEqual([700, 700]);
    });
});

describe("axisFor", () => {
    it("cuts off one bar far above the rest so the others stay readable", () => {
        const axis = axisFor([1850, 40, 90, 120, 60]);

        expect(axis.clipped).toBe(true);
        expect(axis.cap).toBeLessThan(200);
        expect(axis.cap).toBeGreaterThan(120);
    });

    it("reaches the tallest bar when none stands out", () => {
        const axis = axisFor([40, 90, 120, 60]);

        expect(axis.clipped).toBe(false);
        expect(axis.cap).toBeGreaterThanOrEqual(120);
    });
});

describe("weeksOf", () => {
    it("cuts the first and last week to the span", () => {
        const weeks = weeksOf(ledger, periodOf("2026-10", 1), [], 1);

        expect(weeks[0]?.label.from).toBe("2026-10-01");
        expect(weeks.at(-1)?.label.to).toBe("2026-10-31");
        expect(weeks.every((week) => week.label.from <= week.label.to)).toBe(true);
    });
});
