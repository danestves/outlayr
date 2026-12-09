import { decimalsFor } from "@outlayr/money/currency";
import { LANGUAGES } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";

import { formatMoney as format } from "@/lib/money";

export type Currency = "BRL" | "COP" | "EUR" | "JPY" | "KRW" | "MXN" | "USD";

export function formatMoney(amount: number, currency: Currency, locale: SiteLocale): string {
    return format(Math.abs(amount), currency, LANGUAGES[locale].date, decimalsFor(currency));
}

export function signedMoney(amount: number, currency: Currency, income: boolean, locale: SiteLocale): string {
    return `${income ? "+" : "-"}${formatMoney(amount, currency, locale)}`;
}
