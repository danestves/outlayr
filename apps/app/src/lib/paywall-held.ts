import type { Period, SoldTier, Tier } from "@outlayr/money/pro-catalog";

import { HELD_STATES } from "./billing";

export interface HeldView {
    readonly canSwitch: boolean;
    /** The compare column that reads "Your plan", or null when the tier is unknown. */
    readonly column: SoldTier | null;
    readonly period: Period | null;
    /** False when the plan's price pays for Pro alone and a banking add-on pays for the rest. */
    readonly priceCoversColumn: boolean;
}

export function heldViewOf({
    addOn,
    period,
    store,
    tier,
}: {
    addOn: { readonly state: string } | null;
    period: Period | null;
    store: string | null;
    tier: Tier | null;
}): HeldView {
    const heldBanking = addOn !== null && HELD_STATES.has(addOn.state);
    const banking = heldBanking || tier === "banking" || tier === "pro_banking";
    let column: SoldTier | null = null;
    if (tier !== null) {
        column = banking ? "pro_banking" : "pro";
    }
    return {
        canSwitch: store === "stripe" && tier === "pro" && !heldBanking,
        column,
        period,
        priceCoversColumn: !(tier === "pro" && heldBanking),
    };
}
