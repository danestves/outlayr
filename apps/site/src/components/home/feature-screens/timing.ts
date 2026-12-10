import type { SiteLocale } from "@outlayr/shared/i18n";

export type ItemId =
    | "accounts"
    | "appearance"
    | "applePay"
    | "bank"
    | "budgets"
    | "currencies"
    | "export"
    | "goals"
    | "import"
    | "insights"
    | "languages"
    | "notion"
    | "offline"
    | "privacy"
    | "profiles"
    | "say"
    | "snap"
    | "split"
    | "subscriptions"
    | "type"
    | "watch"
    | "web"
    | "widgets";

// Each screen ends on a settled frame; the extra second keeps it readable before the section advances.
export const FEATURE_STEP_MS: Partial<Record<ItemId, number>> = {
    applePay: 3200,
    import: 3200,
    bank: 7000,
    budgets: 3400,
    currencies: 6200,
    goals: 3400,
    split: 6400,
    web: 3800,
    offline: 5200,
    profiles: 3600,
    notion: 4000,
    export: 3800,
    appearance: 4000,
    privacy: 3400,
    languages: 4000,
};

const DATE_LOCALE: Record<SiteLocale, string> = {
    de: "de-DE",
    en: "en-US",
    es: "es-MX",
    fr: "fr-FR",
    pt: "pt-BR",
    it: "it-IT",
    ja: "ja-JP",
    ko: "ko-KR",
    nl: "nl-NL",
};

export function monthName(month: number, locale: SiteLocale): string {
    return new Intl.DateTimeFormat(DATE_LOCALE[locale], { month: "long", timeZone: "UTC" }).format(
        new Date(Date.UTC(2026, month, 1))
    );
}

export function monthYear(month: number, year: number, locale: SiteLocale): string {
    return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month, 1)));
}

export function dayMonth(date: Date, locale: SiteLocale): string {
    return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    }).format(date);
}

export function dayMonthYear(date: Date, locale: SiteLocale): string {
    return new Intl.DateTimeFormat(DATE_LOCALE[locale], {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
    }).format(date);
}

export function count(value: number, locale: SiteLocale): string {
    return new Intl.NumberFormat(DATE_LOCALE[locale]).format(value);
}
