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

describe("heldProducts", () => {
    it("lists a lifetime Pro and its bank sync add-on as two products", () => {
        const held = heldProducts({
            banking: term(OFFERS.banking_annual.storeProduct),
            pro: term(OFFERS.pro_lifetime.storeProduct),
        });

        expect(held.map((product) => product.plan)).toStrictEqual([
            { period: "lifetime", tier: "pro" },
            { period: "annual", tier: "banking" },
        ]);
    });

    it("lists Pro + Banking once though it carries both entitlements", () => {
        const held = heldProducts({ banking: term("outlayr_pro", "yearly"), pro: term("outlayr_pro", "yearly") });

        expect(held.map((product) => product.plan)).toStrictEqual([{ period: "annual", tier: "pro_banking" }]);
    });
});
