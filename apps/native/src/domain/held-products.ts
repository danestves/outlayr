import { planOfProduct } from "@outlayr/money/pro-catalog";
import type { HeldPlan } from "@outlayr/money/pro-catalog";

import { proStatusOf } from "./pro-status";
import type { ProStatus } from "./pro-status";

interface ActiveTerm {
    readonly expirationDateMillis: number | null;
    readonly periodType: string;
    readonly productIdentifier: string;
    readonly productPlanIdentifier?: string | null;
    readonly willRenew: boolean;
}

interface SubscriptionTerm {
    readonly expiresDate: string | null;
    readonly isActive: boolean;
    readonly periodType: string;
    readonly productIdentifier: string;
    /** The Android bridge can send it, though the shared typings omit it. */
    readonly productPlanIdentifier?: string | null;
    readonly willRenew: boolean;
}

interface Purchases {
    readonly entitlements: { readonly active: Readonly<Record<string, ActiveTerm | undefined>> };
    readonly nonSubscriptionTransactions: readonly { readonly productIdentifier: string }[];
    readonly subscriptionsByProductIdentifier: Readonly<Record<string, SubscriptionTerm>>;
}

export interface HeldProduct {
    /** Null for a grant outside the catalog, such as a promotional Pro. */
    readonly plan: HeldPlan | null;
    readonly productId: string;
    readonly status: ProStatus | null;
}

/** Play names a product `subscription:basePlan`; the entitlement carries the base plan separately. */
export const productIdOf = (term: Pick<ActiveTerm, "productIdentifier" | "productPlanIdentifier">) =>
    term.productPlanIdentifier ? `${term.productIdentifier}:${term.productPlanIdentifier}` : term.productIdentifier;

const subscriptionOf = (productId: string) => productId.split(":")[0] ?? productId;

// Entitlements name one product each, so a second active subscription would hide; the purchase records list it.
// Pro + Banking is one product behind both entitlements, so it lists once.
export function heldProducts({
    entitlements,
    nonSubscriptionTransactions,
    subscriptionsByProductIdentifier,
}: Purchases): HeldProduct[] {
    const byProduct = new Map<string, HeldProduct>();
    const add = (productId: string, status: ProStatus | null) => {
        const known = [...byProduct.keys()].some((held) => subscriptionOf(held) === subscriptionOf(productId));
        if (!known) {
            byProduct.set(productId, { plan: planOfProduct(productId), productId, status });
        }
    };
    for (const term of [entitlements.active.pro, entitlements.active.banking]) {
        if (term !== undefined) {
            add(productIdOf(term), proStatusOf(term));
        }
    }
    for (const term of Object.values(subscriptionsByProductIdentifier)) {
        if (term.isActive) {
            const expirationDateMillis = term.expiresDate === null ? null : Date.parse(term.expiresDate);
            add(productIdOf(term), proStatusOf({ ...term, expirationDateMillis }));
        }
    }
    for (const { productIdentifier } of nonSubscriptionTransactions) {
        if (planOfProduct(productIdentifier)?.period === "lifetime") {
            add(productIdentifier, { kind: "lifetime" });
        }
    }
    return [...byProduct.values()];
}
