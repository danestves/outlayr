import { describe, expect, it } from "vite-plus/test";

import { monthlyInterest, paymentToFinish } from "./debt-interest";

describe("monthlyInterest", () => {
    it("charges a twelfth of the annual rate on what is owed", () => {
        expect(monthlyInterest(4800, 0.18)).toBe(72);
        expect(monthlyInterest(-4800, 0.18)).toBe(72);
    });

    it("rounds to the currency's minor units", () => {
        expect(monthlyInterest(1000.005, 0.18, 2)).toBe(15);
        expect(monthlyInterest(1000, 0.18, 0)).toBe(15);
    });

    it("costs nothing without a rate", () => {
        expect(monthlyInterest(4800, null)).toBe(0);
        expect(monthlyInterest(4800, 0)).toBe(0);
    });
});

describe("paymentToFinish", () => {
    it("amortizes the balance over the payments left", () => {
        expect(paymentToFinish(4800, 0.18, 7)).toBe(727.47);
    });

    it("divides evenly without a rate", () => {
        expect(paymentToFinish(4800, null, 7)).toBe(685.72);
    });

    it("multiplies by one month of interest on a single payment", () => {
        expect(paymentToFinish(4800, 0.18, 1)).toBe(4872);
    });

    it("rounds a zero-decimal currency up to a whole unit", () => {
        expect(paymentToFinish(100_000, 0.18, 7, 0)).toBe(15_156);
    });
});
