import { describe, expect, it } from "vite-plus/test";

import { debtSides } from "./debt-rate";

const BCV = 1 / 245;

describe("the two sides of a debt across currencies", () => {
    it("fills it at that day's official rate and keeps that rate", () => {
        expect(
            debtSides({ accountCurrency: "VES", amount: 10_000, market: BCV, personCurrency: "USD", typed: 0 })
        ).toStrictEqual({
            amount: 10_000,
            rate: { type: "official", personPerAccount: BCV },
            theirAmount: 40.82,
        });
    });

    it("saves what the user typed as their own rate", () => {
        const side = debtSides({
            accountCurrency: "VES",
            amount: 10_000,
            market: BCV,
            personCurrency: "USD",
            typed: 42,
        });
        expect(side.theirAmount).toBe(42);
        expect(side.rate?.type).toBe("custom");
        expect(side.rate?.personPerAccount).toBeCloseTo(42 / 10_000, 12);
    });

    it("still reads as official when the typed amount is the one it filled in", () => {
        expect(
            debtSides({ accountCurrency: "VES", amount: 10_000, market: BCV, personCurrency: "USD", typed: 40.82 }).rate
        ).toStrictEqual({
            type: "official",
            personPerAccount: BCV,
        });
    });

    it("leaves it empty without a rate, so the debt can't save on a guess", () => {
        expect(
            debtSides({ accountCurrency: "VES", amount: 10_000, market: null, personCurrency: "USD", typed: 0 })
        ).toStrictEqual({
            amount: 10_000,
            rate: null,
            theirAmount: 0,
        });
    });

    it("fills the account's side when only the person's was typed, keeping the typed amount exact", () => {
        expect(
            debtSides({ accountCurrency: "USD", amount: 0, market: 245, personCurrency: "VES", typed: 800 })
        ).toStrictEqual({
            amount: 3.27,
            rate: { type: "official", personPerAccount: 245 },
            theirAmount: 800,
        });
    });

    it("gives no rate when the person's typed amount rounds to zero on the account's side", () => {
        expect(
            debtSides({ accountCurrency: "USD", amount: 0, market: 245, personCurrency: "VES", typed: 1 })
        ).toStrictEqual({ amount: 0, rate: null, theirAmount: 1 });
    });
});
