import { OFFERS } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import type { PurchasesPackage, SubscriptionOption } from "react-native-purchases";
import { describe, expect, it } from "vite-plus/test";

import { heldPlan, readPlans } from "./pro-plans";
import type { TrialContext } from "./pro-plans";

const APP = "com.tryoutlayr.app";
const CONTROL: TrialContext = { annualTrialDays: null, iosIneligible: new Set(), playOfferTag: null, store: "ios" };

interface Extra {
    readonly introPrice?: number | null;
    readonly options?: readonly SubscriptionOption[];
}

function offer(productId: string, price: number, packageType = "CUSTOM", extra: Extra = {}): PurchasesPackage {
    const { introPrice = null, options = [] } = extra;
    // SAFETY: `readPlans` reads only the product fields set here.
    return {
        identifier: productId,
        packageType,
        presentedOfferingContext: { offeringIdentifier: "trial", placementIdentifier: null, targetingContext: null },
        product: {
            currencyCode: "USD",
            identifier: productId,
            introPrice: introPrice === null ? null : { price: introPrice, priceString: `$${introPrice.toFixed(2)}` },
            price,
            pricePerMonthString: null,
            priceString: `$${price.toFixed(2)}`,
            subscriptionOptions: options,
        },
    } as unknown as PurchasesPackage;
}

const ios = (id: OfferId, price: number, packageType?: string, extra?: Extra) =>
    offer(OFFERS[id].storeProduct, price, packageType, extra);

const playOption = (tag: string | null, free = true, base = false): SubscriptionOption =>
    // SAFETY: `readPlans` reads tags, freePhase and isBasePlan only.
    ({
        freePhase: free ? { billingPeriod: { iso8601: "P3D" }, price: { amountMicros: 0 } } : null,
        isBasePlan: base,
        tags: tag === null ? [] : [tag],
    }) as unknown as SubscriptionOption;

const android = (tag: string, days: number): TrialContext => ({
    annualTrialDays: days,
    iosIneligible: new Set(),
    playOfferTag: tag,
    store: "android",
});

const apple = (days: number): TrialContext => ({
    annualTrialDays: days,
    iosIneligible: new Set(),
    playOfferTag: `trial-${days}d`,
    store: "ios",
});

describe("readPlans", () => {
    it("keeps a yearly Pro and a yearly Pro + Banking from one offering apart", () => {
        const plans = readPlans(
            [
                ios("pro_banking_annual", 59.99, "ANNUAL"),
                ios("pro_annual", 29.99, "ANNUAL"),
                ios("pro_monthly", 4.99, "MONTHLY"),
            ],
            CONTROL
        );

        expect(plans.pro.map((plan) => [plan.period, plan.priceString])).toStrictEqual([
            ["annual", "$29.99"],
            ["monthly", "$4.99"],
        ]);
        expect(plans.pro_banking.map((plan) => [plan.period, plan.priceString])).toStrictEqual([["annual", "$59.99"]]);
    });

    it("reads Play's subscription:base-plan ids", () => {
        const plans = readPlans([offer(OFFERS.pro_banking_monthly.playProduct, 9.99)], CONTROL);

        expect(plans.pro_banking.map((plan) => plan.period)).toStrictEqual(["monthly"]);
    });

    it("does not offer a retired add-on product for sale", () => {
        const plans = readPlans([offer("outlayr_banking:monthly", 2.99)], CONTROL);

        expect(plans.pro).toStrictEqual([]);
        expect(plans.pro_banking).toStrictEqual([]);
    });

    it("prices the yearly saving against the monthly plan of the same tier", () => {
        const plans = readPlans(
            [
                ios("pro_annual", 29.99),
                ios("pro_monthly", 4.99),
                ios("pro_banking_annual", 59.99),
                ios("pro_banking_monthly", 9.99),
            ],
            CONTROL
        );

        expect(plans.pro[0]?.savingsPercent).toBe(50);
        expect(plans.pro_banking[0]?.savingsPercent).toBe(50);
    });

    it("drops products the catalog does not sell, retired ones included", () => {
        const plans = readPlans(
            [
                offer("com.example.other", 1),
                offer("com.tryoutlayr.app.pro.annual.offer", 19.99),
                ios("pro_banking_annual", 59.99),
            ],
            CONTROL
        );

        expect(plans.pro_banking.map((plan) => plan.priceString)).toStrictEqual(["$59.99"]);
    });
});

describe("plan trials", () => {
    it("keeps control buyers on the paid base plan even when Play lists a free option", () => {
        const plans = readPlans(
            [
                offer(OFFERS.pro_annual.playProduct, 29.99, "ANNUAL", {
                    options: [playOption(null, false, true), playOption("trial-3d")],
                }),
            ],
            CONTROL
        );

        expect(plans.pro[0]?.trial).toBeNull();
    });

    it("finds the Android trial option by its Play tag and free phase", () => {
        const tagged = playOption("trial-3d");
        const plans = readPlans(
            [
                offer(OFFERS.pro_annual.playProduct, 29.99, "ANNUAL", {
                    options: [playOption(null, false, true), playOption("trial-7d"), tagged],
                }),
            ],
            android("trial-3d", 3)
        );

        expect(plans.pro[0]?.trial).toStrictEqual({ days: 3, option: tagged });
    });

    it("gives no Android trial when the metadata names no offer tag", () => {
        const plans = readPlans(
            [
                offer(OFFERS.pro_annual.playProduct, 29.99, "ANNUAL", {
                    options: [playOption(null, false, true), playOption("trial-3d")],
                }),
            ],
            { ...android("trial-3d", 3), playOfferTag: null }
        );

        expect(plans.pro[0]?.trial).toBeNull();
    });

    it("gives no Android trial when the tagged option is not free", () => {
        const plans = readPlans(
            [
                offer(OFFERS.pro_annual.playProduct, 29.99, "ANNUAL", {
                    options: [playOption(null, false, true), playOption("trial-7d"), playOption("trial-3d", false)],
                }),
            ],
            android("trial-3d", 3)
        );

        expect(plans.pro[0]?.trial).toBeNull();
    });

    it("shows the iOS trial unless the intro price is paid or the store ruled the buyer out", () => {
        const productId = OFFERS.pro_annual.storeProduct;
        const free = ios("pro_annual", 29.99, "ANNUAL", { introPrice: 0 });
        const unreported = ios("pro_annual", 29.99, "ANNUAL");
        const paidIntro = ios("pro_annual", 29.99, "ANNUAL", { introPrice: 2.99 });

        expect(readPlans([free], apple(7)).pro[0]?.trial).toStrictEqual({ days: 7, option: null });
        expect(readPlans([unreported], apple(7)).pro[0]?.trial).toStrictEqual({ days: 7, option: null });
        expect(readPlans([paidIntro], apple(7)).pro[0]?.trial).toBeNull();
        expect(readPlans([free], { ...apple(7), iosIneligible: new Set([productId]) }).pro[0]?.trial).toBeNull();
    });

    it("never puts a trial on a monthly plan", () => {
        const plans = readPlans(
            [
                offer(OFFERS.pro_monthly.playProduct, 4.99, "MONTHLY", {
                    options: [playOption(null, false, true), playOption("trial-3d")],
                }),
            ],
            android("trial-3d", 3)
        );

        expect(plans.pro[0]?.trial).toBeNull();
    });

    it("sells a trial experiment's duplicate iOS product as its normal yearly plan", () => {
        const productId = `${APP}.pro.annual.trial3d`;
        const plans = readPlans([offer(productId, 59.99, "ANNUAL", { introPrice: 0 })], apple(3));

        expect(plans.pro_banking.map((plan) => [plan.period, plan.trial?.days])).toStrictEqual([["annual", 3]]);
    });
});

describe("heldPlan", () => {
    it("finds a held subscription in either tier", () => {
        const plans = readPlans([ios("pro_banking_monthly", 9.99)], CONTROL);

        expect(heldPlan(plans, OFFERS.pro_banking_monthly.storeProduct)?.tier).toBe("pro_banking");
    });

    it("finds the same tier and period after the offering swapped the trial product", () => {
        const plans = readPlans([ios("pro_banking_annual", 59.99)], CONTROL);

        expect(heldPlan(plans, `${APP}.pro.annual.trial3d`)?.offer.product.identifier).toBe(
            OFFERS.pro_banking_annual.storeProduct
        );
    });
});
