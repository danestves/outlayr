import { CATALOG_COUNTRIES, offerPrice } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { LANGUAGES } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";

const US_DOLLAR = "US$";

// Intl prints a bare "$" for several currencies, so the label names the currency.
const CURRENCY_LABELS = new Map([
    ["ARS", "AR$"],
    ["BRL", "R$"],
    ["CAD", "CA$"],
    ["COP", "COL$"],
    ["EUR", "€"],
    ["GBP", "£"],
    ["INR", "₹"],
    ["MXN", "MX$"],
    ["USD", US_DOLLAR],
]);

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

function splitCents(parts: Intl.NumberFormatPart[]) {
    const decimal = parts.findIndex((part) => part.type === "decimal");
    const split = decimal === -1 ? parts.length : decimal;
    return {
        fraction: joined(parts.slice(split)),
        whole: joined(parts.slice(0, split)),
    };
}

export function proPrices(country: string | null, language: Locale) {
    const local = country !== null && country !== "US" && CATALOG_COUNTRIES.includes(country);
    const region = local ? country : "US";
    const numberLocale = local ? `${language}-${region}` : LANGUAGES[language].lang;
    const formats = new Map<string, Intl.NumberFormat>();

    const formatFor = (currency: string) => {
        const cached = formats.get(currency);
        if (cached) {
            return cached;
        }
        const format = new Intl.NumberFormat(numberLocale, {
            currency,
            currencyDisplay: local && currency === "USD" ? "code" : undefined,
            style: "currency",
            trailingZeroDisplay: "stripIfInteger",
        });
        formats.set(currency, format);
        return format;
    };
    const storePrice = (offer: OfferId) => offerPrice(region, offer, "store");
    const partsOf = (offer: OfferId) => {
        const { amount, currency } = storePrice(offer);
        return dollarSign(formatFor(currency).formatToParts(amount));
    };
    const text = (offer: OfferId) => joined(partsOf(offer));

    const proCurrency = storePrice("pro_monthly").currency;
    const banking = {
        monthly: splitCents(partsOf("pro_banking_monthly")),
        yearly: text("pro_banking_annual"),
    };

    return {
        banking,
        country: local ? country : null,
        monthly: splitCents(partsOf("pro_monthly")),
        yearly: text("pro_annual"),
        zero: joined(dollarSign(formatFor(proCurrency).formatToParts(0))),
    };
}

export function formatPrice(amount: number, currency: string, language: Locale, country: string | null) {
    const local = country !== null && country !== "US" && CATALOG_COUNTRIES.includes(country);
    const numberLocale = local ? `${language}-${country}` : LANGUAGES[language].lang;
    const format = new Intl.NumberFormat(numberLocale, {
        currency,
        currencyDisplay: local && currency === "USD" ? "code" : undefined,
        style: "currency",
        trailingZeroDisplay: "stripIfInteger",
    });
    return joined(dollarSign(format.formatToParts(amount)));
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
    language: Locale,
    country: string | null,
    fixed = false
) {
    const region = pricedRegion(country);
    const local = region !== "US";
    const numberLocale = local ? `${language}-${region}` : LANGUAGES[language].lang;
    const parts = new Intl.NumberFormat(numberLocale, {
        currency,
        currencyDisplay: "narrowSymbol",
        style: "currency",
        ...(fixed
            ? { maximumFractionDigits: 2, minimumFractionDigits: 2 }
            : { trailingZeroDisplay: "stripIfInteger" as const }),
    }).formatToParts(amount);
    const label = CURRENCY_LABELS.get(currency) ?? currency;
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

export function usPrices(language: Locale) {
    const { monthly, yearly } = proPrices(null, language);
    return { monthly: `${monthly.whole}${monthly.fraction}`, yearly };
}
