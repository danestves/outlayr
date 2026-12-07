import { assert, constantFrom, double, integer, property } from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { decimalsFor } from "./currency";
import { computeAmountUSD } from "./rates";
import { convertFromUsd } from "./round";

const cents = integer({ max: 10_000_000, min: -10_000_000 });
const rate = double({ max: 300, min: 0.01, noDefaultInfinity: true, noNaN: true });
const currency = constantFrom("USD", "EUR", "JPY", "KWD", "VES");

describe("a conversion through canonical USD", () => {
    it("comes back to the original amount within one minor unit", () => {
        assert(
            property(cents, rate, currency, (value, exchangeRate, code) => {
                const amount = value / 100;
                const amountUsd = computeAmountUSD({
                    baseAmount: amount,
                    date: "2026-01-15",
                    exchangeRate,
                    exchangeRateType: "official",
                });
                const back = convertFromUsd(amountUsd, exchangeRate, code);

                expect(Number.isFinite(amountUsd)).toBeTruthy();
                expect(Number.isFinite(back)).toBeTruthy();
                expect(Math.abs(back - amount)).toBeLessThanOrEqual(10 ** -decimalsFor(code));
            })
        );
    });
});
