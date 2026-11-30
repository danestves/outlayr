import { CATALOG_COUNTRIES, offerPrice, sellsBanking } from "@outlayr/money/pro-catalog";
import type { OfferId } from "@outlayr/money/pro-catalog";
import { LANGUAGES } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";

const US_DOLLAR = "US$";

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
            style: "currency",
            trailingZeroDisplay: "stripIfInteger",
        });
        formats.set(currency, format);
        return format;
    };
    const storePrice = (offer: OfferId) => {
        const price = offerPrice(region, offer, "store");
        if (price === null) {
            throw new Error(`No store price for ${offer} in ${region}`);
        }
        return price;
    };
    const partsOf = (offer: OfferId) => {
        const { amount, currency } = storePrice(offer);
        return dollarSign(formatFor(currency).formatToParts(amount));
    };
    const text = (offer: OfferId) => joined(partsOf(offer));

    const proCurrency = storePrice("pro_monthly").currency;
    const banking = sellsBanking(region)
        ? {
              addOnMonthly: text("banking_monthly"),
              addOnYearly: text("banking_annual"),
              monthly: splitCents(partsOf("pro_banking_monthly")),
              yearly: text("pro_banking_annual"),
          }
        : null;

    return {
        banking,
        country: local ? country : null,
        monthly: splitCents(partsOf("pro_monthly")),
        once: text("pro_lifetime"),
        yearly: text("pro_annual"),
        zero: joined(dollarSign(formatFor(proCurrency).formatToParts(0))),
    };
}

export function usPrices(language: Locale) {
    const { monthly, once, yearly } = proPrices(null, language);
    return { monthly: `${monthly.whole}${monthly.fraction}`, once, yearly };
}
