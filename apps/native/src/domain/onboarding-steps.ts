import type { Href } from "expo-router";

export interface AfterSpendInput {
    amount: number | null;
}

/** After the month's figure: the consent step, then the plan. */
export function nextAfterSpend({ amount }: AfterSpendInput): Href {
    const params = amount === null || amount <= 0 ? {} : { amount: String(amount) };
    return { params, pathname: "/onboarding/analytics" };
}
