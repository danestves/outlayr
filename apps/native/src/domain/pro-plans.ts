import { decimalsFor } from "@outlayr/money/currency";
import { OFFERS, planOfProduct } from "@outlayr/money/pro-catalog";
import type { Period, SoldPeriod, SoldTier } from "@outlayr/money/pro-catalog";
import { roundMoney } from "@outlayr/money/round";
import type { PurchasesPackage } from "react-native-purchases";

export interface Plan {
    offer: PurchasesPackage;
    period: SoldPeriod;
    perMonth: string | null;
    priceString: string;
    savingsPercent: number | null;
    tier: SoldTier;
}

export type Plans = Readonly<Record<SoldTier, readonly Plan[]>>;

export const NO_PLANS: Plans = { pro: [], pro_banking: [] };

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
    const found = new Map<`${SoldTier}:${Period}`, PurchasesPackage>();
    for (const offer of packages) {
        const held = FOR_SALE.has(offer.product.identifier) ? planOfProduct(offer.product.identifier) : null;
        // FOR_SALE holds sold offers only; the banking check narrows the tier for the map key.
        if (held === null || held.tier === "banking" || found.has(`${held.tier}:${held.period}`)) {
            continue;
        }
        found.set(`${held.tier}:${held.period}`, offer);
    }
    const tierPlans = (tier: SoldTier): Plan[] => {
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
    return { pro: tierPlans("pro"), pro_banking: tierPlans("pro_banking") };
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
