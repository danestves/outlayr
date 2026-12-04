import { describe, expect, it } from "vite-plus/test";

import { normalizeCode } from "./code";

describe("normalizeCode", () => {
    it("keeps six digits when a pasted code carries separators", () => {
        expect(normalizeCode("476 282")).toBe("476282");
        expect(normalizeCode("476-2829")).toBe("476282");
    });
});
