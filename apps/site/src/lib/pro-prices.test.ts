import { offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { describe, expect, it } from "vite-plus/test";

import { proPrices } from "./pro-prices";

const storeText = (country: string, offer: OfferId, locale: string) => {
    const price = offerPrice(country, offer, "store");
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
        }
    });

    it("splits the cents off at the decimal, not at a group separator", () => {
        expect(proPrices("ES", "es").monthly).toEqual({ fraction: ",99\u00A0€", whole: "5" });
        expect(proPrices("CO", "es").monthly).toEqual({ fraction: "", whole: "$\u00A013.900" });
    });

    it("writes US prices in Spanish the way the FAQ does", () => {
        const prices = proPrices(null, "es");
        expect(`${prices.monthly.whole}${prices.monthly.fraction}`).toBe("US$4.99");
    });

    it("quotes the US banking offers at the catalog prices", () => {
        for (const country of [null, "US"]) {
            const { banking } = proPrices(country, "en");
            expect(`${banking.monthly.whole}${banking.monthly.fraction}`).toBe("$9.99");
            expect(banking.yearly).toBe("$59.99");
        }
    });

    it("writes Mexican prices with the ISO code first and the locale's grouping", () => {
        const prices = proPrices("MX", "es");
        const amount = (offer: OfferId) => offerPrice("MX", offer, "store").amount;
        expect(prices.country).toBe("MX");
        expect(prices.currency).toBe("MXN");
        expect(prices.monthly).toEqual({ fraction: "", whole: "MXN\u00A089" });
        expect(prices.yearly).toBe("MXN\u00A0499");
        expect(prices.zero).toBe("MXN\u00A00");
        expect(prices.banking.monthly).toEqual({ fraction: "", whole: "MXN\u00A0179" });
        expect(prices.banking.yearly).toBe("MXN\u00A01,079");
        expect(prices.texts).toEqual({
            pro_annual: `MXN\u00A0${amount("pro_annual")}`,
            pro_banking_annual: "MXN\u00A01,079",
            pro_banking_monthly: `MXN\u00A0${amount("pro_banking_monthly")}`,
            pro_monthly: `MXN\u00A0${amount("pro_monthly")}`,
        });
    });

    it("moves the MXN code first in locales that write the currency last", () => {
        expect(proPrices("MX", "de").banking.yearly).toBe("MXN\u00A01.079");
        expect(proPrices("MX", "fr").banking.yearly).toBe("MXN\u00A01\u202F079");
    });

    it("quotes Canada from the catalog in CAD", () => {
        const prices = proPrices("CA", "en");
        expect(prices.country).toBe("CA");
        expect(prices.zero).toBe("$0");
        expect(`${prices.banking.monthly.whole}${prices.banking.monthly.fraction}`).toBe(
            storeText("CA", "pro_banking_monthly", "en-CA")
        );
        expect(prices.banking.yearly).toBe(storeText("CA", "pro_banking_annual", "en-CA"));
    });
});
