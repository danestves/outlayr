import { describe, expect, it } from "vite-plus/test";

import {
    allWebPrices,
    CATALOG_COUNTRIES,
    OfferId,
    offerPrice,
    OFFERS,
    planOfPriceKey,
    planOfProduct,
    productGrantsBanking,
    webPriceKey,
} from "./pro-catalog";

const LEGACY_KEY = /^pro_(monthly|annual|lifetime)_/u;
const pairs = CATALOG_COUNTRIES.flatMap((country) => OfferId.literals.map((offer) => [country, offer] as const));

describe("web prices", () => {
    it("takes 5 to 8% off yearly and lifetime, never monthly, in every country", () => {
        for (const [country, offer] of pairs) {
            const store = offerPrice(country, offer, "store");
            const web = offerPrice(country, offer, "web");
            if (!store || !web) {
                expect(web).toBe(store);
                continue;
            }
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
            if (!store || !web) {
                continue;
            }
            if (Number.isInteger(store.amount)) {
                expect(web.amount % 1).toBe(0);
            }
            expect(Math.abs(web.amount * 100 - Math.round(web.amount * 100))).toBeLessThan(1e-6);
        }
    });

    it("prices the US plans the paywall shows", () => {
        const us = (offer: OfferId) => offerPrice("US", offer, "web")?.amount;
        expect(us("pro_monthly")).toBe(4.99);
        expect(us("pro_annual")).toBe(27.99);
        expect(us("pro_lifetime")).toBe(75.99);
        expect(us("pro_banking_annual")).toBe(56.99);
        expect(us("banking_annual")).toBe(23.99);
    });

    it("gives each offer, currency and amount its own lookup key that never reads as a legacy key", () => {
        const seen = new Map<string, string>();
        for (const [country, offer] of pairs) {
            const price = offerPrice(country, offer, "web");
            if (!price) {
                continue;
            }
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
    it("sells bank sync only where a provider links accounts", () => {
        expect(offerPrice("MX", "pro_banking_annual", "store")).toBeNull();
        expect(offerPrice("ES", "banking_monthly", "web")).toBeNull();
        expect(offerPrice(null, "banking_monthly", "store")).toBeNull();
        expect(offerPrice("CA", "pro_banking_monthly", "store")).toMatchObject({ amount: 11.99, currency: "CAD" });
    });

    it("reads the country codes Cloudflare sends", () => {
        expect(offerPrice("GB", "pro_annual", "store")?.currency).toBe("GBP");
        expect(offerPrice("FR", "pro_annual", "store")?.currency).toBe("EUR");
        expect(offerPrice("RS", "pro_annual", "store")?.currency).toBe("EUR");
        for (const country of CATALOG_COUNTRIES) {
            expect(Intl.getCanonicalLocales(`und-${country}`)).toStrictEqual([`und-${country}`]);
        }
    });

    it("charges an unknown country the US Pro price", () => {
        expect(offerPrice("XX", "pro_annual", "store")).toMatchObject({ amount: 29.99, currency: "USD" });
    });
});

describe("planOfProduct", () => {
    it("reads each store's product id exactly", () => {
        expect(planOfProduct("com.tryoutlayr.app.pro.v2.annual")).toStrictEqual({ period: "annual", tier: "pro" });
        expect(planOfProduct("outlayr_pro_v2:monthly")).toStrictEqual({
            period: "monthly",
            tier: "pro",
        });
        expect(planOfProduct("com.tryoutlayr.app.banking.annual")).toStrictEqual({ period: "annual", tier: "banking" });
        expect(planOfProduct("outlayr_v2_pro_lifetime")).toStrictEqual({ period: "lifetime", tier: "pro" });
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
});
