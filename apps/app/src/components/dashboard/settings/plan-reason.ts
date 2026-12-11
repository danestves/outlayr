import { FREE_LIMITS } from "@/lib/free-limits";
import type { PaywallTrigger } from "@/lib/paywall-trigger";

import type { PlanCounts } from "./plan-usage";

export type UsageRow = "accounts" | "budgets" | "captures" | "currencies" | "installmentApps" | "payoffPlans";

const ROW_OF_TRIGGER: Partial<Record<PaywallTrigger, UsageRow>> = {
    accounts: "accounts",
    budgets: "budgets",
    captures: "captures",
    currencies: "currencies",
    installment_apps: "installmentApps",
    payoff_plans: "payoffPlans",
    people: "accounts",
};

/** The usage row a refusal came from, so the plan page marks the same cap the form named. */
export const usageRowOf = (reason: PaywallTrigger | undefined): UsageRow | null =>
    reason === undefined ? null : (ROW_OF_TRIGGER[reason] ?? null);

const CAP_OF_TRIGGER: Partial<Record<PaywallTrigger, number>> = {
    accounts: FREE_LIMITS.accounts,
    budgets: FREE_LIMITS.budgets,
    captures: FREE_LIMITS.captures,
    currencies: FREE_LIMITS.currencies,
    installment_apps: FREE_LIMITS.installmentApps,
    payoff_plans: FREE_LIMITS.payoffPlans,
    people: FREE_LIMITS.accounts,
};

export const capOf = (trigger: PaywallTrigger): number | null => CAP_OF_TRIGGER[trigger] ?? null;

export const countOf = (trigger: PaywallTrigger, counts: PlanCounts): number | null => {
    switch (trigger) {
        case "accounts":
        case "people": {
            return counts.accounts;
        }
        case "budgets": {
            return counts.budgets;
        }
        case "captures": {
            return counts.captures;
        }
        case "currencies": {
            return counts.currencies;
        }
        case "installment_apps": {
            return counts.installmentApps;
        }
        case "payoff_plans": {
            return counts.payoffPlans;
        }
        default: {
            return null;
        }
    }
};
