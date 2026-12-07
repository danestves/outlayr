import { describe, expect, it } from "vite-plus/test";

import { applyMove, slotAt } from "./reorder";

describe("applyMove", () => {
    it("moves an item forward past its own removal point", () => {
        expect(applyMove(["a", "b", "c", "d"], [0], 3)).toStrictEqual(["b", "c", "a", "d"]);
    });
});

describe("slotAt", () => {
    it("crosses into the next slot once the row covers half of it", () => {
        expect(slotAt(27, 56, 4)).toBe(0);
        expect(slotAt(28, 56, 4)).toBe(1);
        expect(slotAt(-27, 56, 4)).toBe(0);
    });
});
