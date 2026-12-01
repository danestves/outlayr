import { decimalsFor } from "@outlayr/money/currency";
import { OFFERS, planOfProduct } from "@outlayr/money/pro-catalog";
import type { Period, SoldPeriod, Tier } from "@outlayr/money/pro-catalog";
import { roundMoney } from "@outlayr/money/round";
import type { PurchasesPackage } from "react-native-purchases";

export interface Plan {
    offer: PurchasesPackage;
    period: SoldPeriod;
    perMonth: string | null;
    priceString: string;
    savingsPercent: number | null;
    tier: Tier;
}

export type Plans = Readonly<Record<Tier, readonly Plan[]>>;

export const NO_PLANS: Plans = { banking: [], pro: [], pro_banking: [] };

const ORDER = ["annual", "monthly"] as const satisfies readonly SoldPeriod[];

function savingsAgainstMonthly(annual: PurchasesPackage, monthly: PurchasesPackage | undefined): number | null {
    if (monthly === undefined) {
        return null;
    }
    const twelveMonths = monthly.product.price * 12;
    if (twelveMonths <= 0) {
        return null;
    }
    const saved = Math.round((1 - annual.product.price / twelveMonths) * 100);
    return saved > 0 ? saved : null;
}

// Retired products still map to a plan for their owners, but only catalog offers are sold.
const FOR_SALE: ReadonlySet<string> = new Set(
    Object.values(OFFERS).flatMap(({ playProduct, storeProduct }) => [playProduct, storeProduct])
);

// Keyed by store product, not package type: one offering carries a yearly Pro and a yearly Pro + Banking.
export function readPlans(packages: readonly PurchasesPackage[]): Plans {
    const found = new Map<`${Tier}:${Period}`, PurchasesPackage>();
    for (const offer of packages) {
        const held = FOR_SALE.has(offer.product.identifier) ? planOfProduct(offer.product.identifier) : null;
        if (held !== null && !found.has(`${held.tier}:${held.period}`)) {
            found.set(`${held.tier}:${held.period}`, offer);
        }
    }
    const tierPlans = (tier: Tier): Plan[] => {
        const monthly = found.get(`${tier}:monthly`);
        return ORDER.flatMap((period) => {
            const offer = found.get(`${tier}:${period}`);
            if (offer === undefined) {
                return [];
            }
            return [
                {
                    offer,
                    period,
                    perMonth: offer.product.pricePerMonthString,
                    priceString: offer.product.priceString,
                    savingsPercent: period === "annual" ? savingsAgainstMonthly(offer, monthly) : null,
                    tier,
                },
            ];
        });
    };
    return { banking: tierPlans("banking"), pro: tierPlans("pro"), pro_banking: tierPlans("pro_banking") };
}

export interface ProCost {
    currency: string;
    monthly: number;
}

export function heldPlan(plans: Plans, productId: string | null): Plan | null {
    if (productId === null) {
        return null;
    }
    const held = [...plans.pro, ...plans.pro_banking];
    return held.find((plan) => plan.offer.product.identifier === productId) ?? null;
}

export function monthlyCost({ offer, period }: Plan): ProCost {
    const { currencyCode, price } = offer.product;
    return {
        currency: currencyCode,
        monthly: period === "annual" ? roundMoney(price / 12, decimalsFor(currencyCode)) : price,
    };
}

/**
 * What the store charges for a product still in the offering. Null once it stops being sold, so a retired
 * plan shows its date without a price.
 */
export function priceOfProduct(plans: Plans | null, productId: string | null): string | null {
    if (plans === null || productId === null) {
        return null;
    }
    for (const tier of ["pro", "pro_banking", "banking"] as const) {
        const plan = plans[tier].find((entry) => entry.offer.product.identifier === productId);
        if (plan !== undefined) {
            return plan.priceString;
        }
    }
    return null;
}
