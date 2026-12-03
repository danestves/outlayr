import { stripeMinorUnits } from "@outlayr/money/pro-prices";
import * as Schema from "effect/Schema";

export const Entitlement = Schema.Literals(["pro", "banking"]);
export type Entitlement = typeof Entitlement.Type;

export const Tier = Schema.Literals(["pro", "pro_banking", "banking"]);
export type Tier = typeof Tier.Type;

export const Period = Schema.Literals(["monthly", "annual", "lifetime"]);
export type Period = typeof Period.Type;

export type SoldPeriod = Exclude<Period, "lifetime">;
export type SoldTier = Exclude<Tier, "banking">;

export const TIER_GRANTS = {
    banking: ["banking"],
    pro: ["pro"],
    pro_banking: ["pro", "banking"],
} as const satisfies Record<Tier, readonly Entitlement[]>;

export const OfferId = Schema.Literals(["pro_monthly", "pro_annual", "pro_banking_monthly", "pro_banking_annual"]);
export type OfferId = typeof OfferId.Type;

interface Offer {
    readonly period: SoldPeriod;
    readonly playProduct: string;
    readonly storeProduct: string;
    readonly tier: SoldTier;
}

const APP = "com.tryoutlayr.app";

// Pro + Banking keeps the original product ids so current subscribers stay where they are.
// Play ids are "subscription:base-plan", the way RevenueCat reports them.
export const OFFERS = {
    pro_annual: {
        period: "annual",
        playProduct: "outlayr_pro_v2:yearly",
        storeProduct: `${APP}.pro.v2.annual`,
        tier: "pro",
    },
    pro_banking_annual: {
        period: "annual",
        playProduct: "pro:annual",
        storeProduct: `${APP}.pro.annual`,
        tier: "pro_banking",
    },
    pro_banking_monthly: {
        period: "monthly",
        playProduct: "pro:monthly",
        storeProduct: `${APP}.pro.monthly`,
        tier: "pro_banking",
    },
    pro_monthly: {
        period: "monthly",
        playProduct: "outlayr_pro_v2:monthly",
        storeProduct: `${APP}.pro.v2.monthly`,
        tier: "pro",
    },
} as const satisfies Record<OfferId, Offer>;

// A free-trial experiment sells the same yearly plan again under a duplicate iOS product carrying the intro offer.
const TRIAL_STORE_PRODUCTS = {
    [`${APP}.pro.annual.trial3d`]: "pro_banking_annual",
    [`${APP}.pro.annual.trial7d`]: "pro_banking_annual",
    [`${APP}.pro.v2.annual.trial3d`]: "pro_annual",
    [`${APP}.pro.v2.annual.trial7d`]: "pro_annual",
} as const satisfies Record<string, OfferId>;

export const SOLD_STORE_PRODUCTS: readonly string[] = [
    ...Object.values(OFFERS).flatMap(({ playProduct, storeProduct }) => [playProduct, storeProduct]),
    ...Object.keys(TRIAL_STORE_PRODUCTS),
];

export interface HeldPlan {
    readonly period: Period;
    readonly tier: Tier;
}

const STRIPE_PRODUCT_PREFIX = "outlayr_";
const LEGACY_STRIPE_PRODUCT = /^outlayr_pro_(\w+)$/u;
const isPeriod = Schema.is(Period);

export const stripeProductId = (offer: OfferId) => `${STRIPE_PRODUCT_PREFIX}v2_${offer}`;

// Off sale, but their owners keep the plan they bought.
const RETIRED_STORE_PRODUCTS = {
    [`${APP}.banking.addon.annual`]: { period: "annual", tier: "banking" },
    [`${APP}.banking.addon.monthly`]: { period: "monthly", tier: "banking" },
    [`${APP}.banking.annual`]: { period: "annual", tier: "banking" },
    [`${APP}.banking.monthly`]: { period: "monthly", tier: "banking" },
    [`${APP}.pro.annual.offer`]: { period: "annual", tier: "pro_banking" },
    [`${APP}.pro.lifetime`]: { period: "lifetime", tier: "pro_banking" },
    [`${APP}.pro.v2.lifetime`]: { period: "lifetime", tier: "pro" },
    "outlayr_banking:monthly": { period: "monthly", tier: "banking" },
    "outlayr_banking:yearly": { period: "annual", tier: "banking" },
    "pro:annual-offer": { period: "annual", tier: "pro_banking" },
    outlayr_pro_v2_lifetime: { period: "lifetime", tier: "pro" },
    outlayr_v2_banking_annual: { period: "annual", tier: "banking" },
    outlayr_v2_banking_monthly: { period: "monthly", tier: "banking" },
    outlayr_v2_pro_lifetime: { period: "lifetime", tier: "pro" },
    pro_lifetime: { period: "lifetime", tier: "pro_banking" },
} satisfies Record<string, HeldPlan>;

const BY_PRODUCT = new Map<string, HeldPlan>([
    ...Object.entries(RETIRED_STORE_PRODUCTS),
    ...Object.values(OFFERS).flatMap(({ period, playProduct, storeProduct, tier }) => [
        [storeProduct, { period, tier }] as const,
        [playProduct, { period, tier }] as const,
    ]),
    ...Object.entries(TRIAL_STORE_PRODUCTS).map(
        ([productId, offer]) => [productId, { period: OFFERS[offer].period, tier: OFFERS[offer].tier }] as const
    ),
    ...OfferId.literals.map((offer) => [stripeProductId(offer), OFFERS[offer]] as const),
]);

export function planOfProduct(productId: string | null): HeldPlan | null {
    if (productId === null) {
        return null;
    }
    const known = BY_PRODUCT.get(productId);
    if (known) {
        return { period: known.period, tier: known.tier };
    }
    const legacy = LEGACY_STRIPE_PRODUCT.exec(productId)?.[1];
    return isPeriod(legacy) ? { period: legacy, tier: "pro_banking" } : null;
}

export const grantsBanking = (plan: HeldPlan | null) =>
    plan !== null && TIER_GRANTS[plan.tier].some((entitlement) => entitlement === "banking");

// Older RevenueCat SDKs report the old Play Pro by its bare subscription id, monthly and yearly alike.
const BARE_PLAY_PRO = "pro";

export const productGrantsBanking = (productId: string | null) =>
    productId === BARE_PLAY_PRO || grantsBanking(planOfProduct(productId));

type PriceRow = readonly [
    currency: string,
    proMonthly: number,
    proAnnual: number,
    proBankingMonthly: number,
    proBankingAnnual: number,
];

const PRICE_ROWS = {
    AE: ["AED", 19.99, 119.99, 39.99, 229.99],
    AF: ["USD", 4.99, 29.99, 9.99, 59.99],
    AG: ["USD", 4.99, 29.99, 9.99, 59.99],
    AI: ["USD", 4.99, 29.99, 9.99, 59.99],
    AL: ["USD", 5.99, 34.99, 11.99, 69.99],
    AM: ["USD", 5.99, 34.99, 11.99, 69.99],
    AO: ["USD", 4.99, 29.99, 9.99, 59.99],
    AR: ["USD", 3.49, 19.99, 6.99, 39.99],
    AT: ["EUR", 5.99, 34.99, 9.99, 69.99],
    AU: ["AUD", 7.99, 49.99, 14.99, 99.99],
    AZ: ["USD", 5.99, 34.99, 11.99, 69.99],
    BA: ["EUR", 5.99, 34.99, 9.99, 69.99],
    BB: ["USD", 5.99, 34.99, 11.99, 69.99],
    BE: ["EUR", 5.99, 34.99, 9.99, 69.99],
    BF: ["USD", 4.99, 29.99, 9.99, 59.99],
    BG: ["EUR", 5.99, 34.99, 9.99, 69.99],
    BH: ["USD", 4.99, 29.99, 9.99, 69.99],
    BJ: ["USD", 5.99, 34.99, 11.99, 69.99],
    BM: ["USD", 4.99, 29.99, 9.99, 59.99],
    BN: ["USD", 4.99, 29.99, 9.99, 59.99],
    BO: ["USD", 3.49, 19.99, 6.99, 39.99],
    BR: ["BRL", 24.9, 149, 49.9, 299],
    BS: ["USD", 4.99, 29.99, 9.99, 69.99],
    BT: ["USD", 4.99, 29.99, 9.99, 59.99],
    BW: ["USD", 4.99, 29.99, 9.99, 59.99],
    BY: ["USD", 5.99, 34.99, 11.99, 69.99],
    BZ: ["USD", 4.99, 29.99, 9.99, 59.99],
    CA: ["CAD", 6.99, 39.99, 11.99, 69.99],
    CD: ["USD", 4.99, 29.99, 9.99, 59.99],
    CG: ["USD", 5.99, 34.99, 11.99, 69.99],
    CH: ["CHF", 4, 25, 9, 50],
    CI: ["USD", 5.99, 34.99, 11.99, 69.99],
    CL: ["CLP", 4890, 29_000, 8190, 57_990],
    CM: ["USD", 5.99, 34.99, 11.99, 69.99],
    CN: ["CNY", 38, 198, 68, 398],
    CO: ["COP", 13_900, 82_900, 27_900, 190_900],
    CR: ["USD", 3.99, 24.99, 7.99, 49.99],
    CV: ["USD", 4.99, 29.99, 9.99, 59.99],
    CY: ["EUR", 5.99, 34.99, 9.99, 69.99],
    CZ: ["CZK", 129, 799, 249, 1490],
    DE: ["EUR", 5.99, 34.99, 9.99, 69.99],
    DK: ["DKK", 39, 249, 89, 499],
    DM: ["USD", 4.99, 29.99, 9.99, 59.99],
    DO: ["USD", 3.99, 24.99, 7.99, 49.99],
    DZ: ["USD", 4.99, 29.99, 9.99, 59.99],
    EC: ["USD", 3.49, 19.99, 6.99, 39.99],
    EE: ["EUR", 5.99, 34.99, 9.99, 69.99],
    EG: ["EGP", 249.99, 1499.99, 499.99, 2999.99],
    ES: ["EUR", 5.99, 34.99, 9.99, 69.99],
    FI: ["EUR", 5.99, 34.99, 9.99, 69.99],
    FJ: ["USD", 4.99, 29.99, 9.99, 59.99],
    FM: ["USD", 4.99, 29.99, 9.99, 59.99],
    FR: ["EUR", 5.99, 34.99, 9.99, 69.99],
    GA: ["USD", 4.99, 29.99, 9.99, 59.99],
    GB: ["GBP", 4.99, 29.99, 9.99, 59.99],
    GD: ["USD", 4.99, 29.99, 9.99, 59.99],
    GE: ["USD", 5.99, 34.99, 11.99, 69.99],
    GH: ["USD", 5.99, 34.99, 11.99, 69.99],
    GM: ["USD", 4.99, 29.99, 9.99, 59.99],
    GR: ["EUR", 5.99, 34.99, 9.99, 69.99],
    GT: ["USD", 3.49, 19.99, 6.99, 39.99],
    GW: ["USD", 4.99, 29.99, 9.99, 59.99],
    GY: ["USD", 4.99, 29.99, 9.99, 59.99],
    HK: ["HKD", 38, 228, 88, 488],
    HN: ["USD", 3.49, 19.99, 6.99, 39.99],
    HR: ["EUR", 5.99, 34.99, 9.99, 69.99],
    HU: ["HUF", 1990, 12_990, 4490, 24_990],
    ID: ["IDR", 99_000, 599_000, 199_000, 1_199_000],
    IE: ["EUR", 5.99, 34.99, 9.99, 69.99],
    IL: ["ILS", 14.9, 99.9, 29.9, 199.9],
    IN: ["INR", 229, 1399, 459, 2749],
    IQ: ["USD", 4.99, 29.99, 9.99, 59.99],
    IS: ["USD", 5.99, 34.99, 11.99, 69.99],
    IT: ["EUR", 5.99, 34.99, 9.99, 69.99],
    JM: ["USD", 4.99, 29.99, 9.99, 59.99],
    JO: ["USD", 4.99, 29.99, 9.99, 59.99],
    JP: ["JPY", 800, 5000, 1500, 10_000],
    KE: ["USD", 5.99, 34.99, 11.99, 69.99],
    KG: ["USD", 4.99, 29.99, 9.99, 69.99],
    KH: ["USD", 4.99, 29.99, 9.99, 69.99],
    KN: ["USD", 4.99, 29.99, 9.99, 59.99],
    KR: ["KRW", 7700, 49_000, 17_000, 99_000],
    KW: ["USD", 4.99, 29.99, 9.99, 59.99],
    KY: ["USD", 4.99, 29.99, 9.99, 59.99],
    KZ: ["KZT", 2990, 17_990, 5990, 34_990],
    LA: ["USD", 4.99, 29.99, 9.99, 69.99],
    LB: ["USD", 4.99, 29.99, 9.99, 59.99],
    LC: ["USD", 4.99, 29.99, 9.99, 59.99],
    LK: ["USD", 4.99, 29.99, 9.99, 59.99],
    LR: ["USD", 4.99, 29.99, 9.99, 59.99],
    LT: ["EUR", 5.99, 34.99, 9.99, 69.99],
    LU: ["EUR", 5.99, 34.99, 9.99, 69.99],
    LV: ["EUR", 5.99, 34.99, 9.99, 69.99],
    LY: ["USD", 4.99, 29.99, 9.99, 59.99],
    MA: ["USD", 5.99, 34.99, 11.99, 69.99],
    MD: ["USD", 5.99, 34.99, 11.99, 69.99],
    ME: ["EUR", 4.99, 29.99, 9.99, 59.99],
    MG: ["USD", 4.99, 29.99, 9.99, 59.99],
    MK: ["USD", 4.99, 29.99, 9.99, 59.99],
    ML: ["USD", 4.99, 29.99, 9.99, 59.99],
    MM: ["USD", 4.99, 29.99, 9.99, 59.99],
    MN: ["USD", 4.99, 29.99, 9.99, 59.99],
    MO: ["USD", 4.99, 29.99, 9.99, 59.99],
    MR: ["USD", 4.99, 29.99, 9.99, 59.99],
    MS: ["USD", 4.99, 29.99, 9.99, 59.99],
    MT: ["EUR", 5.99, 34.99, 9.99, 69.99],
    MU: ["USD", 5.99, 34.99, 11.99, 69.99],
    MV: ["USD", 4.99, 29.99, 9.99, 59.99],
    MW: ["USD", 4.99, 29.99, 9.99, 59.99],
    MX: ["MXN", 89, 499, 179, 1079],
    MY: ["MYR", 22.9, 129.9, 49.9, 299.9],
    MZ: ["USD", 4.99, 29.99, 9.99, 59.99],
    NA: ["USD", 4.99, 29.99, 9.99, 59.99],
    NE: ["USD", 4.99, 29.99, 9.99, 59.99],
    NG: ["NGN", 7900, 49_900, 14_900, 99_900],
    NI: ["USD", 3.49, 19.99, 6.99, 39.99],
    NL: ["EUR", 5.99, 34.99, 9.99, 69.99],
    NO: ["NOK", 59, 399, 129, 799],
    NP: ["USD", 5.99, 34.99, 11.99, 69.99],
    NR: ["USD", 4.99, 29.99, 9.99, 59.99],
    NZ: ["NZD", 9.99, 49.99, 19.99, 99.99],
    OM: ["USD", 4.99, 29.99, 9.99, 59.99],
    PA: ["USD", 3.99, 24.99, 7.99, 49.99],
    PE: ["PEN", 14.9, 89.9, 28.9, 169],
    PG: ["USD", 4.99, 29.99, 9.99, 59.99],
    PH: ["PHP", 189, 1120, 379, 2250],
    PK: ["PKR", 1300, 7900, 2900, 14_900],
    PL: ["PLN", 24.99, 129.99, 49.99, 299.99],
    PT: ["EUR", 5.99, 34.99, 9.99, 69.99],
    PW: ["USD", 4.99, 29.99, 9.99, 59.99],
    PY: ["USD", 3.49, 19.99, 6.99, 39.99],
    QA: ["QAR", 19.99, 99.99, 39.99, 199.99],
    RO: ["RON", 29.99, 149.99, 49.99, 299.99],
    RS: ["EUR", 5.99, 34.99, 9.99, 69.99],
    RU: ["RUB", 449, 2490, 899, 4990],
    RW: ["USD", 4.99, 29.99, 9.99, 59.99],
    SA: ["SAR", 19.99, 129.99, 39.99, 249.99],
    SB: ["USD", 4.99, 29.99, 9.99, 59.99],
    SC: ["USD", 4.99, 29.99, 9.99, 59.99],
    SE: ["SEK", 69, 399, 129, 799],
    SG: ["SGD", 6.98, 39.98, 14.98, 89.98],
    SI: ["EUR", 5.99, 34.99, 9.99, 69.99],
    SK: ["EUR", 5.99, 34.99, 9.99, 69.99],
    SL: ["USD", 4.99, 29.99, 9.99, 59.99],
    SN: ["USD", 5.99, 34.99, 11.99, 69.99],
    SR: ["USD", 4.99, 29.99, 9.99, 69.99],
    ST: ["USD", 4.99, 29.99, 9.99, 59.99],
    SV: ["USD", 3.49, 19.99, 6.99, 39.99],
    SZ: ["USD", 4.99, 29.99, 9.99, 59.99],
    TC: ["USD", 4.99, 29.99, 9.99, 59.99],
    TD: ["USD", 4.99, 29.99, 9.99, 59.99],
    TH: ["THB", 199, 999, 399, 1990],
    TJ: ["USD", 4.99, 29.99, 9.99, 69.99],
    TM: ["USD", 4.99, 29.99, 9.99, 59.99],
    TN: ["USD", 4.99, 29.99, 9.99, 59.99],
    TO: ["USD", 4.99, 29.99, 9.99, 59.99],
    TR: ["TRY", 249.99, 1499.99, 499.99, 2999.99],
    TT: ["USD", 4.99, 29.99, 9.99, 59.99],
    TW: ["TWD", 150, 990, 320, 1990],
    TZ: ["TZS", 14_900, 89_900, 29_900, 179_900],
    UA: ["USD", 5.99, 34.99, 11.99, 69.99],
    UG: ["USD", 5.99, 34.99, 11.99, 69.99],
    US: ["USD", 4.99, 29.99, 9.99, 59.99],
    UY: ["USD", 3.99, 24.99, 7.99, 49.99],
    UZ: ["USD", 4.99, 29.99, 9.99, 69.99],
    VC: ["USD", 4.99, 29.99, 9.99, 59.99],
    VE: ["USD", 3.49, 19.99, 6.99, 39.99],
    VG: ["USD", 4.99, 29.99, 9.99, 59.99],
    VN: ["VND", 149_000, 999_000, 299_000, 1_999_000],
    VU: ["USD", 4.99, 29.99, 9.99, 59.99],
    XK: ["EUR", 5.99, 34.99, 9.99, 69.99],
    YE: ["USD", 4.99, 29.99, 9.99, 59.99],
    ZA: ["ZAR", 99.99, 599.99, 199.99, 1199.99],
    ZM: ["USD", 5.99, 34.99, 11.99, 69.99],
    ZW: ["USD", 5.99, 34.99, 11.99, 69.99],
} satisfies Record<string, PriceRow>;

const PRICE_BY_COUNTRY = new Map<string, PriceRow>(Object.entries(PRICE_ROWS));
const US_ROW: PriceRow = PRICE_ROWS.US;

export const CATALOG_COUNTRIES = [...PRICE_BY_COUNTRY.keys()];

export const Channel = Schema.Literals(["store", "web"]);
export type Channel = typeof Channel.Type;

export interface OfferPrice {
    readonly amount: number;
    readonly channel: Channel;
    readonly currency: string;
    readonly offer: OfferId;
}

const WEB_DISCOUNT = 0.95;
const WEB_FLOOR = 0.92;
const HALF_STEP_BELOW = 20;
const COARSE_STEP = 1000;

const cents = (amount: number) => Math.round(amount * 100) / 100;

// About 5% off, landing on a price ending people expect, always between 92% and 100% of the store price.
export function webAmount(store: number, period: Period): number {
    if (period === "monthly") {
        return store;
    }
    const target = store * WEB_DISCOUNT;
    const fits = (web: number) => web >= store * WEB_FLOOR && web < store;
    if (!Number.isInteger(store)) {
        const web = cents(target < HALF_STEP_BELOW ? Math.round(target * 2) / 2 - 0.01 : Math.round(target) - 0.01);
        return fits(web) ? web : store;
    }
    for (let step = 10 ** Math.max(0, Math.floor(Math.log10(target)) - 1); step >= 1; step /= 10) {
        let ending = 0;
        if (step >= COARSE_STEP) {
            ending = step / 10;
        } else if (step > 1) {
            ending = 1;
        }
        const web = Math.round(target / step) * step - ending;
        if (fits(web)) {
            return web;
        }
    }
    return store;
}

function storeAmount(country: string | null, offer: OfferId) {
    const row = (country === null ? undefined : PRICE_BY_COUNTRY.get(country)) ?? US_ROW;
    const [currency, proMonthly, proAnnual, proBankingMonthly, proBankingAnnual] = row;
    const { period, tier } = OFFERS[offer];
    const amounts =
        tier === "pro"
            ? { annual: proAnnual, monthly: proMonthly }
            : { annual: proBankingAnnual, monthly: proBankingMonthly };
    return { amount: amounts[period], currency };
}

// A null or unknown country pays the US price.
export function offerPrice(country: string | null, offer: OfferId, channel: Channel): OfferPrice {
    const store = storeAmount(country, offer);
    const amount = channel === "web" ? webAmount(store.amount, OFFERS[offer].period) : store.amount;
    return { amount, channel, currency: store.currency, offer };
}

const LEGACY_PRICE_KEY = /^pro_(\w+?)_[a-z]{3}_\d+$/u;
const V2_PRICE_KEY = /^v2_(\w+)_[a-z]{3}_\d+$/u;
const isOfferId = Schema.is(OfferId);

// Off sale on the web, but their Stripe prices still carry these offer names.
const RETIRED_PRICE_OFFERS = new Map<string, HeldPlan>([
    ["banking_annual", { period: "annual", tier: "banking" }],
    ["banking_monthly", { period: "monthly", tier: "banking" }],
    ["pro_lifetime", { period: "lifetime", tier: "pro" }],
]);

// RevenueCat names a web purchase by its Stripe price id, so its plan lives in the price's lookup key.
export function planOfPriceKey(lookupKey: string | null): HeldPlan | null {
    const offer = lookupKey === null ? undefined : V2_PRICE_KEY.exec(lookupKey)?.[1];
    const retired = offer === undefined ? undefined : RETIRED_PRICE_OFFERS.get(offer);
    if (retired) {
        return retired;
    }
    if (isOfferId(offer)) {
        return { period: OFFERS[offer].period, tier: OFFERS[offer].tier };
    }
    const legacy = lookupKey === null ? undefined : LEGACY_PRICE_KEY.exec(lookupKey)?.[1];
    return isPeriod(legacy) ? { period: legacy, tier: "pro_banking" } : null;
}

// Prefixed so a new key never reads as a legacy pro_<period>_<currency>_<minor> key, which grants Pro + Banking.
export const webPriceKey = (price: OfferPrice) =>
    `v2_${price.offer}_${price.currency.toLowerCase()}_${stripeMinorUnits(price)}`;

export function allWebPrices(): OfferPrice[] {
    const countries = [null, ...PRICE_BY_COUNTRY.keys()];
    const prices = countries.flatMap((country) => OfferId.literals.map((offer) => offerPrice(country, offer, "web")));
    return [...new Map(prices.map((price) => [webPriceKey(price), price])).values()];
}

const PORTAL_PRICES_PER_PRODUCT = 20;

// A Stripe portal configuration holds at most 20 prices per product and one per currency and interval, so
// prices are ranked by amount within their currency, then each rank is cut into slots of 20 currencies.
export function portalSlot(price: OfferPrice): number {
    const peers = allWebPrices().filter((other) => other.offer === price.offer);
    const rankOf = (target: OfferPrice) =>
        peers.filter((other) => other.currency === target.currency && other.amount < target.amount).length;
    const rank = rankOf(price);
    const slotsBefore = Array.from({ length: rank }, (_, lower) =>
        Math.ceil(peers.filter((other) => rankOf(other) === lower).length / PORTAL_PRICES_PER_PRODUCT)
    ).reduce((sum, slots) => sum + slots, 0);
    const position = peers
        .filter((other) => rankOf(other) === rank)
        .map((other) => other.currency)
        .sort()
        .indexOf(price.currency);
    return slotsBefore + Math.floor(position / PORTAL_PRICES_PER_PRODUCT);
}
