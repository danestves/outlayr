import { partsByEntry } from "@outlayr/money/split";
import { describe, expect, it } from "vite-plus/test";

import { categoryScopedRows, partsByEntryIn } from "./splits-core";

interface ScopedRow {
    amount: number;
    amountUsd: number | null;
    categoryId: string | null;
    id: string;
    lent: number;
}

const DINNER: ScopedRow = {
    amount: 100,
    amountUsd: 100,
    categoryId: "food",
    id: "dinner",
    lent: 0,
};

const PARTS = partsByEntry([
    { amount: 70, categoryId: "groceries", transactionId: "dinner" },
    { amount: 30, categoryId: "dining", transactionId: "dinner" },
]);

describe("partsByEntryIn", () => {
    it("reads a part whose category is gone as uncategorized", () => {
        const parts = partsByEntryIn(
            [
                { amount: 30, categoryId: "gone", transactionId: "dinner" },
                { amount: 70, categoryId: "groceries", transactionId: "dinner" },
            ],
            new Set(["groceries"])
        );

        expect(parts.get("dinner")).toStrictEqual([
            { amount: 30, categoryId: null },
            { amount: 70, categoryId: "groceries" },
        ]);
    });

    it("drops a tombstoned part", () => {
        const parts = partsByEntryIn(
            [{ amount: 30, categoryId: "groceries", deletedAt: 1, transactionId: "dinner" }],
            new Set(["groceries"])
        );

        expect(parts.has("dinner")).toBe(false);
    });
});

describe("categoryScopedRows", () => {
    it("shows only the part in scope and lifts lent by the rest", () => {
        const [row] = categoryScopedRows([DINNER], PARTS, ["food", "groceries"]);

        expect(row).toStrictEqual({
            amount: 70,
            amountUsd: 70,
            categoryId: "groceries",
            id: "dinner",
            lent: 30,
        });
    });

    it("lists an entry once when both child categories are in scope", () => {
        const rows = categoryScopedRows([DINNER], PARTS, ["food", "groceries", "dining"]);

        expect(rows).toHaveLength(1);
        expect(rows[0]?.amount).toBe(100);
        expect(rows[0]?.lent).toBe(0);
    });

    it("drops an entry with no part in scope", () => {
        expect(categoryScopedRows([DINNER], PARTS, ["travel"])).toStrictEqual([]);
    });
});
