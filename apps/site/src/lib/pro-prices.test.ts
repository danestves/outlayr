import { offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { describe, expect, it } from "vite-plus/test";

import { formatLocalPrice, formatPrice, localCountry, proPrices } from "./pro-prices";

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

    it("names the currency in the receipt prices", () => {
        expect(formatLocalPrice(99, "MXN", "es", "MX")).toBe("MX$99");
        expect(formatLocalPrice(4.99, "USD", "es", null)).toBe("US$4.99");
        expect(formatLocalPrice(24.9, "BRL", "pt", "BR")).toBe("R$\u00A024,90");
        expect(formatLocalPrice(13_900, "COP", "es", "CO", true)).toBe("COL$\u00A013.900,00");
    });

    it("resolves the display country with a US fallback", () => {
        expect(localCountry("MX")).toBe("MX");
        expect(localCountry("US")).toBe("US");
        expect(localCountry(null)).toBeNull();
        expect(localCountry("XX")).toBeNull();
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
