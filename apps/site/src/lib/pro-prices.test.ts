import { offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { describe, expect, it } from "vite-plus/test";

import { formatLocalPrice, formatPrice, localCountry, proPrices } from "./pro-prices";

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

    it("writes a local USD price with its code, not a bare dollar sign", () => {
        expect(proPrices("EC", "es").monthly).toEqual({ fraction: ",49", whole: "US$3" });
    });

    it("formats a per-month slice of the yearly price like the yearly price", () => {
        const us = offerPrice("US", "pro_annual", "store");
        expect(formatPrice(us.amount / 12, us.currency, "es", null)).toBe("US$2.50");

        const co = offerPrice("CO", "pro_annual", "store");
        expect(formatPrice(co.amount / 12, co.currency, "es", "CO")).toBe("$\u00A06.908");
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

    it("writes Canadian prices as CAD first in every language, never as a bare $", () => {
        const yearly = offerPrice("CA", "pro_banking_annual", "store").amount;
        const cases = [
            ["de", ","],
            ["en", "."],
            ["es", ","],
            ["fr", ","],
            ["pt", ","],
        ] as const;
        for (const [language, decimal] of cases) {
            const prices = proPrices("CA", language);
            expect(prices.country).toBe("CA");
            expect(prices.zero).toBe("CAD\u00A00");
            expect(prices.banking.yearly, language).toBe(`CAD\u00A0${yearly.toFixed(2).replace(".", decimal)}`);
        }
    });

    it("names the currency in the receipt prices", () => {
        expect(formatLocalPrice(99, "MXN", "es", "MX")).toBe("MXN\u00A099");
        expect(formatLocalPrice(4.99, "USD", "es", null)).toBe("US$4.99");
        expect(formatLocalPrice(24.9, "BRL", "pt", "BR")).toBe("R$\u00A024,90");
        expect(formatLocalPrice(13_900, "COP", "es", "CO", true)).toBe("COL$\u00A013.900,00");
        expect(formatLocalPrice(7.99, "AUD", "en", "AU")).toBe("AUD\u00A07.99");
    });

    it("resolves the display country with a US fallback", () => {
        expect(localCountry("MX")).toBe("MX");
        expect(localCountry("US")).toBe("US");
        expect(localCountry(null)).toBeNull();
        expect(localCountry("XX")).toBeNull();
    });
});
