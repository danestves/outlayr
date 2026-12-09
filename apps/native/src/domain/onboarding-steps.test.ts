import { describe, expect, it } from "vite-plus/test";

import { nextAfterSpend } from "./onboarding-steps";

describe("nextAfterSpend", () => {
    it("sends a European to analytics with the amount typed", () => {
        expect(nextAfterSpend({ amount: 1800, europe: true })).toStrictEqual({
            params: { amount: "1800" },
            pathname: "/onboarding/analytics",
        });
    });

    it("sends everyone outside Europe to the plan, without an amount when none was typed", () => {
        expect(nextAfterSpend({ amount: 0, europe: false })).toStrictEqual({
            params: {},
            pathname: "/onboarding/plan",
        });
    });
});
