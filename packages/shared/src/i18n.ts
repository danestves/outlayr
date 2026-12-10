import { SITE_URL } from "./urls";

/** The site's languages, in the order hreflang and the sitemap list them. English has no URL prefix. */
export const SITE_LOCALES = ["en", "es", "pt", "fr", "de", "it", "nl", "ja", "ko"] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];
export const DEFAULT_LOCALE = "en" satisfies SiteLocale;

/** The web app's languages: the site's plus the European Spanish and Portuguese the site serves under es and pt. */
export type Locale = SiteLocale | "es-ES" | "pt-PT";

export const isSiteLocale = (value: string | null | undefined): value is SiteLocale =>
    SITE_LOCALES.some((locale) => locale === value);

/** The first path segment for a locale, or undefined for English. */
export const localePrefix = (locale: SiteLocale): SiteLocale | undefined =>
    locale === DEFAULT_LOCALE ? undefined : locale;

const LOCAL_ORIGIN = "http://local.invalid";
const ABSOLUTE = /^[a-z][a-z\d+.-]*:\/\//iu;
// Protocol-relative and mailto-style links belong to other hosts; leave them as written.
const foreign = (url: string) => !ABSOLUTE.test(url) && (!url.startsWith("/") || url.startsWith("//"));

/** Drops a leading locale segment and a trailing slash, keeping any origin, query and hash. */
export function pathWithoutLocale(url: string): string {
    if (foreign(url)) {
        return url;
    }
    const parsed = new URL(url.endsWith("/") ? url.slice(0, -1) : url, LOCAL_ORIGIN);
    const [, first, ...rest] = parsed.pathname.split("/");
    if (isSiteLocale(first)) {
        parsed.pathname = `/${rest.join("/")}`;
    }
    return ABSOLUTE.test(url) ? parsed.toString() : parsed.toString().slice(LOCAL_ORIGIN.length);
}

/** A path or URL moved under a locale's prefix, replacing any prefix it had. */
export function localizedPath(url: string, locale: SiteLocale): string {
    if (foreign(url)) {
        return url;
    }
    const parsed = new URL(pathWithoutLocale(url), LOCAL_ORIGIN);
    const prefix = localePrefix(locale) ?? "";
    const path = `/${prefix}${parsed.pathname}`.replaceAll(/\/+/gu, "/");
    const trimmed = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
    const origin = ABSOLUTE.test(url) ? new URL(url).origin : "";
    return `${origin}${trimmed}${parsed.search}${parsed.hash}`;
}

/** The locale a path's first segment names, or English. */
export function localeFromPath(path: string): SiteLocale {
    const [, first] = new URL(path, LOCAL_ORIGIN).pathname.split("/");
    return isSiteLocale(first) ? first : DEFAULT_LOCALE;
}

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

export function localeFromParam(param: string | undefined): SiteLocale {
    return isSiteLocale(param) ? param : DEFAULT_LOCALE;
}

function baseLocale(locale: Locale): SiteLocale {
    const [primary] = locale.split("-");
    return isSiteLocale(primary) ? primary : DEFAULT_LOCALE;
}

export function pageUrl(path: string, locale: SiteLocale, origin: string = SITE_URL): string {
    return `${origin}${localizedPath(path, locale)}`;
}

export function sitePageUrl(path: string, locale: Locale): string {
    const [pathname = "/", hash] = path.split("#");
    const siteLocale = baseLocale(locale);
    const prefix = siteLocale === DEFAULT_LOCALE || !isPublished(pathname, siteLocale) ? "" : `/${siteLocale}`;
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
} as const satisfies Partial<Record<SiteLocale, readonly string[]>>;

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
} as const satisfies Partial<Record<SiteLocale, readonly string[]>>;

export type LocalGuidePath = (typeof LOCAL_GUIDES)[keyof typeof LOCAL_GUIDES][number];

const LOCAL_PAGE_LOCALE: ReadonlyMap<string, SiteLocale> = new Map([
    ...(["de", "es", "fr", "pt"] as const).flatMap((locale) =>
        LOCAL_POSTS[locale].map((path) => [path, locale] as const)
    ),
    ...(["en", "es", "pt"] as const).flatMap((locale) => LOCAL_GUIDES[locale].map((path) => [path, locale] as const)),
]);

export const TRANSLATED: Partial<Record<SiteLocale, ReadonlySet<string>>> = {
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

export function isPublished(path: string, locale: SiteLocale): boolean {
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

export function fallbackLocale(path: string): SiteLocale {
    const clean = path.replace(TRAILING_SLASH, "");
    return LOCAL_PAGE_LOCALE.get(clean) ?? (SPANISH_FIRST.has(clean) ? "es" : DEFAULT_LOCALE);
}

// A page asked for in a language it isn't published in moves to the page hreflang x-default names.
export function servedPath(path: string, locale: SiteLocale): string {
    return localizedPath(path, isPublished(path, locale) ? locale : fallbackLocale(path));
}

export function publishedLocales(path: string): SiteLocale[] {
    return SITE_LOCALES.filter((locale) => isPublished(path, locale));
}

export function linkPrefix(path: string, locale: SiteLocale): string | undefined {
    return localePrefix(isPublished(path, locale) ? locale : DEFAULT_LOCALE);
}
