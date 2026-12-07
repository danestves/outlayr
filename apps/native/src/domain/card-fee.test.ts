import { describe, expect, it } from "vite-plus/test";

import { cardFeeAmount, cardFeeBase, cardFeeOf } from "./card-fee";

describe("cardFeeAmount", () => {
    it.each([[12.53, 0.035, 0.44]])("charges %d at %d as the bank did, %d", (base, rate, fee) => {
        expect(cardFeeAmount({ kind: "percent", rate }, base, "USD")).toBe(fee);
    });
});

describe("cardFeeOf", () => {
    it("reads a typed percent as a fraction", () => {
        expect(cardFeeOf({ kind: "typed", text: "3.5", unit: "percent" })).toStrictEqual({
            kind: "percent",
            rate: 0.035,
        });
    });
});

describe("cardFeeBase", () => {
    const eurToUsd = (amount: number) => amount * 1.1485;

    it("converts a foreign charge into a USD card's dollars", () => {
        expect(cardFeeBase(10.91, { card: "USD", entry: "EUR" }, eurToUsd, null)).toBe(12.53);
    });

    it("carries a foreign charge through USD into a non-USD card's own currency", () => {
        expect(cardFeeBase(10, { card: "EUR", entry: "USD" }, eurToUsd, 0.87)).toBe(8.7);
    });

    it("has no base while a rate is missing", () => {
        expect(cardFeeBase(10, { card: "EUR", entry: "USD" }, eurToUsd, null)).toBeNull();
        expect(cardFeeBase(10.91, { card: "USD", entry: "EUR" }, () => null, null)).toBeNull();
    });
});
