import { decimalsFor } from "@outlayr/money/currency";
import { planOfProduct, SOLD_STORE_PRODUCTS } from "@outlayr/money/pro-catalog";
import type { Period, SoldPeriod, SoldTier } from "@outlayr/money/pro-catalog";
import { roundMoney } from "@outlayr/money/round";
import type { PurchasesPackage, SubscriptionOption } from "react-native-purchases";

export interface PlanTrial {
    readonly days: number;
    readonly option: SubscriptionOption | null;
}

export interface TrialContext {
    readonly annualTrialDays: number | null;
    readonly iosIneligible: ReadonlySet<string>;
    readonly playOfferTag: string | null;
    /** Play names its trial option; StoreKit attaches the intro offer to the product itself. */
    readonly store: "ios" | "android";
}

export interface Plan {
    offer: PurchasesPackage;
    period: SoldPeriod;
    perMonth: string | null;
    priceString: string;
    savingsPercent: number | null;
    tier: SoldTier;
    trial: PlanTrial | null;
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
const FOR_SALE: ReadonlySet<string> = new Set(SOLD_STORE_PRODUCTS);

// Play decides eligibility by only listing the trial offer for a buyer who never subscribed here.
function trialOf(
    offer: PurchasesPackage,
    period: SoldPeriod,
    { annualTrialDays, iosIneligible, playOfferTag, store }: TrialContext
): PlanTrial | null {
    if (period !== "annual" || annualTrialDays === null) {
        return null;
    }
    if (store === "android") {
        const option = offer.product.subscriptionOptions?.find(
            (candidate) =>
                playOfferTag !== null && candidate.tags.includes(playOfferTag) && candidate.freePhase !== null
        );
        return option === undefined ? null : { days: annualTrialDays, option };
    }
    // StoreKit grants a trial SKU's intro offer at checkout even when the product fetch omits it, so the
    // offering's metadata decides and only a paid intro price or an ineligible buyer hides the trial.
    const { introPrice } = offer.product;
    const paidIntro = introPrice != null && introPrice.price !== 0;
    return paidIntro || iosIneligible.has(offer.product.identifier) ? null : { days: annualTrialDays, option: null };
}

// Keyed by store product, not package type: one offering carries a yearly Pro and a yearly Pro + Banking.
export function readPlans(packages: readonly PurchasesPackage[], trialContext: TrialContext): Plans {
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
                    trial: trialOf(offer, period, trialContext),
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
    const exact = held.find((plan) => plan.offer.product.identifier === productId);
    if (exact !== undefined) {
        return exact;
    }
    // A trial offering sells a duplicate yearly SKU, so the standard offering still holds the same plan and price.
    const known = planOfProduct(productId);
    return known === null
        ? null
        : (held.find((plan) => plan.tier === known.tier && plan.period === known.period) ?? null);
}

export function monthlyCost({ offer, period }: Plan): ProCost {
    const { currencyCode, price } = offer.product;
    return {
        currency: currencyCode,
        monthly: period === "annual" ? roundMoney(price / 12, decimalsFor(currencyCode)) : price,
    };
}
