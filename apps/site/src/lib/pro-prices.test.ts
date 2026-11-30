import { offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { describe, expect, it } from "vite-plus/test";

import { proPrices } from "./pro-prices";

const storeText = (country: string, offer: OfferId, locale: string) => {
    const price = offerPrice(country, offer, "store");
    if (price === null) {
        throw new Error(`No store price for ${offer} in ${country}`);
    }
    return new Intl.NumberFormat(locale, {
        currency: price.currency,
        style: "currency",
        trailingZeroDisplay: "stripIfInteger",
    }).format(price.amount);
};

describe("proPrices", () => {
    it("falls back to US prices for unknown or missing countries", () => {
        for (const country of [null, "US", "XX", "T1"]) {
            const prices = proPrices(country, "en");
            expect(prices.country).toBeNull();
            expect(`${prices.monthly.whole}${prices.monthly.fraction}`).toBe("$4.99");
            expect(prices.yearly).toBe("$29.99");
            expect(prices.once).toBe("$79.99");
        }
    });

    it("splits the cents off at the decimal, not at a group separator", () => {
        expect(proPrices("ES", "es").monthly).toEqual({ fraction: ",99\u00A0€", whole: "5" });
        expect(proPrices("CO", "es").monthly).toEqual({ fraction: "", whole: "$\u00A013.900" });
    });

    it("writes US prices in Spanish the way the FAQ does", () => {
        const prices = proPrices(null, "es");
        expect(`${prices.monthly.whole}${prices.monthly.fraction}`).toBe("US$4.99");
        expect(prices.once).toBe("US$79.99");
    });

    it("quotes the US banking offers at the catalog prices", () => {
        for (const country of [null, "US"]) {
            const { banking } = proPrices(country, "en");
            expect(banking?.addOnMonthly).toBe("$2.99");
            expect(banking?.addOnYearly).toBe("$24.99");
            expect(`${banking?.monthly.whole}${banking?.monthly.fraction}`).toBe("$9.99");
            expect(banking?.yearly).toBe("$59.99");
        }
    });

    it("quotes Canada from the catalog in CAD", () => {
        const prices = proPrices("CA", "en");
        expect(prices.country).toBe("CA");
        expect(prices.zero).toBe("$0");
        expect(`${prices.banking?.monthly.whole}${prices.banking?.monthly.fraction}`).toBe(
            storeText("CA", "pro_banking_monthly", "en-CA")
        );
        expect(prices.banking?.yearly).toBe(storeText("CA", "pro_banking_annual", "en-CA"));
        expect(prices.banking?.addOnMonthly).toBe(storeText("CA", "banking_monthly", "en-CA"));
        expect(prices.banking?.addOnYearly).toBe(storeText("CA", "banking_annual", "en-CA"));
    });

    it("sells no banking outside the US and Canada", () => {
        const prices = proPrices("MX", "es");
        expect(prices.country).toBe("MX");
        expect(prices.banking).toBeNull();
    });
});
