import { describe, expect, it } from "vite-plus/test";

import { invalidate, subscribeToTable } from "./table-invalidation";

describe("table invalidation", () => {
    it("still reaches the later subscriber when an earlier one unsubscribes itself", () => {
        let reached = false;
        let off1 = () => {};
        off1 = subscribeToTable("mainBudget", () => {
            off1();
        });
        const off2 = subscribeToTable("mainBudget", () => {
            reached = true;
        });

        invalidate("mainBudget");

        expect(reached).toBe(true);
        off2();
    });
});
