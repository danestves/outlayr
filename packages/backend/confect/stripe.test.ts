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

const keyOf = (country: string, offer: OfferId) => webPriceKey(offerPrice(country, offer, "web"));
const currencyOf = (country: string, offer: OfferId) => offerPrice(country, offer, "web").currency;

describe(upgradeOffer, () => {
    it("moves Pro to Pro + Banking in the same period and currency", () => {
        expect(upgradeOffer("CA", keyOf("CA", "pro_annual"), currencyOf("CA", "pro_annual"))).toMatchObject({
            currency: "CAD",
            offer: "pro_banking_annual",
        });
        expect(upgradeOffer("MX", keyOf("MX", "pro_monthly"), currencyOf("MX", "pro_monthly"))).toStrictEqual(
            offerPrice("MX", "pro_banking_monthly", "web")
        );
    });

    it("keeps the price of the market the buyer pays in while they browse from another", () => {
        expect(upgradeOffer("US", keyOf("MX", "pro_annual"), currencyOf("MX", "pro_annual"))).toStrictEqual(
            offerPrice("MX", "pro_banking_annual", "web")
        );
        expect(upgradeOffer("US", keyOf("AR", "pro_monthly"), currencyOf("AR", "pro_monthly"))).toStrictEqual(
            offerPrice("AR", "pro_banking_monthly", "web")
        );
        expect(upgradeOffer("AR", keyOf("US", "pro_monthly"), currencyOf("US", "pro_monthly"))).toStrictEqual(
            offerPrice("US", "pro_banking_monthly", "web")
        );
    });

    it("never swaps a bank sync add-on or a plan that already has banks for a pricier one", () => {
        expect(upgradeOffer("US", keyOf("US", "banking_monthly"), currencyOf("US", "banking_monthly"))).toBeNull();
        expect(upgradeOffer("US", "pro_monthly_usd_499", "usd")).toBeNull();
    });

    it("still upgrades a retired Pro price in a currency the catalog charges, and refuses any other", () => {
        expect(upgradeOffer("US", "v2_pro_monthly_usd_459", "usd")).toStrictEqual(
            offerPrice("US", "pro_banking_monthly", "web")
        );
        expect(upgradeOffer("US", "v2_pro_monthly_eur_399", "eur")?.currency).toBe("EUR");
        expect(upgradeOffer("US", "v2_pro_monthly_xxx_399", "xxx")).toBeNull();
    });
});
