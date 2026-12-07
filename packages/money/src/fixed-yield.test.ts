import { describe, expect, it } from "vite-plus/test";

import { grownBalance, monthlyYield } from "./fixed-yield";

describe("grownBalance", () => {
    it("compounds by the day", () => {
        expect(grownBalance(10_000, 0.045, 30)).toBe(10_036.24);
    });

    it("keeps a zero-decimal currency in whole units", () => {
        expect(grownBalance(10_000, 0.045, 30, 0)).toBe(10_036);
    });
});

describe("monthlyYield", () => {
    it("takes a compound twelfth of the year", () => {
        expect(monthlyYield(10_305.12, 0.045)).toBe(37.87);
    });

    it("rounds to the currency's minor units", () => {
        expect(monthlyYield(10_305.12, 0.045, 0)).toBe(38);
    });

    it("earns nothing without a yield or a balance", () => {
        expect(monthlyYield(10_000, null)).toBe(0);
        expect(monthlyYield(10_000, 0)).toBe(0);
        expect(monthlyYield(-10_000, 0.045)).toBe(0);
    });
});
