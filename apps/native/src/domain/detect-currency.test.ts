import { describe, expect, it } from "vite-plus/test";

import { detectCurrency } from "./detect-currency";

describe("detectCurrency", () => {
    it("reads an unambiguous symbol", () => {
        expect(detectCurrency("€12,40")).toBe("EUR");
        expect(detectCurrency("₹250")).toBe("INR");
    });

    it("prefers an explicit ISO code, which cannot be ambiguous", () => {
        expect(detectCurrency("12.40 EUR")).toBe("EUR");
        expect(detectCurrency("CAD 25.00")).toBe("CAD");
        expect(detectCurrency("USD 8")).toBe("USD");
    });

    it("reads US$ and U$S as US dollars", () => {
        expect(detectCurrency("US$ 8,75")).toBe("USD");
        expect(detectCurrency("8,75 US$")).toBe("USD");
        expect(detectCurrency("U$S 25,00")).toBe("USD");
    });

    it("reads a four-letter stablecoin as itself, never as the dollar it starts with", () => {
        expect(detectCurrency("USDT 20")).toBe("USDT");
        expect(detectCurrency("20 usdt")).toBe("USDT");
        expect(detectCurrency("USDt 20")).toBe("USDT");
        expect(detectCurrency("20 USDC")).toBe("USDC");
        expect(detectCurrency("usdc 20")).toBe("USDC");
    });

    it("still finds a three-letter code inside a spelled-out currency", () => {
        expect(detectCurrency("EURO 20")).toBe("EUR");
    });

    it("declines a shared symbol rather than guessing a country", () => {
        // The catalog has "$" on 22 currencies and "£" on 9.
        expect(detectCurrency("$12.40")).toBeNull();
        expect(detectCurrency("£5.00")).toBeNull();
        expect(detectCurrency("kr 99")).toBeNull();
        expect(detectCurrency("¥1,240")).toBeNull();
    });

    it("reads the mark a currency prints at home, not only the catalog's international one", () => {
        expect(detectCurrency("S/. 25.00")).toBe("PEN");
        expect(detectCurrency("S/ 25.00")).toBe("PEN");
        expect(detectCurrency("RD$ 1,250.00")).toBe("DOP");
        expect(detectCurrency("1.240元")).toBe("CNY");
        expect(detectCurrency("1,240円")).toBe("JPY");
    });

    it("settles a shared symbol by the first preferred currency it can mean", () => {
        expect(detectCurrency("Bs 500", ["USD", "VES"])).toBe("VES");
        expect(detectCurrency("Bs. 500", [null, "BOB"])).toBe("BOB");
        expect(detectCurrency("$12.40", ["EUR", "MXN", "USD"])).toBe("MXN");
        expect(detectCurrency("¥1,240", ["CNY"])).toBe("CNY");
        expect(detectCurrency("Rs. 250", ["INR"])).toBe("INR");
    });

    it("keeps a symbol's sole catalog owner when no preference can be meant", () => {
        expect(detectCurrency("¥1,240", [])).toBe("JPY");
        expect(detectCurrency("¥1,240", ["EUR"])).toBe("JPY");
        expect(detectCurrency("$12.40", ["EUR"])).toBeNull();
    });

    it("declines when there is nothing to go on", () => {
        expect(detectCurrency("12.40")).toBeNull();
        expect(detectCurrency("")).toBeNull();
        expect(detectCurrency(null)).toBeNull();
        expect(detectCurrency(undefined)).toBeNull();
    });

    it("survives the spacing and signs a formatter emits", () => {
        expect(detectCurrency("  €  1.234,56  ")).toBe("EUR");
        expect(detectCurrency("-€12,40")).toBe("EUR");
        // A non-breaking space, as most locales put between the number and its symbol.
        expect(detectCurrency("1 234,56 €")).toBe("EUR");
    });
});
