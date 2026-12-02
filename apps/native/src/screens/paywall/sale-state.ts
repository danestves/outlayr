import type { HeldPlan, SoldTier } from "@outlayr/money/pro-catalog";

import type { Plans } from "@/domain/pro-plans";

// upgrade moves a Pro subscription without bank sync to Pro + Banking.
export type PaywallMode = "buy" | "pro" | "upgrade";

interface ModeInput {
    banking: boolean;
    held: HeldPlan | null;
    isPro: boolean;
    plans: Plans | null;
    /** The subscription was bought on the store this device buys from. */
    sameStore: boolean;
}

export function paywallModeOf({ banking, held, isPro, plans, sameStore }: ModeInput): PaywallMode {
    if (!isPro) {
        return "buy";
    }
    if (banking || held?.tier !== "pro") {
        return "pro";
    }
    // A lifetime owner has nothing left to sell, and another store cannot replace the subscription.
    if (held.period === "lifetime" || !sameStore) {
        return "pro";
    }
    return plans === null || plans.pro_banking.length > 0 ? "upgrade" : "pro";
}

/** A Pro owner lands on their plan statement unless they came for, or asked for, the offer. */
export function entryModeOf(offer: PaywallMode, isPro: boolean, offerOpen: boolean): PaywallMode {
    return isPro && !offerOpen ? "pro" : offer;
}

/** The tiers each mode shows as tiles, in order. */
export function tiersOf(mode: PaywallMode, plans: Plans | null): SoldTier[] {
    if (mode === "upgrade") {
        return ["pro", "pro_banking"];
    }
    if (mode === "pro" || plans === null) {
        return [];
    }
    return (["pro", "pro_banking"] as const).filter((tier) => plans[tier].length > 0);
}

/** The tiers a mode can actually charge for. */
export const buyableTiers = (mode: PaywallMode, plans: Plans | null): SoldTier[] =>
    tiersOf(mode, plans).filter(
        (tier) => (plans?.[tier].length ?? 0) > 0 && (mode !== "upgrade" || tier === "pro_banking")
    );

interface SaleInput {
    failed: boolean;
    mode: PaywallMode;
    noCloud: boolean;
    plans: Plans | null;
}

export function saleStateOf({ failed, mode, noCloud, plans }: SaleInput) {
    if (mode === "pro") {
        return "pro";
    }
    if (noCloud) {
        return "no_cloud";
    }
    if (failed) {
        return "plans_failed";
    }
    if (plans === null) {
        return "loading";
    }
    return buyableTiers(mode, plans).length === 0 ? "no_plans" : "ready";
}
