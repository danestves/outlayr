import { describe, expect, it } from "vite-plus/test";

import { FREE_AUTO_LOG, FREE_LIMITS } from "@/lib/free-limits";

import { compareRows } from "./compare-table";

function freeCell(rows: ReturnType<typeof compareRows>, key: string) {
    return rows.find((row) => row.key === key)?.free;
}

describe("compareRows", () => {
    it("reads every free cap from FREE_LIMITS", () => {
        const limits = {
            ...FREE_LIMITS,
            accounts: 9,
            budgets: 7,
            captures: 11,
            currencies: 3,
            installmentApps: 4,
            payoffPlans: 5,
        };
        const rows = compareRows(limits);

        expect(freeCell(rows, "accounts")).toEqual({ kind: "limit", value: 9 });
        expect(freeCell(rows, "budgets")).toEqual({ kind: "limit", value: 7 });
        expect(freeCell(rows, "currencies")).toEqual({ kind: "limit", value: 3 });
        expect(freeCell(rows, "captures")).toEqual({ kind: "limit", unit: "30d", value: 11 });
        expect(freeCell(rows, "installments")).toEqual({ kind: "pair", values: [4, 5] });
    });

    it("keeps the auto-log cap on its own month", () => {
        expect(freeCell(compareRows(FREE_LIMITS), "autoLog")).toEqual({
            kind: "limit",
            unit: "mo",
            value: FREE_AUTO_LOG,
        });
    });

    it("marks Pro and Banking unlimited on every capped row", () => {
        const rows = compareRows(FREE_LIMITS).filter((row) => row.free !== "none" && row.free !== "tick");
        expect(rows.length).toBeGreaterThan(0);
        for (const row of rows) {
            expect(row.pro).toBe("unlimited");
            expect(row.banking).toBe("unlimited");
        }
    });
});
