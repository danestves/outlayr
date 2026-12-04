import { decimalMarkOf, parseAmount } from "panelui-web/exchange";
import { expect, it } from "vite-plus/test";

import { numberLocale } from "./exchange-locale";
import type { NumberHints } from "./exchange-locale";

const hints = (country: string | null, languages: readonly string[] = []): NumberHints => ({ country, languages });

const typed = (text: string, language: string, at: NumberHints, decimals = 2) =>
    parseAmount(text, decimalMarkOf(numberLocale(language, at)), decimals);

it("reads a comma as the decimal point for a Spanish speaker in Venezuela", () => {
    const at = hints(null, ["es-VE"]);
    expect(typed("12,50", "es", at)).toBe(12.5);
    expect(typed("1.250,75", "es", at)).toBe(1250.75);
    expect(typed("1.250", "es", at)).toBe(1250);
});

it("still takes a keypad point under a comma locale, but not a grouped thousand", () => {
    expect(typed("12.5", "es", hints(null, ["es-VE"]))).toBe(12.5);
    expect(typed("1.234", "fr", hints(null))).toBe(1234);
});

it("keeps English on points whatever the browser region", () => {
    expect(typed("1,250.75", "en", hints(null, ["es-VE"]))).toBe(1250.75);
    expect(typed("12,50", "en", hints(null, ["es-VE"]))).toBe(12.5);
    expect(typed("1,000", "en", hints(null), 0)).toBe(1000);
});

it("refuses a mark that cannot be grouping instead of folding it into the figure", () => {
    expect(typed("12.3.", "en", hints(null))).toBeNull();
    expect(typed("1,23,4", "en", hints(null))).toBeNull();
    expect(typed("1,23.4", "en", hints(null))).toBeNull();
    expect(typed("1.234,567.89", "en", hints(null))).toBeNull();
});

it("holds back an amount until its last thousands group is complete", () => {
    expect(typed("1,234,56", "en", hints(null))).toBeNull();
    expect(typed("1,234,567", "en", hints(null))).toBe(1_234_567);
});

it("lets the IP country outrank the Android Spanish default", () => {
    const at = hints("VE", ["es-US", "es-419"]);
    expect(numberLocale("es", at)).toBe("es-VE");
    expect(typed("1.234,50", "es", at)).toBe(1234.5);
});

it("lets the IP country outrank the region the browser asks for", () => {
    expect(numberLocale("es", hints("MX", ["es-VE"]))).toBe("es-MX");
});

it("uses the browser region when the IP country has no Spanish data", () => {
    expect(numberLocale("es", hints(null, ["es-CO"]))).toBe("es-CO");
    expect(numberLocale("es", hints("XX", ["es-CO"]))).toBe("es-CO");
});

it("falls back to es-419 when the IP country only resolves to plain es", () => {
    expect(numberLocale("es", hints("FR"))).toBe("es-419");
});

it("does not throw on Cloudflare's unknown and Tor regions", () => {
    expect(() => numberLocale("es", hints("T1"))).not.toThrow();
    expect(numberLocale("es", hints("T1"))).toBe("es-419");
});

it("leaves English, other languages and an explicit regional UI locale out of the region guess", () => {
    expect(numberLocale("en", hints("VE"))).toBe("en-US");
    expect(numberLocale("es-ES", hints("MX"))).toBe("es-ES");
    expect(numberLocale("fr", hints("CH", ["fr-CH"]))).toBe("fr-FR");
});
