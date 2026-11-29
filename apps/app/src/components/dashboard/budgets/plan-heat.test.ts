import { describe, expect, it } from "vite-plus/test";

import {
    AHEAD_DIM,
    cellValueOf,
    isEmptyValue,
    OVER_SHADE_CEIL,
    OVER_SHADE_FLOOR,
    shadeOf,
    shadeTint,
    UNDER_SHADE,
} from "./plan-heat";

const entry = { actual: 120, planned: 200, projected: 240 };

describe("cellValueOf", () => {
    it("reads what happened in a closed month, the projection now, and the plan ahead", () => {
        expect(cellValueOf("closed", entry)).toBe(120);
        expect(cellValueOf("current", entry)).toBe(240);
        expect(cellValueOf("ahead", entry)).toBe(200);
    });

    it("leaves a month the category never touched empty", () => {
        expect(cellValueOf("ahead", undefined)).toBeNull();
    });
});

describe("shadeOf", () => {
    it("keeps a month at or under its plan on the calm tint", () => {
        expect(shadeOf(120, 200)).toEqual({ strength: UNDER_SHADE, tone: "under" });
        expect(shadeOf(200, 200)).toEqual({ strength: UNDER_SHADE, tone: "under" });
    });

    it("leaves a month with nothing in it unshaded", () => {
        expect(shadeOf(0, 200)).toBeNull();
    });

    it("starts the spend tint at the first dollar over the plan", () => {
        expect(shadeOf(200.5, 200)).toEqual({ strength: OVER_SHADE_FLOOR, tone: "over" });
    });

    it("heats the spend tint up to double the plan and no further", () => {
        expect(shadeOf(300, 200)?.strength).toBe((OVER_SHADE_FLOOR + OVER_SHADE_CEIL) / 2);
        expect(shadeOf(400, 200)?.strength).toBe(OVER_SHADE_CEIL);
        expect(shadeOf(99_999, 200)?.strength).toBe(OVER_SHADE_CEIL);
    });

    it("stays neutral without a plan to shade against", () => {
        expect(shadeOf(120, 0)).toBeNull();
        expect(shadeOf(null, 200)).toBeNull();
    });
});

describe("isEmptyValue", () => {
    it("counts a month with nothing logged as empty, but not a real figure", () => {
        expect(isEmptyValue(null)).toBe(true);
        expect(isEmptyValue(0)).toBe(true);
        expect(isEmptyValue(0.5)).toBe(false);
        expect(isEmptyValue(-20)).toBe(false);
    });
});

describe("shadeTint", () => {
    it("dims a forecast month and leaves a settled one at full strength", () => {
        expect(shadeTint({ strength: 40, tone: "over" })).toContain("40%");
        expect(shadeTint({ strength: 40, tone: "over" }, true)).toContain(`${Math.round(40 * AHEAD_DIM)}%`);
    });
});
