import { describe, expect, it } from "vite-plus/test";

import { nextAfterSpend } from "./onboarding-steps";

describe("nextAfterSpend", () => {
    it("sends everyone to the consent step with the amount typed", () => {
        expect(nextAfterSpend({ amount: 1800 })).toStrictEqual({
            params: { amount: "1800" },
            pathname: "/onboarding/analytics",
        });
    });

    it("carries on without an amount when none was typed", () => {
        expect(nextAfterSpend({ amount: 0 })).toStrictEqual({
            params: {},
            pathname: "/onboarding/analytics",
        });
    });
});
