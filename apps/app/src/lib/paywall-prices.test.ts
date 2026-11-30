import { describe, expect, it } from "vite-plus/test";

import { paywallPrices } from "./paywall-prices";

describe("paywallPrices", () => {
    it("matches the approved US figures for Pro and Pro + Banking", () => {
        const prices = paywallPrices("US", "en");
        expect(prices.pro.saving).toBe(53);
        expect(prices.pro.annualPerMonth).toBe("$2.33");
        expect(prices.proBanking.saving).toBe(52);
        expect(prices.proBanking.annualPerMonth).toBe("$4.75");
    });
});
