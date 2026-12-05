import { OFFERS, offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";

import { PRICED_REGIONS } from "./pro-prices";
import type { PricedRegion } from "./pro-prices";

const PRICE_TOKEN = /\{price:([A-Z]{2}):([a-z_]+)\}/gu;

const isOffer = (value: string): value is OfferId => Object.hasOwn(OFFERS, value);
const isRegion = (value: string): value is PricedRegion => PRICED_REGIONS.some((region) => region === value);

// Agent files write the ISO code before every non-US amount so CAD and MXN never read as US dollars.
export function catalogPrice(region: PricedRegion, offer: OfferId): string {
    const { amount, currency } = offerPrice(region, offer, "store");
    if (currency === "USD") {
        return new Intl.NumberFormat("en-US", { currency, style: "currency" }).format(amount);
    }
    const cents = Number.isInteger(amount) ? 0 : 2;
    const formatted = new Intl.NumberFormat("en-US", {
        maximumFractionDigits: cents,
        minimumFractionDigits: cents,
    }).format(amount);
    return `${currency} ${formatted}`;
}

export function fillPrices(template: string): string {
    return template.replaceAll(PRICE_TOKEN, (token: string, region: string, offer: string) => {
        if (!isRegion(region) || !isOffer(offer)) {
            throw new Error(`Unknown price token ${token}`);
        }
        return catalogPrice(region, offer);
    });
}
