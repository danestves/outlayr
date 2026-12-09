import { defaultLocale, getLocalizedUrl, getPrefix, isDeclaredLocale, locales, validatePrefix } from "intlayer";
import type { DeclaredLocales } from "intlayer";

import { SITE_URL } from "./urls";

export type Locale = DeclaredLocales;

interface LanguageMeta {
    date: string;
    hreflang: string;
    image: string;
    lang: string;
    name: string;
    og: string;
}

type EuropeanLocale = "es-ES" | "pt-PT";
type BaseLocale = Exclude<Locale, EuropeanLocale>;

const BASE_LANGUAGES = {
    en: { date: "en-GB", hreflang: "en", image: "/og/en.png", lang: "en", name: "English", og: "en_US" },
    de: { date: "de-DE", hreflang: "de", image: "/og/de.png", lang: "de", name: "Deutsch", og: "de_DE" },
    es: { date: "es-419", hreflang: "es", image: "/og/es.png?v=2", lang: "es-419", name: "Español", og: "es_LA" },
    pt: { date: "pt-BR", hreflang: "pt", image: "/og/pt.png", lang: "pt-BR", name: "Português", og: "pt_BR" },
    fr: { date: "fr-FR", hreflang: "fr", image: "/og/fr.png", lang: "fr", name: "Français", og: "fr_FR" },
    it: { date: "it-IT", hreflang: "it", image: "/og/en.png", lang: "it", name: "Italiano", og: "it_IT" },
    nl: { date: "nl-NL", hreflang: "nl", image: "/og/en.png", lang: "nl", name: "Nederlands", og: "nl_NL" },
    ja: { date: "ja-JP", hreflang: "ja", image: "/og/en.png", lang: "ja", name: "日本語", og: "ja_JP" },
    ko: { date: "ko-KR", hreflang: "ko", image: "/og/en.png", lang: "ko", name: "한국어", og: "ko_KR" },
} as const satisfies Record<BaseLocale, LanguageMeta>;

export const LANGUAGES = {
    ...BASE_LANGUAGES,
    "es-ES": {
        date: "es-ES",
        hreflang: "es-ES",
        image: "/og/es.png?v=2",
        lang: "es-ES",
        name: "Español (España)",
        og: "es_ES",
    },
    "pt-PT": {
        date: "pt-PT",
        hreflang: "pt-PT",
        image: "/og/pt.png",
        lang: "pt-PT",
        name: "Português (Portugal)",
        og: "pt_PT",
    },
} as const satisfies Record<BaseLocale | EuropeanLocale, LanguageMeta>;

export function localeFromParam(param: string | undefined): Locale {
    const { localePrefix } = validatePrefix(param);
    return isDeclaredLocale(localePrefix) ? localePrefix : defaultLocale;
}

function baseLocale(locale: Locale): Locale {
    const [primary = locale] = locale.split("-");
    return isDeclaredLocale(primary) ? primary : locale;
}

export function pageUrl(path: string, locale: Locale, origin: string = SITE_URL): string {
    return `${origin}${getLocalizedUrl(path, locale)}`;
}

export function sitePageUrl(path: string, locale: Locale): string {
    const [pathname = "/", hash] = path.split("#");
    const siteLocale = baseLocale(locale);
    const prefix = siteLocale === defaultLocale || !isPublished(pathname, siteLocale) ? "" : `/${siteLocale}`;
    const localized = prefix && pathname === "/" ? prefix : `${prefix}${pathname}`;
    return `${SITE_URL}${localized}${hash === undefined ? "" : `#${hash}`}`;
}

// Every language but English and Spanish serves only its translated pages, so no English sits under its prefix.
const TOOL_PATHS = [
    "/tools",
    "/tools/50-30-20-budget-calculator",
    "/tools/installment-calculator",
    "/tools/split-expenses-calculator",
    "/tools/subscription-cost-calculator",
];

const COMPARE_PATHS = [
    "/compare",
    "/compare/copilot",
    "/compare/everydollar",
    "/compare/fintonic",
    "/compare/goodbudget",
    "/compare/monarch",
    "/compare/monefy",
    "/compare/money-lover",
    "/compare/pocketguard",
    "/compare/rocket-money",
    "/compare/spendee",
    "/compare/wallet",
    "/compare/ynab",
];

const HELP_PATHS = [
    "/help",
    "/help/how-does-apple-pay-logging-work",
    "/help/can-i-track-expenses-in-several-currencies",
    "/help/does-outlayr-link-my-bank",
    "/help/how-do-i-add-an-expense-by-voice",
    "/help/how-do-i-scan-a-receipt",
    "/help/how-do-subscription-reminders-work",
    "/help/how-do-i-track-an-installment-purchase",
];

const PAGE_PATHS = [
    "/",
    "/pricing",
    "/about",
    "/brand",
    ...COMPARE_PATHS,
    "/open",
    "/support",
    "/faq",
    ...HELP_PATHS,
    "/privacy",
    "/terms",
    "/delete-account",
    "/guides",
    "/guides/expense-tracker-template",
    ...TOOL_PATHS,
];

const STUDENT_BUDGET_POST = "/blog/student-budget-app";
const GASTOS_HORMIGA_POST = "/blog/gastos-hormiga";
const BLOG_PATHS = ["/blog", STUDENT_BUDGET_POST, GASTOS_HORMIGA_POST];

// Posts written for one language's readers, with no other version for hreflang to point at.
const LOCAL_POSTS = {
    de: ["/blog/haushaltsbuch-app", "/blog/abos-verwalten", "/blog/ausgaben-tracker-app"],
    es: ["/blog/aguinaldo", "/blog/cuesta-de-enero"],
    fr: ["/blog/application-gestion-budget-gratuite", "/blog/suivi-des-abonnements", "/blog/application-depenses"],
    pt: [
        "/blog/controle-financeiro-pelo-app",
        "/blog/app-de-orcamento",
        "/blog/controle-de-assinaturas",
        "/blog/planilha-ou-app-de-controle-financeiro",
    ],
} as const satisfies Partial<Record<Locale, readonly string[]>>;

// Guides written for one market, served only in that market's language. apps/site/content/guides holds their text.
export const LOCAL_GUIDES = {
    en: ["/guides/free-open-source-ynab-alternatives", "/guides/income-and-expense-tracker"],
    es: [
        "/guides/app-para-controlar-gastos-argentina",
        "/guides/cuotas-o-contado",
        "/guides/fintonic-alternatives",
        "/guides/meses-sin-intereses",
        "/guides/plata-prestada-a-un-amigo",
    ],
    pt: ["/guides/split-expenses"],
} as const satisfies Partial<Record<Locale, readonly string[]>>;

export type LocalGuidePath = (typeof LOCAL_GUIDES)[keyof typeof LOCAL_GUIDES][number];

const LOCAL_PAGE_LOCALE: ReadonlyMap<string, Locale> = new Map([
    ...(["de", "es", "fr", "pt"] as const).flatMap((locale) =>
        LOCAL_POSTS[locale].map((path) => [path, locale] as const)
    ),
    ...(["en", "es", "pt"] as const).flatMap((locale) => LOCAL_GUIDES[locale].map((path) => [path, locale] as const)),
]);

export const TRANSLATED: Partial<Record<Locale, ReadonlySet<string>>> = {
    de: new Set([...PAGE_PATHS, ...BLOG_PATHS, ...LOCAL_POSTS.de]),
    fr: new Set([
        ...PAGE_PATHS,
        "/guides/best-budget-apps-canada",
        "/guides/best-budget-apps-france",
        ...BLOG_PATHS,
        ...LOCAL_POSTS.fr,
    ]),
    pt: new Set([
        ...PAGE_PATHS,
        "/guides/50-30-20-rule",
        "/guides/best-expense-tracker-apps-brazil",
        ...BLOG_PATHS,
        ...LOCAL_POSTS.pt,
        ...LOCAL_GUIDES.pt,
    ]),
    it: new Set(),
    nl: new Set(),
    ja: new Set(),
    ko: new Set(),
};

const TRAILING_SLASH = /(?<=.)\/$/u;

export function isPublished(path: string, locale: Locale): boolean {
    const clean = path.replace(TRAILING_SLASH, "");
    const owner = LOCAL_PAGE_LOCALE.get(clean);
    return owner === undefined ? (TRANSLATED[locale]?.has(clean) ?? true) : owner === locale;
}

// Their searchers write in Spanish, so hreflang x-default sends unmatched languages to the Spanish page.
const SPANISH_FIRST: ReadonlySet<string> = new Set([
    "/countries",
    "/countries/venezuela",
    "/countries/mexico",
    "/countries/argentina",
    "/countries/colombia",
    "/guides/how-to-pay-cashea",
    "/tools/dolar-bcv-hoy",
    "/tools/dolar-hoy-argentina",
    "/tools/dolar-hoy-bolivia",
]);

export function fallbackLocale(path: string): Locale {
    const clean = path.replace(TRAILING_SLASH, "");
    return LOCAL_PAGE_LOCALE.get(clean) ?? (SPANISH_FIRST.has(clean) ? "es" : defaultLocale);
}

// A page asked for in a language it isn't published in moves to the page hreflang x-default names.
export function servedPath(path: string, locale: Locale): string {
    return getLocalizedUrl(path, isPublished(path, locale) ? locale : fallbackLocale(path));
}

export function publishedLocales(path: string): Locale[] {
    return locales.filter((locale) => isPublished(path, locale));
}

export function linkPrefix(path: string, locale: Locale): string | undefined {
    return getPrefix(isPublished(path, locale) ? locale : defaultLocale).localePrefix;
}
