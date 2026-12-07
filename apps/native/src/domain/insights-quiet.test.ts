import { describe, expect, it } from "vite-plus/test";

import { quietAlternative } from "./insights-quiet";

describe("quietAlternative", () => {
    it("returns null on a window with no money at all, since there is nowhere to send anyone", () => {
        expect(quietAlternative("spent", { income: 0, spent: 0 })).toBeNull();
        expect(quietAlternative("net", { income: 0, spent: 0 })).toBeNull();
    });

    it("sends a quiet spend window to the income that window did hold", () => {
        expect(quietAlternative("spent", { income: 1200, spent: 0 })).toBe("income");
    });
});
