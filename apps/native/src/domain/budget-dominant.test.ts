import type { ExpenseContribution } from "@outlayr/money/budget-spent";
import { describe, expect, it } from "vite-plus/test";

import { dominantCategory } from "./budget-dominant";

const WINDOW = { end: new Date("2026-08-31T23:59:59Z"), start: new Date("2026-08-01T00:00:00Z") };
const END_MS = WINDOW.end.getTime();

function spend(amount: number, day: string, categoryId: string | null, parentId: string | null = null) {
    return { amount, categoryId, date: new Date(day), parentId } satisfies ExpenseContribution;
}

describe("dominantCategory", () => {
    it("rolls a subcategory up to its parent", () => {
        const rows = [
            spend(30, "2026-08-02T10:00:00Z", "produce", "groceries"),
            spend(30, "2026-08-03T10:00:00Z", "dairy", "groceries"),
            spend(40, "2026-08-04T10:00:00Z", "transport"),
        ];
        expect(dominantCategory(rows, WINDOW, END_MS)).toStrictEqual({ categoryId: "groceries", share: 0.6 });
    });
});
