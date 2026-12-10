import { Period, planOfProduct, Tier } from "@outlayr/money/pro-catalog";
import type { Entitlement, Subscription } from "convex-revenuecat";
import * as Schema from "effect/Schema";

export const ProSource = Schema.Literals([
    "amazon",
    "app_store",
    "external",
    "galaxy",
    "mac_app_store",
    "paddle",
    "play_store",
    "pro_accounts",
    "promotional",
    "rc_billing",
    "roku",
    "stripe",
    "test_store",
    "unknown",
    "unknown_store",
]);
export type ProSource = typeof ProSource.Type;

export const PlanProperties = Schema.Struct({
    plan: Schema.Literals(["pro", "free"]),
    pro_expires_at: Schema.NullOr(Schema.String),
    pro_period: Schema.NullOr(Period),
    pro_product: Schema.NullOr(Schema.String),
    pro_sandbox: Schema.NullOr(Schema.Boolean),
    pro_source: Schema.NullOr(ProSource),
    pro_tier: Schema.NullOr(Tier),
    pro_trial: Schema.NullOr(Schema.Boolean),
});
export type PlanProperties = typeof PlanProperties.Type;

export interface PlanEventBody {
    readonly $set: Readonly<Record<string, boolean | string>>;
    readonly $unset: readonly string[];
}

type ActiveEntitlement = Pick<Entitlement, "expiresAtMs" | "isSandbox" | "productId" | "store">;
type ActiveSubscription = Pick<Subscription, "periodType">;

// RevenueCat stores are SCREAMING_CASE; PostHog breakdowns read better in lower case, and a new store falls back to
// "unknown" rather than inventing a value the dashboard does not filter on.
const SOURCE_BY_STORE = new Map<string, ProSource>(
    ProSource.literals.map((source): [string, ProSource] => [source.toUpperCase(), source])
);

const FREE: PlanProperties = {
    plan: "free",
    pro_expires_at: null,
    pro_period: null,
    pro_product: null,
    pro_sandbox: null,
    pro_source: null,
    pro_tier: null,
    pro_trial: null,
};

export function planProperties(
    entitlement: ActiveEntitlement | null,
    subscription: ActiveSubscription | null,
    grantedByProAccounts: boolean
): PlanProperties {
    if (entitlement === null) {
        return grantedByProAccounts
            ? { ...FREE, plan: "pro", pro_sandbox: false, pro_source: "pro_accounts", pro_trial: false }
            : FREE;
    }
    const productId = entitlement.productId ?? null;
    const known = planOfProduct(productId);
    return {
        plan: "pro",
        pro_expires_at: entitlement.expiresAtMs == null ? null : new Date(entitlement.expiresAtMs).toISOString(),
        pro_period: known?.period ?? null,
        pro_product: productId,
        pro_sandbox: entitlement.isSandbox,
        pro_source: entitlement.store == null ? "unknown" : (SOURCE_BY_STORE.get(entitlement.store) ?? "unknown"),
        pro_tier: known?.tier ?? null,
        pro_trial: subscription?.periodType === "TRIAL",
    };
}

// PostHog keeps person properties until they are unset, so a lapse must name every pro_* key or the old plan sticks.
export function planEventBody(properties: PlanProperties): PlanEventBody {
    const set: Record<string, boolean | string> = {};
    const unset: string[] = [];
    for (const [key, value] of Object.entries(properties)) {
        if (value === null) {
            unset.push(key);
        } else {
            set[key] = value;
        }
    }
    return { $set: set, $unset: unset };
}
