import {
    allWebPrices,
    OfferId,
    OFFERS,
    portalSlot,
    stripeProductId,
    TIER_GRANTS,
    webPriceKey,
} from "@outlayr/money/pro-catalog";
import type { Entitlement, OfferPrice } from "@outlayr/money/pro-catalog";
import { stripeMinorUnits } from "@outlayr/money/pro-prices";

const STRIPE_API = "https://api.stripe.com/v1";
const STRIPE_VERSION = "2026-04-22.dahlia";
const REVENUECAT_API = "https://api.revenuecat.com/v2";
const SAAS_PERSONAL_TAX_CODE = "txcd_10103000";
const ATTACH_BATCH = 50;
const RETRY_MS = 5000;

const required = (name: string) => {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is not set`);
    }
    return value;
};

const stripeKey = required("STRIPE_SECRET_KEY");
if (/^[rs]k_live_/u.test(stripeKey) && !process.argv.includes("--live")) {
    throw new Error("Refusing a live Stripe key without --live");
}
const revenueCatKey = required("REVENUECAT_V2_SECRET_KEY");
const project = required("REVENUECAT_PROJECT_ID");
const app = required("REVENUECAT_STRIPE_APP_ID");

async function send(url: string, init: RequestInit): Promise<Response> {
    const response = await fetch(url, init);
    if (response.status !== 429) {
        return response;
    }
    await new Promise((resolve) => {
        setTimeout(resolve, RETRY_MS);
    });
    return send(url, init);
}

async function stripe<T>(path: string, body?: Record<string, string>): Promise<T> {
    const response = await send(`${STRIPE_API}${path}`, {
        body: body ? new URLSearchParams(body) : null,
        headers: { Authorization: `Bearer ${stripeKey}`, "Stripe-Version": STRIPE_VERSION },
        method: body ? "POST" : "GET",
    });
    if (!response.ok) {
        throw new Error(`Stripe ${path}: ${response.status} ${await response.text()}`);
    }
    return (await response.json()) as T;
}

async function revenueCat<T>(path: string, body?: unknown): Promise<T> {
    const response = await send(`${REVENUECAT_API}/projects/${project}${path}`, {
        body: body ? JSON.stringify(body) : null,
        headers: { Authorization: `Bearer ${revenueCatKey}`, "Content-Type": "application/json" },
        method: body ? "POST" : "GET",
    });
    if (!response.ok) {
        throw new Error(`RevenueCat ${path}: ${response.status} ${await response.text()}`);
    }
    return (await response.json()) as T;
}

interface StripePrice {
    active: boolean;
    id: string;
    lookup_key: string | null;
    product: string;
}

async function allPrices() {
    const prices: StripePrice[] = [];
    let after: string | undefined;
    for (;;) {
        const cursor = after ? `&starting_after=${after}` : "";
        const page = await stripe<{ data: StripePrice[]; has_more: boolean }>(`/prices?limit=100${cursor}`);
        prices.push(...page.data);
        after = page.data.at(-1)?.id;
        if (!page.has_more) {
            return prices;
        }
    }
}

async function pagedRevenueCat<T>(path: string) {
    const items: T[] = [];
    let next: string | null = `${path}?limit=100`;
    while (next) {
        const page: { items: T[]; next_page: string | null } = await revenueCat(next);
        items.push(...page.items);
        next = page.next_page?.replace(/^.*\/projects\/[^/]+/u, "") ?? null;
    }
    return items;
}

const LEGACY_STRIPE_PRODUCT = /^outlayr_pro_/u;

const PRODUCT_NAMES = {
    banking_annual: "Outlayr Bank sync add-on (yearly)",
    banking_monthly: "Outlayr Bank sync add-on (monthly)",
    pro_annual: "Outlayr Pro (yearly)",
    pro_banking_annual: "Outlayr Pro + Banking (yearly)",
    pro_banking_monthly: "Outlayr Pro + Banking (monthly)",
    pro_lifetime: "Outlayr Pro (lifetime)",
    pro_monthly: "Outlayr Pro (monthly)",
} satisfies Record<OfferId, string>;

async function ensureProducts() {
    for (const offer of OfferId.literals) {
        const found = await send(`${STRIPE_API}/products/${stripeProductId(offer)}`, {
            headers: { Authorization: `Bearer ${stripeKey}` },
        });
        if (found.status === 404) {
            await stripe("/products", {
                id: stripeProductId(offer),
                name: PRODUCT_NAMES[offer],
                tax_code: SAAS_PERSONAL_TAX_CODE,
            });
        }
    }
}

const createPrice = (price: OfferPrice) => {
    const { period } = OFFERS[price.offer];
    const body: Record<string, string> = {
        currency: price.currency.toLowerCase(),
        lookup_key: webPriceKey(price),
        product: stripeProductId(price.offer),
        tax_behavior: "inclusive",
        unit_amount: String(stripeMinorUnits(price)),
    };
    if (period !== "lifetime") {
        body["recurring[interval]"] = period === "monthly" ? "month" : "year";
    }
    return stripe<StripePrice>("/prices", body);
};

await ensureProducts();

const prices = await allPrices();
const existing = new Map(
    prices.flatMap((price) => (price.active && price.lookup_key ? [[price.lookup_key, price.id] as const] : []))
);
const failures: string[] = [];
const wanted = new Map<OfferPrice, string>();
for (const price of allWebPrices()) {
    const key = webPriceKey(price);
    try {
        wanted.set(price, existing.get(key) ?? (await createPrice(price)).id);
    } catch (error) {
        failures.push(`${key}: ${String(error)}`);
    }
}
console.log(`stripe: ${wanted.size} prices ready, ${existing.size} existed`);

// Updates the configurations already named in STRIPE_UPGRADE_PORTAL_CONFIG and creates the slots it lacks.
const portalConfigs = process.env.STRIPE_UPGRADE_PORTAL_CONFIG?.split(",").filter(Boolean) ?? [];
const portalSlots: Map<OfferId, string[]>[] = [];
for (const [price, priceId] of wanted) {
    if (price.offer === "pro_banking_monthly" || price.offer === "pro_banking_annual") {
        const slot = portalSlots[portalSlot(price)] ?? new Map<OfferId, string[]>();
        portalSlots[portalSlot(price)] = slot;
        slot.set(price.offer, [...(slot.get(price.offer) ?? []), priceId]);
    }
}
for (const [index, slot] of portalSlots.entries()) {
    const body: Record<string, string> = {};
    for (const [product, [offer, priceIds]] of [...slot].entries()) {
        body[`features[subscription_update][products][${product}][product]`] = stripeProductId(offer);
        for (const [position, priceId] of priceIds.entries()) {
            body[`features[subscription_update][products][${product}][prices][${position}]`] = priceId;
        }
    }
    const id = portalConfigs[index];
    if (id) {
        await stripe(`/billing_portal/configurations/${id}`, body);
    } else {
        const created = await stripe<{ id: string }>("/billing_portal/configurations", {
            ...body,
            "features[payment_method_update][enabled]": "true",
            "features[subscription_update][default_allowed_updates][0]": "price",
            "features[subscription_update][enabled]": "true",
            "features[subscription_update][proration_behavior]": "always_invoice",
        });
        portalConfigs[index] = created.id;
    }
}
console.log(`STRIPE_UPGRADE_PORTAL_CONFIG=${portalConfigs.slice(0, portalSlots.length).join(",")}`);

interface RevenueCatProduct {
    app_id: string;
    id: string;
    store_identifier: string;
}

const products = await pagedRevenueCat<RevenueCatProduct>("/products");
const byStoreId = new Map(
    products.filter((product) => product.app_id === app).map((product) => [product.store_identifier, product.id])
);
const grants = new Map<Entitlement, string[]>([
    ["banking", []],
    ["pro", []],
]);
for (const [price, priceId] of wanted) {
    let id = byStoreId.get(priceId);
    if (!id) {
        const created = await revenueCat<{ id: string }>("/products", {
            app_id: app,
            display_name: `${price.offer} ${price.currency} ${price.amount}`,
            store_identifier: priceId,
            type: OFFERS[price.offer].period === "lifetime" ? "one_time" : "subscription",
        });
        ({ id } = created);
    }
    for (const entitlement of TIER_GRANTS[OFFERS[price.offer].tier]) {
        grants.get(entitlement)?.push(id);
    }
}
console.log(`revenuecat: ${wanted.size} products ready`);

const { items: entitlements } = await revenueCat<{ items: { id: string; lookup_key: string }[] }>("/entitlements");
const entitlementId = (lookupKey: Entitlement) => {
    const entitlement = entitlements.find((item) => item.lookup_key === lookupKey);
    if (!entitlement) {
        throw new Error(`No ${lookupKey} entitlement`);
    }
    return entitlement.id;
};
const attachedTo = async (lookupKey: Entitlement) =>
    new Set(
        (await pagedRevenueCat<{ id: string }>(`/entitlements/${entitlementId(lookupKey)}/products`)).map(
            (product) => product.id
        )
    );

// Every web price sold before the split, archived ones included, keeps bank sync like the store products.
for (const price of prices) {
    const id = LEGACY_STRIPE_PRODUCT.test(price.product) ? byStoreId.get(price.id) : undefined;
    if (id) {
        grants.get("banking")?.push(id);
    }
}

for (const [lookupKey, productIds] of grants) {
    const attached = await attachedTo(lookupKey);
    const missing = productIds.filter((id) => !attached.has(id));
    for (let start = 0; start < missing.length; start += ATTACH_BATCH) {
        await revenueCat(`/entitlements/${entitlementId(lookupKey)}/actions/attach_products`, {
            product_ids: missing.slice(start, start + ATTACH_BATCH),
        });
    }
    console.log(`entitlement ${lookupKey}: attached ${missing.length}, ${attached.size} already there`);
}

if (failures.length > 0) {
    console.error(`${failures.length} prices failed:\n${failures.join("\n")}`);
    process.exitCode = 1;
}
