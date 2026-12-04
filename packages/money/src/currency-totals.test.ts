import { describe, expect, it } from "vite-plus/test";

import { cellFigures, toCells } from "./currency-totals";
import { buildRateTable } from "./valuation";

const rates = buildRateTable(
    [{ date: "2026-06-01", quote: "VES", rate: 40 }],
    [
        { date: "2026-07-01", quote: "VES", rate: 380, rateType: "binance" },
        { date: "2026-07-10", quote: "VES", rate: 400, rateType: "binance" },
    ]
);

const entry = (date: number, amount: number) => ({
    amount,
    amountUsd: amount,
    currency: "USDT",
    date: new Date(Date.UTC(2026, 6, date)),
    income: true,
});

describe(cellFigures, () => {
    it("converts USDT cells in a VES ledger at each day's P2P rate", () => {
        const figures = cellFigures(toCells([entry(5, 10), entry(12, 10)]), "VES", rates);
        expect(figures).toStrictEqual([{ count: 2, currencyCode: "VES", expense: 0, income: 7800 }]);
    });
});
