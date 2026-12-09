import type { Href } from "expo-router";

export interface AfterSpendInput {
    amount: number | null;
    /** The consent step is asked everywhere; only Europe adds the analytics question after it. */
    aiConsentAnswered: boolean;
    europe: boolean;
}

/** After the month's figure: consent for everyone, then analytics in Europe and the plan elsewhere. */
export function nextAfterSpend({ amount, aiConsentAnswered, europe }: AfterSpendInput): Href {
    const params = amount === null || amount <= 0 ? {} : { amount: String(amount) };
    if (!aiConsentAnswered) {
        return { params, pathname: "/onboarding/smart-features" };
    }
    if (europe) {
        return { params, pathname: "/onboarding/analytics" };
    }
    return { params, pathname: "/onboarding/plan" };
}
