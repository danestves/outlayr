import { describe, expect, it } from "vite-plus/test";

import { selectedOrRenamed } from "./wide-split";

const KEYS = ["overall", "budget:b1", "category:c2"];
const RENAMED: Record<string, string> = { "category:c1": "budget:b1" };
const rename = (key: string) => RENAMED[key] ?? null;

describe("selectedOrRenamed", () => {
    it("keeps a pick whose row still exists", () => {
        expect(selectedOrRenamed("category:c2", KEYS, rename)).toBe("category:c2");
    });

    it("follows a category pick to the budget its saved limit created", () => {
        expect(selectedOrRenamed("category:c1", KEYS, rename)).toBe("budget:b1");
    });

    it("falls back to the first row when the pick was deleted", () => {
        expect(selectedOrRenamed("budget:gone", KEYS, rename)).toBe("overall");
    });

    it("falls back when the replacement row is not in this window", () => {
        expect(selectedOrRenamed("category:c1", ["overall", "category:c2"], rename)).toBe("overall");
    });
});
