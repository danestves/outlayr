import { describe, expect, it } from "vite-plus/test";

import { meterFill, monthlyResetDate } from "./free-plan";

describe("meterFill", () => {
    it("fills the share of segments used and caps at the limit", () => {
        expect(meterFill(0, 30, 10)).toStrictEqual({ filled: 0, full: false });
        expect(meterFill(15, 30, 10)).toStrictEqual({ filled: 5, full: false });
        expect(meterFill(30, 30, 10)).toStrictEqual({ filled: 10, full: true });
        expect(meterFill(45, 30, 10)).toStrictEqual({ filled: 10, full: true });
    });

    it("never shows negative or fractional segments", () => {
        expect(meterFill(-3, 30, 10)).toStrictEqual({ filled: 0, full: false });
        expect(meterFill(1, 0, 4)).toStrictEqual({ filled: 0, full: false });
    });
});

describe("monthlyResetDate", () => {
    it("lands on the first day of the next local month", () => {
        const reset = monthlyResetDate(new Date(2026, 10, 28, 23, 30).getTime());
        expect(reset.getFullYear()).toBe(2026);
        expect(reset.getMonth()).toBe(11);
        expect(reset.getDate()).toBe(1);
    });
});
