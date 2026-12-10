import { describe, expect, it } from "vite-plus/test";

import { planEventBody, planProperties } from "./proAnalytics";

describe("plan properties", () => {
    it("unsets every pro_* key when the user is free, so a lapsed plan cannot stick", () => {
        const body = planEventBody(planProperties(null, null, false));

        expect(body.$set).toStrictEqual({ plan: "free" });
        expect(body.$unset).toStrictEqual([
            "pro_expires_at",
            "pro_period",
            "pro_product",
            "pro_sandbox",
            "pro_source",
            "pro_tier",
            "pro_trial",
        ]);
    });

    it("names PRO_ACCOUNTS as the source, so an email grant is not read as a store purchase", () => {
        expect(planProperties(null, null, true)).toMatchObject({
            plan: "pro",
            pro_sandbox: false,
            pro_source: "pro_accounts",
            pro_trial: false,
        });
    });
});
