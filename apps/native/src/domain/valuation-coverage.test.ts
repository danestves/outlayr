import { buildRateTable } from "@outlayr/money/valuation";
import { describe, expect, it } from "vite-plus/test";

import { coverageOf } from "./valuation-coverage";

const RATES = buildRateTable([
    { date: "2025-06-01", quote: "EUR", rate: 0.9 },
    { date: "2025-07-01", quote: "EUR", rate: 0.92 },
]);

const row = (
    over: Partial<{
        amount: number;
        currency: string | null;
        amountUsd: number | null;
        date: Date;
    }> = {}
) => ({
    amount: 10,
    amountUsd: 11 as number | null,
    currency: "EUR" as string | null,
    date: new Date(Date.UTC(2025, 6, 15)),
    ...over,
});

describe("coverageOf", () => {
    it("counts an un-canonicalized row a later pull can still value as pending", () => {
        expect(coverageOf([row({ amountUsd: null })], "USD", RATES)).toStrictEqual({
            beyondRateHistory: 0,
            converted: 0,
            pending: 1,
        });
    });

    it("calls a row dated before its currency's oldest rate permanent", () => {
        const stepped = row({
            amountUsd: null,
            date: new Date(Date.UTC(2025, 2, 4)),
        });
        expect(coverageOf([stepped], "USD", RATES)).toStrictEqual({
            beyondRateHistory: 1,
            converted: 0,
            pending: 0,
        });
    });

    it("calls a row permanent when the display leg is the one that cannot reach", () => {
        const stepped = row({
            amountUsd: 10,
            currency: "USD",
            date: new Date(Date.UTC(2025, 2, 4)),
        });
        expect(coverageOf([stepped], "EUR", RATES)).toStrictEqual({
            beyondRateHistory: 1,
            converted: 0,
            pending: 0,
        });
    });
});
