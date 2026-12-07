import { describe, expect, it } from "vite-plus/test";

import { monthlyResetDate } from "./free-plan";

describe("monthlyResetDate", () => {
    it("lands on the first day of the next local month", () => {
        const reset = monthlyResetDate(new Date(2026, 10, 28, 23, 30).getTime());
        expect(reset.getFullYear()).toBe(2026);
        expect(reset.getMonth()).toBe(11);
        expect(reset.getDate()).toBe(1);
    });
});
