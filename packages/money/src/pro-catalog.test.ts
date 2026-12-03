import { describe, expect, it } from "vite-plus/test";

import {
    allWebPrices,
    CATALOG_COUNTRIES,
    OfferId,
    offerPrice,
    OFFERS,
    planOfPriceKey,
    planOfProduct,
    portalSlot,
    productGrantsBanking,
    SOLD_STORE_PRODUCTS,
    webPriceKey,
} from "./pro-catalog";

const LEGACY_KEY = /^pro_(monthly|annual|lifetime)_/u;
const APP = "com.tryoutlayr.app";
const pairs = CATALOG_COUNTRIES.flatMap((country) => OfferId.literals.map((offer) => [country, offer] as const));

describe("web prices", () => {
    it("takes 5 to 8% off yearly, never monthly, in every country", () => {
        for (const [country, offer] of pairs) {
            const store = offerPrice(country, offer, "store");
            const web = offerPrice(country, offer, "web");
            expect(web.currency).toBe(store.currency);
            if (OFFERS[offer].period === "monthly") {
                expect(web.amount).toBe(store.amount);
            } else {
                expect(web.amount).toBeLessThan(store.amount);
                expect(web.amount).toBeGreaterThanOrEqual(store.amount * 0.92);
            }
        }
    });

    it("keeps whole-unit prices whole and the rest to cents", () => {
        for (const [country, offer] of pairs) {
            const store = offerPrice(country, offer, "store");
            const web = offerPrice(country, offer, "web");
            if (Number.isInteger(store.amount)) {
                expect(web.amount % 1).toBe(0);
            }
            expect(Math.abs(web.amount * 100 - Math.round(web.amount * 100))).toBeLessThan(1e-6);
        }
    });

    it("prices the US plans the paywall shows", () => {
        const us = (offer: OfferId) => offerPrice("US", offer, "web").amount;
        expect(us("pro_monthly")).toBe(4.99);
        expect(us("pro_annual")).toBe(27.99);
        expect(us("pro_banking_annual")).toBe(56.99);
    });

    it("gives each offer, currency and amount its own lookup key that never reads as a legacy key", () => {
        const seen = new Map<string, string>();
        for (const [country, offer] of pairs) {
            const price = offerPrice(country, offer, "web");
            const key = webPriceKey(price);
            const identity = `${price.offer} ${price.currency} ${price.amount}`;
            expect(seen.get(key) ?? identity).toBe(identity);
            seen.set(key, identity);
            expect(key).not.toMatch(LEGACY_KEY);
        }
        expect(allWebPrices()).toHaveLength(seen.size);
    });
});

describe("offerPrice", () => {
    it("reads the country codes Cloudflare sends", () => {
        expect(offerPrice("GB", "pro_annual", "store").currency).toBe("GBP");
        expect(offerPrice("FR", "pro_annual", "store").currency).toBe("EUR");
        expect(offerPrice("RS", "pro_annual", "store").currency).toBe("EUR");
        for (const country of CATALOG_COUNTRIES) {
            expect(Intl.getCanonicalLocales(`und-${country}`)).toStrictEqual([`und-${country}`]);
        }
    });

    it("charges a null or unknown country the US price for every offer", () => {
        for (const offer of OfferId.literals) {
            const us = offerPrice("US", offer, "store");
            expect(offerPrice("XX", offer, "store")).toStrictEqual(us);
            expect(offerPrice(null, offer, "store")).toStrictEqual(us);
        }
    });
});

describe("planOfProduct", () => {
    it("reads each store's product id exactly", () => {
        expect(planOfProduct("com.tryoutlayr.app.pro.v2.annual")).toStrictEqual({ period: "annual", tier: "pro" });
        expect(planOfProduct("outlayr_pro_v2:monthly")).toStrictEqual({
            period: "monthly",
            tier: "pro",
        });
        expect(planOfProduct("outlayr_v2_pro_lifetime")).toStrictEqual({ period: "lifetime", tier: "pro" });
        expect(planOfProduct("outlayr_pro_v2_lifetime")).toStrictEqual({ period: "lifetime", tier: "pro" });
        expect(planOfProduct("com.tryoutlayr.app.pro.v2.lifetime")).toStrictEqual({
            period: "lifetime",
            tier: "pro",
        });
        expect(planOfProduct("com.example.annual")).toBeNull();
    });

    it("keeps what the old single Pro included for products sold before the split", () => {
        expect(planOfProduct("com.tryoutlayr.app.pro.monthly")).toStrictEqual({
            period: "monthly",
            tier: "pro_banking",
        });
        expect(planOfProduct("com.tryoutlayr.app.pro.lifetime")).toStrictEqual({
            period: "lifetime",
            tier: "pro_banking",
        });
        expect(planOfProduct("com.tryoutlayr.app.pro.annual.offer")).toStrictEqual({
            period: "annual",
            tier: "pro_banking",
        });
        expect(planOfProduct("outlayr_pro_annual")).toStrictEqual({ period: "annual", tier: "pro_banking" });
        expect(planOfProduct("pro:annual")).toStrictEqual({ period: "annual", tier: "pro_banking" });
        expect(planOfProduct("pro:monthly")).toStrictEqual({ period: "monthly", tier: "pro_banking" });
        expect(planOfProduct("pro:annual-offer")).toStrictEqual({ period: "annual", tier: "pro_banking" });
        expect(planOfProduct("pro_lifetime")).toStrictEqual({ period: "lifetime", tier: "pro_banking" });
    });

    it("keeps bank sync for every store's retired add-on", () => {
        const addOn = (period: "annual" | "monthly") => ({ period, tier: "banking" });
        expect(planOfProduct("com.tryoutlayr.app.banking.addon.annual")).toStrictEqual(addOn("annual"));
        expect(planOfProduct("com.tryoutlayr.app.banking.monthly")).toStrictEqual(addOn("monthly"));
        expect(planOfProduct("outlayr_banking:yearly")).toStrictEqual(addOn("annual"));
        expect(planOfProduct("outlayr_v2_banking_monthly")).toStrictEqual(addOn("monthly"));
        expect(productGrantsBanking("outlayr_banking:monthly")).toBeTruthy();
    });

    it("reads a trial experiment's duplicate iOS product as the yearly plan it sells twice", () => {
        const sales = [
            [`${APP}.pro.v2.annual.trial3d`, "pro"],
            [`${APP}.pro.v2.annual.trial7d`, "pro"],
            [`${APP}.pro.annual.trial3d`, "pro_banking"],
            [`${APP}.pro.annual.trial7d`, "pro_banking"],
        ] as const;
        for (const [productId, tier] of sales) {
            expect(planOfProduct(productId)).toStrictEqual({ period: "annual", tier });
            expect(productGrantsBanking(productId)).toBe(tier === "pro_banking");
            expect(SOLD_STORE_PRODUCTS).toContain(productId);
        }
    });
});

describe("productGrantsBanking", () => {
    it("keeps bank sync for the old Play Pro whether RevenueCat names its base plan or not", () => {
        expect(productGrantsBanking("pro")).toBeTruthy();
        expect(productGrantsBanking("pro:annual")).toBeTruthy();
        expect(productGrantsBanking(OFFERS.pro_monthly.playProduct)).toBeFalsy();
    });
});

describe("planOfPriceKey", () => {
    it("reads the offer back from every web lookup key", () => {
        for (const price of allWebPrices()) {
            const { period, tier } = OFFERS[price.offer];
            expect(planOfPriceKey(webPriceKey(price))).toStrictEqual({ period, tier });
        }
    });

    it("keeps bank sync on the web prices sold before the split", () => {
        expect(planOfPriceKey("pro_monthly_usd_499")).toStrictEqual({ period: "monthly", tier: "pro_banking" });
        expect(planOfPriceKey("pro_lifetime_eur_18999")).toStrictEqual({ period: "lifetime", tier: "pro_banking" });
        expect(planOfPriceKey(null)).toBeNull();
    });

    it("keeps the retired v2 lifetime and add-on prices resolving to what they sold", () => {
        expect(planOfPriceKey("v2_pro_lifetime_usd_7599")).toStrictEqual({ period: "lifetime", tier: "pro" });
        expect(planOfPriceKey("v2_banking_annual_usd_2399")).toStrictEqual({ period: "annual", tier: "banking" });
        expect(planOfPriceKey("v2_constructor_usd_100")).toBeNull();
    });
});

describe(portalSlot, () => {
    it("never puts more than 20 prices of a product, or two of one currency, in a portal configuration", () => {
        const slots = Map.groupBy(
            allWebPrices().filter((price) => price.offer.startsWith("pro_banking")),
            (price) => `${price.offer} ${portalSlot(price)}`
        );
        for (const prices of slots.values()) {
            expect(prices.length).toBeLessThanOrEqual(20);
            expect(new Set(prices.map((price) => price.currency)).size).toBe(prices.length);
        }
    });
});
