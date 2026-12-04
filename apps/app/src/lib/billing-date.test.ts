import { describe, expect, it } from "vite-plus/test";

import { billingDate } from "./billing-date";

describe("billingDate", () => {
    it("keeps a renewal just after UTC midnight on the UTC day in any process zone", () => {
        const at = Date.parse("2026-12-04T01:30:00Z");
        const zone = process.env.TZ;
        try {
            process.env.TZ = "America/Caracas";
            expect(billingDate(at, "en-US", "UTC")).toBe("Dec 4, 2026");
        } finally {
            process.env.TZ = zone;
        }
    });

    it("reads a ledger zone when the caller names one", () => {
        expect(billingDate(Date.parse("2026-12-04T01:30:00Z"), "en-US", "America/Caracas")).toBe("Dec 3, 2026");
    });
});
