import { CATALOG_COUNTRIES, offerPrice } from "@outlayr/money/pro-catalog";
import { LANGUAGES } from "@outlayr/shared/i18n";
import type { Locale } from "@outlayr/shared/i18n";
import { useLoaderData } from "@tanstack/react-router";
import { useLocale } from "react-intlayer";

import { formatMoney, formatPercent, HOME_CURRENCY, moneyParts } from "./money";

const MINUS = "−";

// LANGUAGES carries these two variants even though the content dictionaries do not serve them yet.
const EURO_LOCALES = new Set(["es-ES", "pt-PT"]);

export function defaultCurrency(country: string | null, locale: Locale): string {
    if (country !== null && CATALOG_COUNTRIES.includes(country)) {
        return offerPrice(country, "pro_monthly", "store").currency;
    }
    return EURO_LOCALES.has(locale) ? "EUR" : HOME_CURRENCY[locale];
}

export function useDefaultCurrency(): string {
    const country = useLoaderData({ from: "__root__" });
    const { locale } = useLocale();
    return defaultCurrency(country, locale);
}

function useTag() {
    const { locale } = useLocale();
    return LANGUAGES[locale].date;
}

export function useMoney() {
    const tag = useTag();
    const fallback = useDefaultCurrency();
    return (value: number, { code = fallback, plus = false, whole = false } = {}) => {
        const negative = value < 0 && Math.round(Math.abs(value) * 100) > 0;
        const positive = plus && value > 0 ? "+" : "";
        const sign = negative ? MINUS : positive;
        return `${sign}${formatMoney(Math.abs(value), code, tag, whole ? 0 : 2)}`;
    };
}

export function usePercent() {
    const tag = useTag();
    return (value: number) => `${value > 0 ? "+" : MINUS}${formatPercent(Math.abs(value), tag)}`;
}

export function useCurrencyMarks() {
    const tag = useTag();
    const parts = moneyParts(1.5, "USD", tag, 2);
    const at = (type: Intl.NumberFormatPartTypes) => parts.findIndex((part) => part.type === type);
    const join = (list: typeof parts) =>
        list
            .map((part) => part.value)
            .join("")
            .trim();
    return {
        decimal: parts[at("decimal")]?.value ?? ".",
        prefix: join(parts.slice(0, at("integer"))),
        suffix: join(parts.slice(at("fraction") + 1)),
        tag,
    };
}
