import { describe, expect, it } from "vite-plus/test";

import { termsFromPlan } from "./installment-terms";

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date);
const row = (sequence: number, amount: number, dueDate: Date) => ({ amount, dueDate, sequence });

describe("termsFromPlan", () => {
    it("reads count, cadence and upfront share from a fortnightly plan", () => {
        const rows = [
            row(0, 144, day(2026, 10, 14)),
            row(1, 32, day(2026, 10, 28)),
            row(2, 32, day(2026, 11, 11)),
            row(3, 32, day(2026, 11, 25)),
        ];
        expect(termsFromPlan(rows)).toStrictEqual({ count: 3, every: "days14", upfront: { share: 0.6 } });
    });

    it("keeps a plan bought on the 31st monthly when its first cuota is clamped", () => {
        const rows = [row(1, 50, day(2027, 2, 28)), row(2, 50, day(2027, 3, 31)), row(3, 50, day(2027, 4, 30))];
        expect(termsFromPlan(rows).every).toBe("monthly");
    });

    it("leaves the cadence out when an edited date fits no option", () => {
        const rows = [row(1, 50, day(2026, 10, 28)), row(2, 50, day(2026, 11, 13)), row(3, 50, day(2026, 11, 25))];
        expect(termsFromPlan(rows)).toStrictEqual({ count: 3, upfront: { amount: 0 } });
    });
});
