import { ConvexError } from "convex/values";
import { describe, expect, it } from "vite-plus/test";

import { closePaywall, currentPaywall, limitTriggerOf, openPaywall } from "./paywall-trigger";

const refusal = (limit: string) => new ConvexError({ code: "FREE_LIMIT_REACHED", limit });

describe("limitTriggerOf", () => {
    it("maps a free-limit refusal to the paywall trigger", () => {
        expect(limitTriggerOf(refusal("installmentApps"))).toBe("installment_apps");
        expect(limitTriggerOf(refusal("accounts"))).toBe("accounts");
        expect(limitTriggerOf(refusal("budgets"))).toBe("budgets");
        expect(limitTriggerOf(refusal("currencies"))).toBe("currencies");
        expect(limitTriggerOf(refusal("profiles"))).toBe("profiles");
    });

    it("stays null for every other failure", () => {
        expect(limitTriggerOf(new Error("refused"))).toBeNull();
        expect(limitTriggerOf(refusal("unknown"))).toBeNull();
        expect(limitTriggerOf(new ConvexError("Pro is required"))).toBeNull();
    });
});

describe("openPaywall", () => {
    it("keeps how the paywall was opened, since a refusal shows a dialog and a cap navigates", () => {
        openPaywall("currencies");
        expect(currentPaywall()).toStrictEqual({ trigger: "currencies", via: "plan" });
        openPaywall("budgets", "refused");
        expect(currentPaywall()).toStrictEqual({ trigger: "budgets", via: "refused" });
        closePaywall();
        expect(currentPaywall()).toBeNull();
    });
});
