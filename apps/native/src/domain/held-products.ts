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

export interface HeldProduct {
    /** Null for a grant outside the catalog, such as a promotional Pro. */
    readonly plan: HeldPlan | null;
    readonly productId: string;
    readonly status: ProStatus | null;
}

// Pro + Banking is one product behind both entitlements, so it lists once.
export function heldProducts(active: Readonly<Record<string, ActiveTerm | undefined>>): HeldProduct[] {
    const byProduct = new Map<string, HeldProduct>();
    for (const term of [active.pro, active.banking]) {
        if (term === undefined) {
            continue;
        }
        const productId = term.productPlanIdentifier
            ? `${term.productIdentifier}:${term.productPlanIdentifier}`
            : term.productIdentifier;
        if (!byProduct.has(productId)) {
            byProduct.set(productId, { plan: planOfProduct(productId), productId, status: proStatusOf(term) });
        }
    }
    return [...byProduct.values()];
}
