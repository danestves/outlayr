import { describe, expect, it } from "vite-plus/test";

import { sparklineSeries } from "./log-sparkline";
import { sparklineLabelKey, sparklineTrendKey } from "./sparkline-trend";

const NOW = new Date("2026-07-30T13:00:00");

const SPIKE = [{ amount: 200, date: new Date("2026-07-27T09:00:00"), income: false }];

function amounts(measure: "in" | "out" | "net") {
    return sparklineSeries(SPIKE, measure, "week", NOW).map((point) => point.amount);
}

describe("sparklineTrendKey", () => {
    it("reads a series that closed where it opened as flat, however it wandered", () => {
        expect(sparklineTrendKey([30, 90, 5, 30])).toBe("insights.trend.flat");
    });
});

describe("sparklineLabelKey", () => {
    it("does not read a direction off Out, whose ends are pinned to zero", () => {
        expect([amounts("out")[0], amounts("out").at(-1)]).toStrictEqual([0, 0]);
        expect(sparklineTrendKey(amounts("out"))).toBe("insights.trend.flat");
        expect(sparklineLabelKey("out", amounts("out"), false)).toBe("insights.trend.dailyTotals");
    });
});
