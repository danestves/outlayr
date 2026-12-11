import { describe, expect, it } from "vite-plus/test";

import { noticeKey, POLICY_NOTICES } from "./legal";

describe("a policy notice key", () => {
    it("stays the one production stored when the December 11 privacy notice was emailed, so nobody gets it twice", () => {
        const moved = POLICY_NOTICES.find(
            ({ document, effectiveAtMs }) => document === "privacy" && effectiveAtMs === Date.UTC(2026, 11, 11)
        );
        expect(moved && noticeKey(moved)).toBe(`privacy:${Date.UTC(2026, 11, 14)}`);
        expect(new Set(POLICY_NOTICES.map(noticeKey)).size).toBe(POLICY_NOTICES.length);
    });
});
