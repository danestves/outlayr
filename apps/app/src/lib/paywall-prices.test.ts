import { describe, expect, it } from "vite-plus/test";

import { paywallPrices } from "./paywall-prices";

describe("paywallPrices", () => {
    it("matches the approved US figures for Pro and Pro + Banking", () => {
        const prices = paywallPrices("US", "en");
        expect(prices.pro.saving).toBe(53);
        expect(prices.pro.annualPerMonth).toBe("$2.33");
        expect(prices.proBanking).not.toBeNull();
        expect(prices.proBanking?.saving).toBe(52);
        expect(prices.proBanking?.annualPerMonth).toBe("$4.75");
    });

    it("sells no banking tier outside the US and Canada", () => {
        const prices = paywallPrices("MX", "en");
        expect(prices.proBanking).toBeNull();
        expect(prices.addon).toBeNull();
        expect(prices.pro.annual).not.toBe("");
        expect(prices.pro.monthly).not.toBe("");
        expect(prices.pro.lifetime).not.toBe("");
    });
});
