import { OFFERS } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import type { PurchasesPackage } from "react-native-purchases";
import { describe, expect, it } from "vite-plus/test";

import { heldPlan, priceOfProduct, readPlans } from "./pro-plans";

function offer(productId: string, price: number, packageType = "CUSTOM"): PurchasesPackage {
    // SAFETY: `readPlans` reads only the product fields set here.
    return {
        identifier: productId,
        packageType,
        product: {
            currencyCode: "USD",
            identifier: productId,
            price,
            pricePerMonthString: null,
            priceString: `$${price.toFixed(2)}`,
        },
    } as unknown as PurchasesPackage;
}

const ios = (id: OfferId, price: number, packageType?: string) => offer(OFFERS[id].storeProduct, price, packageType);

describe("readPlans", () => {
    it("keeps a yearly Pro and a yearly Pro + Banking from one offering apart", () => {
        const plans = readPlans([
            ios("pro_banking_annual", 59.99, "ANNUAL"),
            ios("pro_annual", 29.99, "ANNUAL"),
            ios("pro_monthly", 4.99, "MONTHLY"),
        ]);

        expect(plans.pro.map((plan) => [plan.period, plan.priceString])).toStrictEqual([
            ["annual", "$29.99"],
            ["monthly", "$4.99"],
        ]);
        expect(plans.pro_banking.map((plan) => [plan.period, plan.priceString])).toStrictEqual([["annual", "$59.99"]]);
    });

    it("reads Play's subscription:base-plan ids", () => {
        const plans = readPlans([offer(OFFERS.banking_monthly.playProduct, 2.99)]);

        expect(plans.banking.map((plan) => plan.period)).toStrictEqual(["monthly"]);
    });

    it("prices the yearly saving against the monthly plan of the same tier", () => {
        const plans = readPlans([
            ios("pro_annual", 29.99),
            ios("pro_monthly", 4.99),
            ios("pro_banking_annual", 59.99),
            ios("pro_banking_monthly", 9.99),
        ]);

        expect(plans.pro[0]?.savingsPercent).toBe(50);
        expect(plans.pro_banking[0]?.savingsPercent).toBe(50);
    });

    it("drops products the catalog does not sell, retired ones included", () => {
        const plans = readPlans([
            offer("com.example.other", 1),
            offer("com.tryoutlayr.app.pro.annual.offer", 19.99),
            ios("pro_banking_annual", 59.99),
        ]);

        expect(plans.pro_banking.map((plan) => plan.priceString)).toStrictEqual(["$59.99"]);
    });
});

describe("heldPlan", () => {
    it("finds a held subscription in either tier", () => {
        const plans = readPlans([ios("pro_banking_monthly", 9.99)]);

        expect(heldPlan(plans, OFFERS.pro_banking_monthly.storeProduct)?.tier).toBe("pro_banking");
    });
});

describe("priceOfProduct", () => {
    it("prices a held plan by the id the store reports, Play's base plan included", () => {
        const plans = readPlans([offer(OFFERS.banking_monthly.playProduct, 2.99), ios("pro_annual", 29.99)]);

        expect(priceOfProduct(plans, OFFERS.banking_monthly.playProduct)).toBe("$2.99");
        expect(priceOfProduct(plans, OFFERS.pro_annual.storeProduct)).toBe("$29.99");
        expect(priceOfProduct(plans, "outlayr_pro_v2_lifetime")).toBeNull();
    });
});
