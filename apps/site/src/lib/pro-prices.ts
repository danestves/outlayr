import { CATALOG_COUNTRIES, offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { LANGUAGES } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";

const US_DOLLAR = "US$";

// These share the $ sign with US dollars, so the site writes the ISO code first.
const CODE_CURRENCIES: ReadonlySet<string> = new Set(["CAD", "MXN"]);

export const PRICED_REGIONS = ["US", "CA", "MX"] as const;
export type PricedRegion = (typeof PRICED_REGIONS)[number];

function codeFirst(parts: Intl.NumberFormatPart[], currency: string): Intl.NumberFormatPart[] {
    const at = parts.findIndex((part) => part.type === "currency");
    if (at === -1) {
        return parts;
    }
    const start = parts[at - 1]?.type === "literal" ? at - 1 : at;
    const end = parts[at + 1]?.type === "literal" ? at + 2 : at + 1;
    return [
        { type: "currency", value: currency },
        { type: "literal", value: "\u00A0" },
        ...parts.slice(0, start),
        ...parts.slice(end),
    ];
}

// Intl prints a bare "$" for several currencies, so the label names the currency.
const CURRENCY_LABELS = new Map([
    ["ARS", "AR$"],
    ["BRL", "R$"],
    ["COP", "COL$"],
    ["EUR", "€"],
    ["GBP", "£"],
    ["INR", "₹"],
    ["USD", US_DOLLAR],
]);

// A local USD price (Ecuador, Panama) would print a bare "$", so it gets the code and then dollarSign's US$.
function currencyDisplay(currency: string, local: boolean): "code" | "symbol" {
    return CODE_CURRENCIES.has(currency) || (local && currency === "USD") ? "code" : "symbol";
}

function dollarSign(parts: Intl.NumberFormatPart[]): Intl.NumberFormatPart[] {
    const code = parts.findIndex((part) => part.type === "currency" && part.value === "USD");
    if (code === -1) {
        return parts;
    }
    const spaced = parts[code + 1]?.type === "literal";
    return [...parts.slice(0, code), { type: "currency", value: US_DOLLAR }, ...parts.slice(code + (spaced ? 2 : 1))];
}

function joined(parts: Intl.NumberFormatPart[]): string {
    return parts.map((part) => part.value).join("");
}

function localeTag(language: SiteLocale, region: string): string {
    return new Intl.Locale(language, { region }).toString();
}

function splitCents(parts: Intl.NumberFormatPart[]) {
    const decimal = parts.findIndex((part) => part.type === "decimal");
    const split = decimal === -1 ? parts.length : decimal;
    return {
        fraction: joined(parts.slice(split)),
        whole: joined(parts.slice(0, split)),
    };
}

export function proPrices(country: string | null, language: SiteLocale) {
    const local = country !== null && country !== "US" && CATALOG_COUNTRIES.includes(country);
    const region = local ? country : "US";
    const numberLocale = local ? localeTag(language, region) : LANGUAGES[language].lang;
    const formats = new Map<string, Intl.NumberFormat>();

    const formatFor = (currency: string) => {
        const cached = formats.get(currency);
        if (cached) {
            return cached;
        }
        const format = new Intl.NumberFormat(numberLocale, {
            currency,
            currencyDisplay: currencyDisplay(currency, local),
            style: "currency",
            trailingZeroDisplay: "stripIfInteger",
        });
        formats.set(currency, format);
        return format;
    };
    const storePrice = (offer: OfferId) => offerPrice(region, offer, "store");
    const partsAt = (amount: number, currency: string) => {
        const parts = formatFor(currency).formatToParts(amount);
        return CODE_CURRENCIES.has(currency) ? codeFirst(parts, currency) : dollarSign(parts);
    };
    const partsOf = (offer: OfferId) => {
        const { amount, currency } = storePrice(offer);
        return partsAt(amount, currency);
    };
    const text = (offer: OfferId) => joined(partsOf(offer));

    const proCurrency = storePrice("pro_monthly").currency;
    const banking = {
        monthly: splitCents(partsOf("pro_banking_monthly")),
        yearly: text("pro_banking_annual"),
    };
    const texts: Record<OfferId, string> = {
        pro_annual: text("pro_annual"),
        pro_banking_annual: text("pro_banking_annual"),
        pro_banking_monthly: text("pro_banking_monthly"),
        pro_monthly: text("pro_monthly"),
    };

    return {
        banking,
        country: local ? country : null,
        currency: proCurrency,
        monthly: splitCents(partsOf("pro_monthly")),
        texts,
        yearly: text("pro_annual"),
        zero: joined(partsAt(0, proCurrency)),
    };
}

export function formatPrice(amount: number, currency: string, language: SiteLocale, country: string | null) {
    const local = country !== null && country !== "US" && CATALOG_COUNTRIES.includes(country);
    const numberLocale = local ? localeTag(language, country) : LANGUAGES[language].lang;
    const format = new Intl.NumberFormat(numberLocale, {
        currency,
        currencyDisplay: currencyDisplay(currency, local),
        style: "currency",
        trailingZeroDisplay: "stripIfInteger",
    });
    const parts = format.formatToParts(amount);
    return joined(CODE_CURRENCIES.has(currency) ? codeFirst(parts, currency) : dollarSign(parts));
}

export function pricedRegion(country: string | null) {
    return country !== null && country !== "US" && CATALOG_COUNTRIES.includes(country) ? country : "US";
}

export function localCountry(country: string | null) {
    return country !== null && (country === "US" || CATALOG_COUNTRIES.includes(country)) ? country : null;
}

export function formatLocalPrice(
    amount: number,
    currency: string,
    language: SiteLocale,
    country: string | null,
    fixed = false
) {
    const region = pricedRegion(country);
    const local = region !== "US";
    const numberLocale = local ? localeTag(language, region) : LANGUAGES[language].lang;
    const parts = new Intl.NumberFormat(numberLocale, {
        currency,
        currencyDisplay: "narrowSymbol",
        style: "currency",
        ...(fixed
            ? { maximumFractionDigits: 2, minimumFractionDigits: 2 }
            : { trailingZeroDisplay: "stripIfInteger" as const }),
    }).formatToParts(amount);
    const label = CURRENCY_LABELS.get(currency);
    if (CODE_CURRENCIES.has(currency) || !label) {
        return joined(codeFirst(parts, currency));
    }
    let text = "";
    let skipSpace = false;
    for (const [index, part] of parts.entries()) {
        if (skipSpace) {
            skipSpace = false;
            continue;
        }
        if (part.type === "currency") {
            text += label;
            if (currency === "USD" && parts[index + 1]?.type === "literal") {
                skipSpace = true;
            }
        } else {
            text += part.value;
        }
    }
    return text;
}

export function usPrices(language: SiteLocale) {
    const { monthly, yearly } = proPrices(null, language);
    return { monthly: `${monthly.whole}${monthly.fraction}`, yearly };
}
