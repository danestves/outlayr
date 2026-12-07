import { grownBalance } from "@outlayr/money/fixed-yield";
import { describe, expect, it } from "vite-plus/test";

import { projectedBalanceSeries } from "./fixed-yield-projection";

const NOW = new Date("2026-08-10T12:00:00Z");
const TODAY = "2026-08-10";

function series(maturity: Date | null, annualYield: number | null = 0.045) {
    return projectedBalanceSeries({ date: TODAY, value: 10_000 }, annualYield, maturity, NOW);
}

describe("projectedBalanceSeries", () => {
    it("stops on the maturity day and grows from the last real balance", () => {
        const points = series(new Date("2026-08-20T12:00:00Z"));
        expect(points).toHaveLength(10);
        expect(points.at(-1)).toStrictEqual({
            date: "2026-08-20",
            value: grownBalance(10_000, 0.045, 10),
        });
    });
});
