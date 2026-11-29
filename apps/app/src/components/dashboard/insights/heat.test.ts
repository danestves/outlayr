import { describe, expect, it } from "vite-plus/test";

import { HEAT_CEIL, HEAT_FLOOR, heatRangeOf, heatShare, heatTint } from "./heat";

describe("heatRangeOf", () => {
    it("reads the span of the cells that hold a value", () => {
        expect(heatRangeOf([null, 40, 1850, 120])).toEqual({ max: 1850, min: 40 });
    });

    it("has no range when every cell is empty", () => {
        expect(heatRangeOf([null, null])).toBeNull();
    });
});

describe("heatShare", () => {
    it("puts the row's low end at the faintest tint and its high end at the strongest", () => {
        const range = { max: 900, min: 300 };

        expect([heatShare(300, range), heatShare(900, range)]).toEqual([HEAT_FLOOR, HEAT_CEIL]);
    });

    it("keeps a row with no range at its faintest tint rather than its strongest", () => {
        expect(heatShare(1850, { max: 1850, min: 1850 })).toBe(HEAT_FLOOR);
    });

    it("does not tint a cell with nothing in it", () => {
        expect([heatShare(null, { max: 2, min: 1 }), heatShare(1, null)]).toEqual([null, null]);
    });

    it("mixes the row's colour at the share it earned", () => {
        expect(heatTint("#c2371b", 900, { max: 900, min: 300 })).toBe(
            `color-mix(in oklab, #c2371b ${HEAT_CEIL}%, transparent)`
        );
    });
});
