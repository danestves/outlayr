import { describe, expect, it } from "vite-plus/test";

import {
    customPairOf,
    figureText,
    pairOfDraft,
    quoteDirection,
    quoteRate,
    quotedPair,
    RATE_DECIMALS,
    rateDraft,
    rateFigure,
    storedPair,
} from "./exchange-quote";

describe("quoting a pair", () => {
    it("writes the bigger number per unit", () => {
        expect(quoteRate(36.5)).toStrictEqual({ operator: "×", value: 36.5 });
        const weak = quoteRate(1 / 36.5);
        expect(weak.operator).toBe("÷");
        expect(quotedPair(weak)).toBeCloseTo(1 / 36.5);
    });

    it("divides when the source is the bigger unit", () => {
        expect(quoteDirection(36.5, 1)).toBe("÷");
        expect(quoteDirection(1, 36.5)).toBe("×");
    });

    it("keeps a divisor a divisor while its draft starts with 1", () => {
        expect(pairOfDraft("÷", "1", "en-US")).toBe(1);
        expect(pairOfDraft("÷", "10", "en-US")).toBeCloseTo(0.1);
        expect(pairOfDraft("÷", "100", "en-US")).toBeCloseTo(0.01);
        // 100 VES at 500 per USD is $0.20; reading the draft as a multiplier would make it $10,000.
        expect(100 * (pairOfDraft("÷", "100", "en-US") ?? 0)).toBeCloseTo(1);
    });

    it("reads a focused draft the way it is shown, ungrouped, and edits it in place", () => {
        const shown = rateDraft(1234, "en-US");
        expect(shown).toBe("1234");
        expect(pairOfDraft("×", "1235", "en-US")).toBe(1235);
        expect(pairOfDraft("×", "1,5", "es-VE")).toBe(1.5);
        expect(pairOfDraft("×", "36,5", "es-VE")).toBe(36.5);
    });

    it("reads grouping in a rate and keeps an open group unpublished", () => {
        expect(pairOfDraft("×", "1,234", "en-US")).toBe(1234);
        expect(pairOfDraft("×", "1,234", "es-419")).toBe(1234);
        expect(pairOfDraft("×", "1.234", "de-DE")).toBe(1234);
        expect(pairOfDraft("×", "1,23", "en-US")).toBeNull();
        expect(pairOfDraft("×", "1,234.5", "en-US")).toBe(1234.5);
    });

    it("rejects a draft that is not a rate, so the last valid one stays applied", () => {
        expect(pairOfDraft("×", "-500", "en-US")).toBeNull();
        expect(pairOfDraft("×", "0", "en-US")).toBeNull();
        expect(pairOfDraft("×", "", "en-US")).toBeNull();
        expect(pairOfDraft("÷", "0.0", "en-US")).toBeNull();
    });

    it("keeps six decimals of a hand rate", () => {
        expect(RATE_DECIMALS).toBe(6);
        expect(rateFigure(50.123456, "en-US")).toBe("50.123456");
        expect(rateFigure(1 / 500, "en-US")).toBe("0.002");
    });

    it("groups a four-digit amount in every locale", () => {
        expect(figureText(1234.56, "USD", "en")).toBe("1,234.56");
        expect(figureText(1234.56, "USD", "es")).toBe("1.234,56");
    });
});

describe("reopening a stored hand rate", () => {
    it("shows the rate that was typed, not the six-place per-USD noise", () => {
        const typed = (toPerUsd: number, pair: number) => storedPair(toPerUsd, Number((toPerUsd / pair).toFixed(6)));
        expect(typed(0.92, 3)).toBe(3);
        expect(typed(36.5, 39.67)).toBe(39.67);
        expect(quoteRate(typed(0.92, 1 / 39.67)).value).toBeCloseTo(39.67, 9);
    });
    it("stays at the pair the saved amounts used when the per-USD rate is coarse", () => {
        // 0.00885 per USD also stores back from 113, but the amounts were priced at 1 / 0.00885.
        expect(storedPair(1, 0.00885)).toBe(112.994);
    });
    it("shows the pair typed this session until its rate or target changes", () => {
        const typed = { pair: 112.988, text: "0.00885", toPerUsd: 1 };
        expect(customPairOf(0.00885, 1, typed, "0.00885")).toBe(112.988);
        expect(customPairOf(0.00885, 2, typed, "0.00885")).toBe(storedPair(2, 0.00885));
        expect(customPairOf(0.00886, 1, typed, "0.00886")).toBe(storedPair(1, 0.00886));
    });
    it("keeps the exact pair when no shorter quote stores back the same", () => {
        expect(storedPair(1, 3.123457)).toBe(1 / 3.123457);
    });
});
