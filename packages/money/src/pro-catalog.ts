import { stripeMinorUnits } from "@outlayr/money/pro-prices";
import * as Schema from "effect/Schema";

export const Entitlement = Schema.Literals(["pro", "banking"]);
export type Entitlement = typeof Entitlement.Type;

export const Tier = Schema.Literals(["pro", "pro_banking", "banking"]);
export type Tier = typeof Tier.Type;

export const Period = Schema.Literals(["monthly", "annual", "lifetime"]);
export type Period = typeof Period.Type;

export const TIER_GRANTS = {
    banking: ["banking"],
    pro: ["pro"],
    pro_banking: ["pro", "banking"],
} as const satisfies Record<Tier, readonly Entitlement[]>;

export const OfferId = Schema.Literals([
    "pro_monthly",
    "pro_annual",
    "pro_lifetime",
    "pro_banking_monthly",
    "pro_banking_annual",
    "banking_monthly",
    "banking_annual",
]);
export type OfferId = typeof OfferId.Type;

interface Offer {
    readonly period: Period;
    readonly playProduct: string;
    readonly storeProduct: string;
    readonly tier: Tier;
}

const APP = "com.tryoutlayr.app";

// Pro + Banking keeps the original product ids so current subscribers stay where they are.
// Play ids are "subscription:base-plan", the way RevenueCat reports them.
export const OFFERS = {
    banking_annual: {
        period: "annual",
        playProduct: "outlayr_banking:yearly",
        storeProduct: `${APP}.banking.annual`,
        tier: "banking",
    },
    banking_monthly: {
        period: "monthly",
        playProduct: "outlayr_banking:monthly",
        storeProduct: `${APP}.banking.monthly`,
        tier: "banking",
    },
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
    pro_lifetime: {
        period: "lifetime",
        playProduct: "outlayr_pro_v2_lifetime",
        storeProduct: `${APP}.pro.v2.lifetime`,
        tier: "pro",
    },
    pro_monthly: {
        period: "monthly",
        playProduct: "outlayr_pro_v2:monthly",
        storeProduct: `${APP}.pro.v2.monthly`,
        tier: "pro",
    },
} as const satisfies Record<OfferId, Offer>;

export interface HeldPlan {
    readonly period: Period;
    readonly tier: Tier;
}

const STRIPE_PRODUCT_PREFIX = "outlayr_";
const LEGACY_STRIPE_PRODUCT = /^outlayr_pro_(\w+)$/u;
const isPeriod = Schema.is(Period);

export const stripeProductId = (offer: OfferId) => `${STRIPE_PRODUCT_PREFIX}v2_${offer}`;

// Off sale, but their owners keep everything the old single Pro included.
const RETIRED_STORE_PRODUCTS = {
    [`${APP}.pro.annual.offer`]: { period: "annual", tier: "pro_banking" },
    [`${APP}.pro.lifetime`]: { period: "lifetime", tier: "pro_banking" },
    "pro:annual-offer": { period: "annual", tier: "pro_banking" },
    pro_lifetime: { period: "lifetime", tier: "pro_banking" },
} satisfies Record<string, HeldPlan>;

const BY_PRODUCT = new Map<string, HeldPlan>([
    ...Object.entries(RETIRED_STORE_PRODUCTS),
    ...Object.values(OFFERS).flatMap(({ period, playProduct, storeProduct, tier }) => [
        [storeProduct, { period, tier }] as const,
        [playProduct, { period, tier }] as const,
    ]),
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

type ProRow = readonly [currency: string, monthly: number, annual: number, lifetime: number];
type BankingRow = readonly [
    currency: string,
    proBankingMonthly: number,
    proBankingAnnual: number,
    bankingMonthly: number,
    bankingAnnual: number,
];

const US_PRO: ProRow = ["USD", 4.99, 29.99, 79.99];

const PRO_ROWS = {
    AE: ["AED", 19.99, 119.99, 299.99],
    AF: ["USD", 4.99, 29.99, 79.99],
    AG: ["USD", 4.99, 29.99, 79.99],
    AI: ["USD", 4.99, 29.99, 79.99],
    AL: ["USD", 4.99, 29.99, 99.99],
    AM: ["USD", 4.99, 29.99, 94.99],
    AO: ["USD", 3.99, 24.99, 79.99],
    AR: ["USD", 3.49, 19.99, 54.99],
    AT: ["EUR", 5.99, 34.99, 89.99],
    AU: ["AUD", 7.99, 49.99, 129.99],
    AZ: ["USD", 4.59, 28.9, 79.99],
    BA: ["EUR", 3.99, 24.99, 84.99],
    BB: ["USD", 5.99, 34.99, 99.99],
    BE: ["EUR", 5.99, 34.99, 89.99],
    BF: ["USD", 3.99, 19.99, 74.99],
    BG: ["EUR", 5.99, 34.99, 89.99],
    BH: ["USD", 4.99, 29.99, 89.99],
    BJ: ["USD", 3.99, 19.99, 74.99],
    BM: ["USD", 4.99, 29.99, 79.99],
    BN: ["USD", 4.99, 29.99, 79.99],
    BO: ["USD", 3.49, 19.99, 54.99],
    BR: ["BRL", 24.9, 149, 479],
    BS: ["USD", 4.99, 29.99, 89.99],
    BT: ["USD", 3.19, 19.99, 79.99],
    BW: ["USD", 3.99, 24.99, 79.99],
    BY: ["USD", 5.99, 34.99, 99.99],
    BZ: ["USD", 4.99, 29.99, 79.99],
    CA: ["CAD", 6.99, 39.99, 99.99],
    CD: ["USD", 3.19, 19.99, 51.99],
    CG: ["USD", 3.99, 24.99, 79.99],
    CH: ["CHF", 4, 25, 70],
    CI: ["USD", 3.99, 24.99, 79.99],
    CL: ["CLP", 4890, 29_000, 79_990],
    CM: ["USD", 3.99, 24.99, 74.99],
    CN: ["CNY", 38, 198, 598],
    CO: ["COP", 13_900, 82_900, 249_900],
    CR: ["USD", 3.99, 24.99, 69.99],
    CV: ["USD", 4.99, 29.99, 79.99],
    CY: ["EUR", 5.99, 34.99, 89.99],
    CZ: ["CZK", 129, 799, 1990],
    DE: ["EUR", 5.99, 34.99, 89.99],
    DK: ["DKK", 39, 249, 699],
    DM: ["USD", 4.99, 29.99, 79.99],
    DO: ["USD", 3.99, 24.99, 69.99],
    DZ: ["USD", 3.49, 19.99, 69.99],
    EC: ["USD", 3.49, 19.99, 54.99],
    EE: ["EUR", 5.99, 34.99, 89.99],
    EG: ["EGP", 84.99, 509.99, 1699.99],
    ES: ["EUR", 5.99, 34.99, 89.99],
    FI: ["EUR", 5.99, 34.99, 89.99],
    FJ: ["USD", 3.99, 24.99, 79.99],
    FM: ["USD", 4.99, 29.99, 79.99],
    FR: ["EUR", 5.99, 34.99, 89.99],
    GA: ["USD", 4.99, 29.99, 79.99],
    GB: ["GBP", 4.99, 29.99, 79.99],
    GD: ["USD", 4.99, 29.99, 79.99],
    GE: ["USD", 5.39, 33.95, 99.99],
    GH: ["USD", 3.99, 24.99, 84.99],
    GM: ["USD", 3.19, 19.99, 51.99],
    GR: ["EUR", 5.99, 34.99, 89.99],
    GT: ["USD", 3.49, 19.99, 54.99],
    GW: ["USD", 3.99, 24.99, 79.99],
    GY: ["USD", 4.99, 29.99, 79.99],
    HK: ["HKD", 38, 228, 588],
    HN: ["USD", 3.49, 19.99, 54.99],
    HR: ["EUR", 5.99, 34.99, 89.99],
    HU: ["HUF", 1790, 11_190, 33_900],
    ID: ["IDR", 59_000, 349_000, 1_199_000],
    IE: ["EUR", 5.99, 34.99, 89.99],
    IL: ["ILS", 14.9, 99.9, 249.9],
    IN: ["INR", 229, 1399, 4599],
    IQ: ["USD", 3.99, 19.99, 74.99],
    IS: ["USD", 5.99, 34.99, 99.99],
    IT: ["EUR", 5.99, 34.99, 89.99],
    JM: ["USD", 4.99, 29.99, 79.99],
    JO: ["USD", 4.99, 29.99, 79.99],
    JP: ["JPY", 800, 5000, 13_000],
    KE: ["USD", 2.99, 19.99, 64.99],
    KG: ["USD", 4.59, 28.9, 72.9],
    KH: ["USD", 3.99, 24.99, 79.99],
    KN: ["USD", 4.99, 29.99, 79.99],
    KR: ["KRW", 6900, 43_900, 129_000],
    KW: ["USD", 4.99, 29.99, 79.99],
    KY: ["USD", 4.99, 29.99, 79.99],
    KZ: ["KZT", 2200, 13_900, 40_990],
    LA: ["USD", 4.99, 29.99, 89.99],
    LB: ["USD", 4.99, 29.99, 79.99],
    LC: ["USD", 4.99, 29.99, 79.99],
    LK: ["USD", 3.99, 24.99, 79.99],
    LR: ["USD", 3.19, 19.99, 51.99],
    LT: ["EUR", 5.99, 34.99, 89.99],
    LU: ["EUR", 5.99, 34.99, 89.99],
    LV: ["EUR", 5.99, 34.99, 89.99],
    LY: ["USD", 3.99, 19.99, 74.99],
    MA: ["USD", 3.99, 24.99, 79.99],
    MD: ["USD", 4.99, 34.99, 99.99],
    ME: ["EUR", 4.99, 24.99, 69.99],
    MG: ["USD", 3.49, 19.99, 79.99],
    MK: ["USD", 3.99, 24.99, 79.99],
    ML: ["USD", 3.99, 19.99, 74.99],
    MM: ["USD", 3.19, 19.99, 51.99],
    MN: ["USD", 3.99, 19.99, 74.99],
    MO: ["USD", 4.99, 29.99, 79.99],
    MR: ["USD", 3.19, 19.99, 79.99],
    MS: ["USD", 4.99, 29.99, 79.99],
    MT: ["EUR", 5.99, 34.99, 89.99],
    MU: ["USD", 3.99, 24.99, 89.99],
    MV: ["USD", 4.99, 29.99, 79.99],
    MW: ["USD", 3.19, 19.99, 79.99],
    MX: ["MXN", 89, 499, 1499],
    MY: ["MYR", 22.5, 129.9, 364.9],
    MZ: ["USD", 3.19, 19.99, 51.99],
    NA: ["USD", 3.99, 24.99, 79.99],
    NE: ["USD", 3.99, 21.99, 74.99],
    NG: ["NGN", 2900, 16_900, 57_900],
    NI: ["USD", 3.49, 19.99, 54.99],
    NL: ["EUR", 5.99, 34.99, 89.99],
    NO: ["NOK", 59, 399, 999],
    NP: ["USD", 3.19, 19.99, 59.99],
    NR: ["USD", 4.99, 29.99, 79.99],
    NZ: ["NZD", 9.99, 49.99, 149.99],
    OM: ["USD", 4.99, 29.99, 79.99],
    PA: ["USD", 3.99, 24.99, 69.99],
    PE: ["PEN", 14.9, 89.9, 249.9],
    PG: ["USD", 4.99, 29.99, 79.99],
    PH: ["PHP", 189, 1120, 3490],
    PK: ["PKR", 649, 3899, 12_900],
    PL: ["PLN", 21.99, 129.99, 399.99],
    PT: ["EUR", 5.99, 34.99, 89.99],
    PW: ["USD", 4.99, 29.99, 79.99],
    PY: ["USD", 3.49, 19.99, 54.99],
    QA: ["QAR", 19.99, 99.99, 299.99],
    RO: ["RON", 24.99, 149.99, 399.99],
    RS: ["EUR", 4.99, 29.99, 89.99],
    RU: ["RUB", 449, 2490, 6990],
    RW: ["USD", 3.19, 19.99, 59.99],
    SA: ["SAR", 19.99, 122.99, 349.99],
    SB: ["USD", 3.19, 19.99, 51.99],
    SC: ["USD", 4.99, 29.99, 79.99],
    SE: ["SEK", 69, 399, 999],
    SG: ["SGD", 6.98, 39.98, 99.98],
    SI: ["EUR", 5.99, 34.99, 89.99],
    SK: ["EUR", 5.99, 34.99, 89.99],
    SL: ["USD", 3.19, 19.99, 51.99],
    SN: ["USD", 3.99, 24.99, 79.99],
    SR: ["USD", 3.99, 24.99, 79.99],
    ST: ["USD", 3.19, 19.99, 79.99],
    SV: ["USD", 3.49, 19.99, 54.99],
    SZ: ["USD", 3.19, 19.99, 79.99],
    TC: ["USD", 4.99, 29.99, 79.99],
    TD: ["USD", 3.99, 24.99, 79.99],
    TH: ["THB", 139, 870, 2250],
    TJ: ["USD", 4.99, 29.99, 85.9],
    TM: ["USD", 4.99, 29.99, 79.99],
    TN: ["USD", 3.99, 21.99, 74.99],
    TO: ["USD", 4.99, 29.99, 79.99],
    TR: ["TRY", 229.99, 1389.99, 3999.99],
    TT: ["USD", 4.99, 29.99, 79.99],
    TW: ["TWD", 150, 990, 2490],
    TZ: ["TZS", 8400, 52_900, 136_900],
    UA: ["USD", 3.49, 21.49, 69.99],
    UG: ["USD", 3.99, 24.99, 79.99],
    UY: ["USD", 3.99, 24.99, 69.99],
    UZ: ["USD", 4.59, 28.9, 72.9],
    VC: ["USD", 4.99, 29.99, 79.99],
    VE: ["USD", 3.49, 19.99, 54.99],
    VG: ["USD", 4.99, 29.99, 79.99],
    VN: ["VND", 109_000, 629_000, 2_099_000],
    VU: ["USD", 3.19, 19.99, 51.99],
    XK: ["EUR", 5.99, 34.99, 89.99],
    YE: ["USD", 3.99, 24.99, 79.99],
    ZA: ["ZAR", 79.99, 489.99, 1499.99],
    ZM: ["USD", 3.99, 19.99, 74.99],
    ZW: ["USD", 3.19, 19.99, 51.99],
} satisfies Record<string, ProRow>;

// Pro + Banking and the add-on are sold only where a bank provider links accounts.
const BANKING_ROWS = {
    CA: ["CAD", 11.99, 69.99, 3.99, 28.99],
    US: ["USD", 9.99, 59.99, 2.99, 24.99],
} satisfies Record<string, BankingRow>;

export type CatalogCountry = keyof typeof PRO_ROWS | "US";
export type BankingCountry = keyof typeof BANKING_ROWS;

const PRO_BY_COUNTRY = new Map<string, ProRow>(Object.entries(PRO_ROWS));
const BANKING_BY_COUNTRY = new Map<string, BankingRow>(Object.entries(BANKING_ROWS));

export const CATALOG_COUNTRIES = ["US", ...PRO_BY_COUNTRY.keys()];

export const sellsBanking = (country: string | null) => country !== null && BANKING_BY_COUNTRY.has(country);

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

function storeAmount(country: string | null, offer: OfferId): { amount: number; currency: string } | null {
    const { period, tier } = OFFERS[offer];
    if (tier === "pro") {
        const [currency, monthly, annual, lifetime] =
            (country === null ? undefined : PRO_BY_COUNTRY.get(country)) ?? US_PRO;
        return { amount: { annual, lifetime, monthly }[period], currency };
    }
    const row = country === null ? undefined : BANKING_BY_COUNTRY.get(country);
    if (!row) {
        return null;
    }
    const [currency, proBankingMonthly, proBankingAnnual, bankingMonthly, bankingAnnual] = row;
    const amounts =
        tier === "pro_banking"
            ? { annual: proBankingAnnual, monthly: proBankingMonthly }
            : { annual: bankingAnnual, monthly: bankingMonthly };
    return { amount: amounts[period], currency };
}

// Null when the offer is not sold in that country; Pro falls back to the US price.
export function offerPrice(country: string | null, offer: OfferId, channel: Channel): OfferPrice | null {
    const store = storeAmount(country, offer);
    if (!store) {
        return null;
    }
    const amount = channel === "web" ? webAmount(store.amount, OFFERS[offer].period) : store.amount;
    return { amount, channel, currency: store.currency, offer };
}

const LEGACY_PRICE_KEY = /^pro_(\w+?)_[a-z]{3}_\d+$/u;
const V2_PRICE_KEY = /^v2_(\w+)_[a-z]{3}_\d+$/u;
const isOfferId = Schema.is(OfferId);

// RevenueCat names a web purchase by its Stripe price id, so its plan lives in the price's lookup key.
export function planOfPriceKey(lookupKey: string | null): HeldPlan | null {
    const offer = lookupKey === null ? undefined : V2_PRICE_KEY.exec(lookupKey)?.[1];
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
    const countries = [null, ...PRO_BY_COUNTRY.keys(), ...BANKING_BY_COUNTRY.keys()];
    const prices = countries.flatMap((country) =>
        OfferId.literals.flatMap((offer) => offerPrice(country, offer, "web") ?? [])
    );
    return [...new Map(prices.map((price) => [webPriceKey(price), price])).values()];
}
