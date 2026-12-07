import { describe, expect, it } from "vite-plus/test";

import {
    INSIGHTS_MEASURE_ORDER,
    insightsMeasureFromStored,
    insightsMeasureIsPositive,
    insightsMeasureMagnitude,
    storedInsightsMeasure,
} from "./insights-measure";

const TOTALS = { income: 1200, spent: 500 };
const UNDERWATER = { income: 300, spent: 900 };

describe("stored round-trip", () => {
    it("survives a round-trip for every measure", () => {
        for (const measure of INSIGHTS_MEASURE_ORDER) {
            expect(insightsMeasureFromStored(storedInsightsMeasure(measure))).toBe(measure);
        }
    });
});

describe("insightsMeasureMagnitude", () => {
    it("reads each direction unsigned", () => {
        expect(insightsMeasureMagnitude("spent", TOTALS)).toBe(500);
        expect(insightsMeasureMagnitude("income", TOTALS)).toBe(1200);
        expect(insightsMeasureMagnitude("net", TOTALS)).toBe(700);
    });

    it("keeps a net magnitude positive when the window lost money", () => {
        expect(insightsMeasureMagnitude("net", UNDERWATER)).toBe(600);
    });
});

describe("insightsMeasureIsPositive", () => {
    it("signs net from the window itself", () => {
        expect(insightsMeasureIsPositive("net", TOTALS)).toBe(true);
        expect(insightsMeasureIsPositive("net", UNDERWATER)).toBe(false);
    });

    it("treats a break-even window as positive rather than negative", () => {
        expect(insightsMeasureIsPositive("net", { income: 100, spent: 100 })).toBe(true);
    });
});
