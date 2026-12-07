import { describe, expect, it } from "vite-plus/test";

import { median } from "./stats";

describe("median", () => {
    it("sorts numerically, not lexicographically", () => {
        expect(median([9, 10, 80])).toBe(10);
    });
});
