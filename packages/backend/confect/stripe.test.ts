import { offerPrice, webPriceKey } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { describe, expect, it } from "vite-plus/test";

import { checkoutForm, upgradeOffer } from "./stripe";

const input = {
    appUserId: "user-1",
    customerId: "cus_1",
    priceId: "price_1",
    siteUrl: "https://tryoutlayr.com",
} as const;

describe(checkoutForm, () => {
    it("tags the session and the subscription, or RevenueCat cannot find the buyer on renewal", () => {
        const form = checkoutForm({ ...input, period: "monthly" });
        expect(form).toMatchObject({
            "metadata[app_user_id]": "user-1",
            mode: "subscription",
            "subscription_data[metadata][app_user_id]": "user-1",
        });
    });

    it("sells lifetime as one payment with no subscription fields", () => {
        const form = checkoutForm({ ...input, period: "lifetime" });
        expect(form.mode).toBe("payment");
        expect(Object.keys(form).filter((key) => key.startsWith("subscription_data"))).toStrictEqual([]);
    });
});

const keyOf = (country: string, offer: OfferId) => {
    const price = offerPrice(country, offer, "web");
    if (price === null) {
        throw new Error(`no ${offer} price for ${country}`);
    }
    return webPriceKey(price);
};

describe(upgradeOffer, () => {
    it("moves Pro to Pro + Banking in the same period and currency", () => {
        expect(upgradeOffer("CA", keyOf("CA", "pro_annual"), "cad")).toMatchObject({
            currency: "CAD",
            offer: "pro_banking_annual",
        });
        expect(upgradeOffer("US", keyOf("US", "pro_monthly"), "usd")?.offer).toBe("pro_banking_monthly");
    });

    it("never swaps a bank sync add-on or a plan that already has banks for a pricier one", () => {
        expect(upgradeOffer("US", keyOf("US", "banking_monthly"), "usd")).toBeNull();
        expect(upgradeOffer("US", "pro_monthly_usd_499", "usd")).toBeNull();
    });

    it("refuses buyers outside the US and Canada, or a currency the catalog does not charge there", () => {
        expect(upgradeOffer("MX", keyOf("US", "pro_monthly"), "usd")).toBeNull();
        expect(upgradeOffer("CA", keyOf("US", "pro_monthly"), "usd")).toBeNull();
    });
});
