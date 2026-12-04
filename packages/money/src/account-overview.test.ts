import { describe, expect, it } from "vite-plus/test";

import { restate } from "./account-overview";
import { buildRateTable } from "./valuation";

const rates = buildRateTable(
    [{ date: "2026-06-01", quote: "VES", rate: 40 }],
    [{ date: "2026-07-01", quote: "VES", rate: 380, rateType: "binance" }]
);

describe(restate, () => {
    it("restates a USDT balance in VES at the P2P rate", () => {
        expect(restate(10, "USDT", "VES", "2026-07-05", rates)).toStrictEqual({ exact: true, value: 3800 });
    });

    it("restates a VES balance in USDT at the P2P rate, rounded to the coin", () => {
        expect(restate(100, "VES", "USDT", "2026-07-05", rates)).toStrictEqual({ exact: true, value: 0.26 });
    });
});
