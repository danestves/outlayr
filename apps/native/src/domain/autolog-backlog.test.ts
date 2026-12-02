import { buildRateTable } from "@outlayr/money/valuation";
import { describe, expect, it } from "vite-plus/test";

import type { PendingWrite } from "@/lib/queue-file";

import { BACKLOG_WINDOW_MS, defaultHeldSelection, heldCapturesValueIn, splitHeldCaptures } from "./autolog-backlog";

const NOW = Date.parse("2026-03-04T09:00:00Z");

function held(id: string, date: number, overrides: Partial<PendingWrite> = {}): PendingWrite {
    return { amount: 10, category: null, date, id, income: false, note: "Blue Bottle", ...overrides };
}

describe("the auto-log backlog", () => {
    it("puts a capture exactly 30 days old in the recent section and selects it by default", () => {
        const edge = held("edge", NOW - BACKLOG_WINDOW_MS);
        const older = held("older", NOW - BACKLOG_WINDOW_MS - 1);

        expect(splitHeldCaptures([edge, older], NOW)).toStrictEqual({ older: [older], recent: [edge] });
        expect([...defaultHeldSelection([edge, older], NOW)]).toStrictEqual(["edge"]);
    });

    it("nets income out of the total and refuses one it cannot value", () => {
        const rates = buildRateTable([{ date: "2026-03-01", quote: "EUR", rate: 0.9 }]);
        const expense = held("expense", NOW, { currency: "USD" });
        const refund = held("refund", NOW, { amount: 2, currency: "USD", income: true });

        expect(heldCapturesValueIn([expense, refund], "USD", rates, null, "USD")).toBe(8);
        expect(heldCapturesValueIn([expense], "EUR", rates, null, "USD")).toBe(9);
        expect(heldCapturesValueIn([held("peso", NOW, { currency: "MXN" })], "USD", rates, null, "USD")).toBeNull();
    });
});
