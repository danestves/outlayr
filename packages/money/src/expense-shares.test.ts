import { describe, expect, it } from "vite-plus/test";

import { shareOut } from "./expense-shares";

const sum = (parts: readonly number[]) => parts.reduce((total, part) => total + part, 0);

describe("shareOut", () => {
    it("gives every open part the same amount", () => {
        expect(shareOut(60, [null, null, null], 2)).toStrictEqual([20, 20, 20]);
        expect(shareOut(10, [null, null], 2)).toStrictEqual([5, 5]);
    });

    it("hands odd minor units to the first open parts", () => {
        expect(shareOut(100, [null, null, null], 2)).toStrictEqual([33.34, 33.33, 33.33]);
        expect(shareOut(10, [null, null, null], 2)).toStrictEqual([3.34, 3.33, 3.33]);
        expect(shareOut(100, [null, null, null], 0)).toStrictEqual([34, 33, 33]);
        expect(shareOut(6, [null, null, null, null], 0)).toStrictEqual([2, 2, 1, 1]);
        expect(shareOut(10, [null, null, 1], 2)).toStrictEqual([4.5, 4.5, 1]);
    });

    it("fills only around the figures someone typed", () => {
        expect(shareOut(100, [null, 20, 20], 2)).toStrictEqual([60, 20, 20]);
        expect(shareOut(60, [null, 20, null], 2)).toStrictEqual([20, 20, 20]);
        expect(shareOut(60, [null, null, 20], 2)).toStrictEqual([20, 20, 20]);
    });

    it("rounds typed figures to the currency's precision", () => {
        expect(shareOut(10, [null, 3.333], 2)).toStrictEqual([6.67, 3.33]);
        expect(sum(shareOut(10, [null, 3.333], 2))).toBe(10);
    });

    it("always sums to the total at the requested precision", () => {
        expect(sum(shareOut(0.05, [null, null], 2))).toBe(0.05);
        expect(sum(shareOut(100, [null, null, null, null], 2))).toBe(100);
        expect(sum(shareOut(7.77, [null, null, null], 1))).toBeCloseTo(7.8);
    });

    it("goes negative when the fixed parts already pass the total", () => {
        expect(shareOut(60, [null, 40, 40], 2)).toStrictEqual([-20, 40, 40]);
        expect(shareOut(60, [null, null, 40, 40], 2)).toStrictEqual([-10, -10, 40, 40]);
        expect(shareOut(60, [null, 70], 2)).toStrictEqual([-10, 70]);
    });

    it("returns the typed figures when nothing is open", () => {
        expect(shareOut(60, [20, 20, 20], 2)).toStrictEqual([20, 20, 20]);
        expect(shareOut(60, [10, 20], 2)).toStrictEqual([10, 20]);
    });
});
