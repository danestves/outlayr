import { describe, expect, it } from "vite-plus/test";

import { capOf, countOf, usageRowOf } from "./plan-reason";
import type { PlanCounts } from "./plan-usage";

const COUNTS: PlanCounts = {
    accounts: 4,
    budgets: 2,
    captures: 12,
    currencies: 2,
    installmentApps: 1,
    payoffPlans: 2,
};

describe("usageRowOf", () => {
    it("marks the row each refusal came from, with people under accounts", () => {
        expect(usageRowOf("accounts")).toBe("accounts");
        expect(usageRowOf("people")).toBe("accounts");
        expect(usageRowOf("budgets")).toBe("budgets");
        expect(usageRowOf("currencies")).toBe("currencies");
        expect(usageRowOf("installment_apps")).toBe("installmentApps");
        expect(usageRowOf("payoff_plans")).toBe("payoffPlans");
        expect(usageRowOf("captures")).toBe("captures");
    });

    it("marks no row when the reason is a page status line instead", () => {
        expect(usageRowOf("profiles")).toBeNull();
        expect(usageRowOf("import")).toBeNull();
        expect(usageRowOf("unknown")).toBeNull();
        expect(usageRowOf(undefined)).toBeNull();
    });
});

describe("countOf", () => {
    it("reads the same count the row shows", () => {
        expect(countOf("accounts", COUNTS)).toBe(4);
        expect(countOf("people", COUNTS)).toBe(4);
        expect(countOf("budgets", COUNTS)).toBe(2);
        expect(countOf("captures", COUNTS)).toBe(12);
        expect(countOf("currencies", COUNTS)).toBe(2);
        expect(countOf("installment_apps", COUNTS)).toBe(1);
        expect(countOf("payoff_plans", COUNTS)).toBe(2);
    });

    it("has no count for a profile, which is Pro only", () => {
        expect(capOf("profiles")).toBeNull();
        expect(countOf("profiles", COUNTS)).toBeNull();
    });
});
