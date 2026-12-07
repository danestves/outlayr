import { describe, expect, it } from "vite-plus/test";

import { daysInMonthPeriod } from "./daily-allowance";

describe("daysInMonthPeriod", () => {
    it("counts from the configured first day of the month", () => {
        expect(daysInMonthPeriod(new Date(2026, 0, 20), 15)).toBe(31);
        expect(daysInMonthPeriod(new Date(2026, 1, 20), 15)).toBe(28);
    });
});
