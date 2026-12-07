import { buildRateTable } from "@outlayr/money/valuation";
import { describe, expect, it } from "vite-plus/test";

import { binanceRateTypeOf, marketRateFor, transferRateOptions } from "./transfer-rate-options";

const RATES = buildRateTable([
    { date: "2026-08-01", quote: "VES", rate: 40.12 },
    { date: "2026-08-01", quote: "BRL", rate: 5.423 },
]);
const DAY = new Date(Date.UTC(2026, 7, 9));

describe("transferRateOptions", () => {
    it("offers no Binance reference on any other pair", () => {
        expect(transferRateOptions("USD", "MXN")).not.toContain("binance");
        expect(transferRateOptions("EUR", "VES")).not.toContain("binance");
        expect(transferRateOptions("VES", "VES")).not.toContain("binance");
    });
});

describe("binanceRateTypeOf", () => {
    it("prices a USDC pair with its own P2P table, never the USDT one", () => {
        expect(binanceRateTypeOf("USDC", "VES")).toBe("binance_usdc");
        expect(binanceRateTypeOf("VES", "USDC")).toBe("binance_usdc");
        expect(binanceRateTypeOf("USDT", "VES")).toBe("binance");
        expect(binanceRateTypeOf("USD", "VES")).toBe("binance");
    });
});

describe("marketRateFor", () => {
    it("crosses two non-USD currencies through their USD legs", () => {
        const rate = marketRateFor("BRL", "VES", DAY, RATES);
        expect(rate).toBeCloseTo(40.12 / 5.423, 6);
    });

    it("returns null when a currency has no rate that day", () => {
        expect(marketRateFor("USD", "JPY", DAY, RATES)).toBeNull();
    });

    it("returns null rather than a zero or negative rate", () => {
        const broken = buildRateTable([{ date: "2026-08-01", quote: "ZWL", rate: 0 }]);
        expect(marketRateFor("USD", "ZWL", DAY, broken)).toBeNull();
    });
});
