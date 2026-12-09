import { describe, expect, it } from "vite-plus/test";

import { nextAfterSpend } from "./onboarding-steps";

describe("nextAfterSpend", () => {
    it("sends anyone who has not answered the AI question to smart features first", () => {
        expect(nextAfterSpend({ aiConsentAnswered: false, amount: 1800, europe: false })).toStrictEqual({
            params: { amount: "1800" },
            pathname: "/onboarding/smart-features",
        });
    });

    it("sends a European who already answered to analytics", () => {
        expect(nextAfterSpend({ aiConsentAnswered: true, amount: null, europe: true })).toStrictEqual({
            params: {},
            pathname: "/onboarding/analytics",
        });
    });

    it("sends everyone outside Europe who answered to the plan, without an amount when none was typed", () => {
        expect(nextAfterSpend({ aiConsentAnswered: true, amount: 0, europe: false })).toStrictEqual({
            params: {},
            pathname: "/onboarding/plan",
        });
    });
});
