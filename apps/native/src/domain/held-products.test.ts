import { OFFERS } from "@outlayr/money/pro-catalog";
import { describe, expect, it } from "vite-plus/test";

import { heldProducts } from "./held-products";

const term = (productIdentifier: string, productPlanIdentifier: string | null = null) => ({
    expirationDateMillis: null,
    periodType: "NORMAL",
    productIdentifier,
    productPlanIdentifier,
    willRenew: false,
});

const subscription = (productIdentifier: string, productPlanIdentifier: string | null = null) => ({
    expiresDate: "2027-01-01T00:00:00Z",
    isActive: true,
    periodType: "NORMAL",
    productIdentifier,
    productPlanIdentifier,
    willRenew: true,
});

const purchases = (active: Record<string, ReturnType<typeof term>>, subscriptions: string[] = []) => ({
    entitlements: { active },
    nonSubscriptionTransactions: [],
    subscriptionsByProductIdentifier: Object.fromEntries(subscriptions.map((id) => [id, subscription(id)])),
});

const plans = (held: ReturnType<typeof heldProducts>) => held.map((product) => product.plan);

describe("heldProducts", () => {
    it("lists a lifetime Pro and its bank sync add-on as two products", () => {
        const held = heldProducts(
            purchases({
                banking: term("com.tryoutlayr.app.banking.addon.annual"),
                pro: term("com.tryoutlayr.app.pro.v2.lifetime"),
            })
        );

        expect(plans(held)).toStrictEqual([
            { period: "lifetime", tier: "pro" },
            { period: "annual", tier: "banking" },
        ]);
    });

    it("lists Pro + Banking once though it carries both entitlements and a purchase record", () => {
        const held = heldProducts(
            purchases({ banking: term("pro", "annual"), pro: term("pro", "annual") }, ["pro:annual"])
        );

        expect(plans(held)).toStrictEqual([{ period: "annual", tier: "pro_banking" }]);
    });

    it("reads a trial experiment's duplicate iOS product as its normal yearly plan", () => {
        const banking = "com.tryoutlayr.app.pro.annual.trial7d";
        const pro = "com.tryoutlayr.app.pro.v2.annual.trial3d";

        expect(plans(heldProducts(purchases({ banking: term(banking), pro: term(banking) })))).toStrictEqual([
            { period: "annual", tier: "pro_banking" },
        ]);
        expect(plans(heldProducts(purchases({ pro: term(pro) })))).toStrictEqual([{ period: "annual", tier: "pro" }]);
    });

    it("shows a second subscription the entitlements do not name, so no charge hides", () => {
        const yearly = OFFERS.pro_banking_annual.storeProduct;
        const web = "outlayr_v2_pro_banking_monthly";
        const held = heldProducts(purchases({ banking: term(yearly), pro: term(yearly) }, [yearly, web]));

        expect(held.map((product) => product.productId)).toStrictEqual([yearly, web]);
    });

    it("names a second Play subscription by its base plan", () => {
        const yearly = OFFERS.pro_annual.storeProduct;
        const held = heldProducts({
            ...purchases({ pro: term(yearly) }, [yearly]),
            subscriptionsByProductIdentifier: { pro: subscription("pro", "annual") },
        });

        expect(plans(held)).toStrictEqual([
            { period: "annual", tier: "pro" },
            { period: "annual", tier: "pro_banking" },
        ]);
    });
});
