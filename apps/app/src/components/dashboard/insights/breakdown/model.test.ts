import type { Doc } from "@outlayr/backend/convex/_generated/dataModel";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "@/lib/ledger-books";

import { prepareLedger } from "../../../../lib/dashboard-series-ledger";
import { periodOf } from "../../../../lib/dashboard-series-period";
import { axisFor, flowsOf, HEAT_ROWS, heatOf, OTHER_ID, splitByTag, tagHeatOf, UNTAGGED_ID, weeksOf } from "./model";

const NOW = Date.parse("2026-10-20T15:00:00Z");

const entry = (
    localId: string,
    iso: string,
    amount: number,
    categoryId: string | null = null,
    income = false,
    note = ""
) =>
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
        income,
        localId,
        note,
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
    installmentAllocations: [],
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

describe("a net metric inside one group", () => {
    const merchants = prepareLedger(
        books(
            [
                entry("acme-in", "2026-10-01T12:00:00Z", 100, "salary", true, "Acme"),
                entry("acme-out", "2026-10-02T12:00:00Z", 90, "rent", false, "Acme"),
                entry("beta-out", "2026-10-03T12:00:00Z", 10, "rent", false, "Beta"),
            ],
            [category("salary", "Salary"), category("rent", "Rent")]
        ),
        NOW
    );

    it("shares by the group's own net, so an offsetting entry does not shrink it", () => {
        const matrix = heatOf(merchants, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "merchant",
            metric: "net",
        });
        const acme = matrix.rows.find((row) => row.name === "Acme");
        const beta = matrix.rows.find((row) => row.name === "Beta");

        expect([acme?.values.at(-1), beta?.values.at(-1)]).toEqual([10, -10]);
        expect([acme?.share, beta?.share]).toEqual([0.5, 0.5]);
    });
});

describe("groups that only lived in an earlier span", () => {
    const extras = Array.from({ length: 9 }, (_, index) => `e${index + 1}`);
    const vanished = prepareLedger(
        books(
            [
                entry("rent-09", "2026-09-01T12:00:00Z", 1000, "rent"),
                entry("rent-10", "2026-10-01T12:00:00Z", 1000, "rent"),
                entry("food-10", "2026-10-05T12:00:00Z", 500, "food"),
                ...extras.map((id, index) => entry(`x-${id}`, `2026-09-${String(10 + index)}T12:00:00Z`, 10, id)),
            ],
            [category("rent", "Rent"), category("food", "Groceries"), ...extras.map((id) => category(id, id))]
        ),
        NOW
    );

    it("still reach Other, so every earlier column adds up to its total", () => {
        const matrix = heatOf(vanished, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "category",
            metric: "spent",
        });
        const sums = matrix.columns.map((_, index) =>
            matrix.rows.reduce((all, row) => all + (row.values[index] ?? 0), 0)
        );
        const other = matrix.rows.find((row) => row.id === OTHER_ID);

        expect(sums).toEqual(matrix.totals);
        expect(other?.values.at(-2)).toBe(30);
    });
});

describe("a net metric's share", () => {
    const mixed = prepareLedger(
        books(
            [
                entry("salary-10", "2026-10-01T12:00:00Z", 1000, "salary", true),
                entry("rent-10", "2026-10-02T12:00:00Z", 900, "rent"),
            ],
            [category("salary", "Salary"), category("rent", "Rent")]
        ),
        NOW
    );

    it("divides by the sizes that make up the net, not by the net itself", () => {
        const matrix = heatOf(mixed, { accounts: [] }, periodOf("2026-10", 1), {
            category: null,
            dimension: "category",
            metric: "net",
        });
        const salary = matrix.rows.find((row) => row.id === "salary");
        const rent = matrix.rows.find((row) => row.id === "rent");

        expect(matrix.totals.at(-1)).toBe(100);
        expect([salary?.values.at(-1), rent?.values.at(-1)]).toEqual([1000, -900]);
        expect(salary?.share).toBeCloseTo(1000 / 1900, 5);
        expect(rent?.share).toBeCloseTo(900 / 1900, 5);
    });
});

describe("tags folded into Other", () => {
    const ids = Array.from({ length: 10 }, (_, index) => `t${String(index + 1).padStart(2, "0")}`);
    const tagged = prepareLedger(
        books(
            [
                ...ids
                    .slice(0, 8)
                    .map((id, index) => entry(`tx-${id}`, `2026-10-0${index + 1}T12:00:00Z`, 100, "misc")),
                entry("tx-both", "2026-10-09T12:00:00Z", 40, "misc"),
                entry("tx-one", "2026-10-10T12:00:00Z", 20, "misc"),
                entry("tx-loose", "2026-10-11T12:00:00Z", 500, "misc"),
            ],
            [category("misc", "Misc")]
        ),
        NOW
    );
    const tagBooks = {
        links: [
            ...ids.slice(0, 8).map((id) => ({ deletedAt: null, tagId: id, transactionId: `tx-${id}` })),
            { deletedAt: null, tagId: "t09", transactionId: "tx-both" },
            { deletedAt: null, tagId: "t10", transactionId: "tx-both" },
            { deletedAt: null, tagId: "t09", transactionId: "tx-one" },
        ],
        tags: ids.map((id, sortOrder) => ({ color: null, deletedAt: null, localId: id, name: id, sortOrder })),
    };

    it("counts an entry with two folded tags once and leaves untagged out of it", () => {
        const matrix = tagHeatOf(
            tagged,
            { accounts: [] },
            periodOf("2026-10", 1),
            {
                category: null,
                metric: "spent",
            },
            tagBooks
        );
        const other = matrix.rows.filter((row) => row.id === OTHER_ID);
        const untagged = matrix.rows.find((row) => row.id === UNTAGGED_ID);

        expect(other).toHaveLength(1);
        expect(other[0]?.values.at(-1)).toBe(60);
        expect(untagged?.values.at(-1)).toBe(500);
    });
});

describe("a net share across folded tags", () => {
    const ids = Array.from({ length: 10 }, (_, index) => `t${String(index + 1).padStart(2, "0")}`);
    const tagged = prepareLedger(
        books(
            [
                ...ids
                    .slice(0, 8)
                    .map((id, index) => entry(`tx-${id}`, `2026-10-0${index + 1}T12:00:00Z`, 1, "misc", true)),
                entry("tx-shared", "2026-10-09T12:00:00Z", 100, "misc", true),
                entry("tx-t09", "2026-10-10T12:00:00Z", 100, "misc"),
                entry("tx-t10", "2026-10-11T12:00:00Z", 100, "misc"),
            ],
            [category("misc", "Misc")]
        ),
        NOW
    );
    const tagBooks = {
        links: [
            ...ids.slice(0, 8).map((id) => ({ deletedAt: null, tagId: id, transactionId: `tx-${id}` })),
            { deletedAt: null, tagId: "t09", transactionId: "tx-shared" },
            { deletedAt: null, tagId: "t10", transactionId: "tx-shared" },
            { deletedAt: null, tagId: "t09", transactionId: "tx-t09" },
            { deletedAt: null, tagId: "t10", transactionId: "tx-t10" },
        ],
        tags: ids.map((id, sortOrder) => ({ color: null, deletedAt: null, localId: id, name: id, sortOrder })),
    };

    it("divides by the rows shown, so Other stays a share even when its tags net to zero alone", () => {
        const matrix = tagHeatOf(
            tagged,
            { accounts: [] },
            periodOf("2026-10", 1),
            { category: null, metric: "net" },
            tagBooks
        );
        const other = matrix.rows.find((row) => row.id === OTHER_ID);

        expect(other?.values.at(-1)).toBe(-100);
        expect(other?.share).toBeCloseTo(100 / 108, 5);
        expect(matrix.rows.every((row) => row.share <= 1)).toBe(true);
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
    it("covers the tallest bar with round steps that end at the ceiling", () => {
        const axis = axisFor([40, 90, 120, 60]);

        expect(axis.cap).toBeGreaterThanOrEqual(120);
        expect(axis.ticks.at(-1)).toBe(axis.cap);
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
