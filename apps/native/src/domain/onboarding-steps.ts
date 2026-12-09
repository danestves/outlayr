import type { Href } from "expo-router";

export interface AfterSpendInput {
    amount: number | null;
    europe: boolean;
}

/** After the month's figure: analytics in Europe, the plan elsewhere. */
export function nextAfterSpend({ amount, europe }: AfterSpendInput): Href {
    const params = amount === null || amount <= 0 ? {} : { amount: String(amount) };
    if (europe) {
        return { params, pathname: "/onboarding/analytics" };
    }
    return { params, pathname: "/onboarding/plan" };
}
