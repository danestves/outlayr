import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const PaywallTrigger = Schema.Literals([
    "accounts",
    "app_icon",
    "autolog",
    "banks",
    "budgets",
    "captures",
    "currencies",
    "first_entry",
    "free_plan",
    "import",
    "installment_apps",
    "monthly_recap",
    "onboarding",
    "payoff_plans",
    "people",
    "profiles",
    "settings",
    "sync",
    "unknown",
    "usage",
    "webhooks",
]);

const readTrigger = Schema.decodeUnknownOption(PaywallTrigger);

export function paywallTriggerOf(param: string | string[] | undefined): typeof PaywallTrigger.Type {
    return Option.getOrElse(readTrigger(param), () => "unknown");
}

export function paywallHref(trigger: typeof PaywallTrigger.Type) {
    return { params: { trigger }, pathname: "/paywall" } as const;
}
