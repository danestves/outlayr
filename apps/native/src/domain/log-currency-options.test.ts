import { describe, expect, it } from "vite-plus/test";

import { logCurrencyOptions } from "./log-currency-options";

describe("logCurrencyOptions", () => {
    it("leads with the ledger's currency whatever the period produced", () => {
        expect(
            logCurrencyOptions({
                favourites: [],
                global: "USD",
                produced: ["JPY", "EUR", "USD"],
            })
        ).toStrictEqual(["USD", "JPY", "EUR"]);
    });

    it("collapses codes that differ only in case, keeping the first spelling", () => {
        expect(
            logCurrencyOptions({
                favourites: ["USD", "eur"],
                global: "usd",
                produced: ["EUR"],
            })
        ).toStrictEqual(["usd", "eur"]);
    });

    describe("when a favourite cannot be reached", () => {
        const reaches =
            (...codes: string[]) =>
            (code: string) =>
                codes.includes(code);

        it("drops a favourite no rate can express a figure in", () => {
            expect(
                logCurrencyOptions({
                    convertible: reaches("JPY"),
                    favourites: ["CHF", "JPY"],
                    global: "EUR",
                    produced: [],
                })
            ).toStrictEqual(["EUR", "JPY"]);
        });
    });
});
