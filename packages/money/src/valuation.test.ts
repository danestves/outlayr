import { describe, expect, it } from "vite-plus/test";

import { buildRateTable, valueExactIn } from "./valuation";

const rates = buildRateTable(
    [{ date: "2026-06-01", quote: "VES", rate: 40 }],
    [
        { date: "2026-07-01", quote: "VES", rate: 380, rateType: "binance" },
        { date: "2026-07-10", quote: "VES", rate: 400, rateType: "binance" },
        { date: "2026-07-01", quote: "VES", rate: 390, rateType: "binance_usdc" },
        { date: "2026-07-10", quote: "VES", rate: 405, rateType: "binance_usdc" },
    ]
);

describe(valueExactIn, () => {
    it("values a USDT row in VES at that day's binance P2P row, not a newer one", () => {
        expect(
            valueExactIn({ amount: 10, amountUsd: null, currency: "USDT", dateKey: "2026-07-05" }, "VES", rates)
        ).toBe(3800);
    });

    it("falls back to the official VES rate when no P2P row reaches the day", () => {
        expect(
            valueExactIn({ amount: 10, amountUsd: null, currency: "USDT", dateKey: "2026-06-30" }, "VES", rates)
        ).toBe(400);
    });

    it("values a USDC row with binance_usdc rows, not USDT's", () => {
        expect(
            valueExactIn({ amount: 10, amountUsd: null, currency: "USDC", dateKey: "2026-07-05" }, "VES", rates)
        ).toBe(3900);
    });

    it("treats either stablecoin and USD as the same amount", () => {
        expect(
            valueExactIn({ amount: 12.4, amountUsd: null, currency: "USDT", dateKey: "2026-07-05" }, "USD", rates)
        ).toBe(12.4);
        expect(
            valueExactIn({ amount: 12.4, amountUsd: 12.4, currency: "USD", dateKey: "2026-07-05" }, "USDT", rates)
        ).toBe(12.4);
    });

    it("keeps a stored six-place dollar value as it is, even past four billion", () => {
        const idr = buildRateTable([{ date: "2026-07-05", quote: "IDR", rate: 10_000 }]);
        const row = { amount: 1, amountUsd: 4_294_967_296.000011, currency: "EUR", dateKey: "2026-07-05" };
        expect(valueExactIn(row, "IDR", idr)).toBe(42_949_672_960_000.11);
    });

    it("reads a stored value finer than a micro-dollar as the native SQLite total does", () => {
        const gbp = buildRateTable([{ date: "2026-07-05", quote: "GBP", rate: 1 }]);
        const row = { amount: 1, amountUsd: 4.0349995, currency: "EUR", dateKey: "2026-07-05" };
        expect(valueExactIn(row, "GBP", gbp)).toBe(4.03);
    });
});
