import type { LocalGuidePath, Locale } from "@outlayr/shared/i18n";
import type { getIntlayer } from "intlayer";

import { hasKey } from "./has-key";

type Answers = ReturnType<typeof getIntlayer<"answers">>;
type CountryPages = ReturnType<typeof getIntlayer<"countries">>["pages"];
type ToolPages = ReturnType<typeof getIntlayer<"tools">>["pages"];

export type PageRef =
    | `/compare/${Extract<keyof Answers["compare"], string>}`
    | `/countries/${Extract<keyof CountryPages, string>}`
    | `/guides/${Extract<keyof Answers["guides"], string>}`
    | LocalGuidePath
    | `/tools/${Extract<keyof ToolPages, string>}`;

/** The app speaks more languages than this site, which stays English and Spanish. */
export const APP_LANGUAGES = ["en", "de", "es-419", "es-ES", "fr", "pt-BR", "pt-PT"] as const;
export const COMPANY = "danestves LLC";
export const COMPANY_URL = "https://danestves.com/";
export const LICENSE = "GPL-3.0";
export const SOURCE_URL = "https://github.com/danestves/outlayr";
export const WIKIDATA_URL = "https://www.wikidata.org/wiki/Q141838558";
export const X_URL = "https://x.com/tryoutlayr";
export const INSTAGRAM_URL = "https://www.instagram.com/tryoutlayr/";
export const LINKEDIN_URL = "https://www.linkedin.com/company/tryoutlayr";
export const TIKTOK_URL = "https://www.tiktok.com/@tryoutlayr";
export const FOUNDER = {
    github: "https://github.com/danestves",
    image: "/about/daniel-esteves.webp",
    website: "https://danestves.com",
    x: "https://x.com/danestves",
} as const;

export const RIVALS_CHECKED = new Date(Date.UTC(2026, 9, 7));

const RIVALS_RECHECKED = {
    copilot: new Date(Date.UTC(2026, 9, 23)),
    everydollar: new Date(Date.UTC(2026, 9, 23)),
    fintonic: new Date(Date.UTC(2026, 10, 7)),
    goodbudget: new Date(Date.UTC(2026, 9, 23)),
    monefy: new Date(Date.UTC(2026, 9, 23)),
    "money-lover": new Date(Date.UTC(2026, 9, 26)),
    spendee: new Date(Date.UTC(2026, 9, 23)),
    ynab: new Date(Date.UTC(2026, 9, 23)),
};

export function rivalChecked(slug: string): Date {
    return hasKey(RIVALS_RECHECKED, slug) ? RIVALS_RECHECKED[slug] : RIVALS_CHECKED;
}

// A refresh that rewrote only some languages of a page; its other languages keep the shared date.
const REVISED = new Map<string, Partial<Record<Locale, Date>>>([
    ["/compare/fintonic", { es: new Date(Date.UTC(2026, 11, 3)) }],
    ["/guides/best-expense-tracker-apps", { en: new Date(Date.UTC(2026, 11, 7)), es: new Date(Date.UTC(2026, 11, 7)) }],
    [
        "/guides/best-expense-tracker-apps-brazil",
        { en: new Date(Date.UTC(2026, 11, 7)), es: new Date(Date.UTC(2026, 11, 7)) },
    ],
    [
        "/guides/best-expense-tracker-apps-latin-america",
        { en: new Date(Date.UTC(2026, 11, 7)), es: new Date(Date.UTC(2026, 11, 7)) },
    ],
    [
        "/guides/best-multi-currency-budget-apps",
        { en: new Date(Date.UTC(2026, 11, 7)), es: new Date(Date.UTC(2026, 11, 7)) },
    ],
    ["/guides/best-open-source-expense-tracker-apps", { es: new Date(Date.UTC(2026, 11, 7)) }],
    [
        "/guides/best-subscription-tracker-apps",
        { en: new Date(Date.UTC(2026, 11, 7)), es: new Date(Date.UTC(2026, 11, 7)) },
    ],
    ["/guides/ynab-alternatives", { en: new Date(Date.UTC(2026, 11, 7)), es: new Date(Date.UTC(2026, 11, 7)) }],
    ["/guides/expense-tracker-template", { es: new Date(Date.UTC(2026, 11, 3)) }],
]);

export function revised(path: string, locale: Locale, shared: Date): Date {
    return REVISED.get(path)?.[locale] ?? shared;
}

export function lastRevised(path: string, shared: Date): Date {
    const days = Object.values(REVISED.get(path) ?? {});
    return new Date(Math.max(shared.getTime(), ...days.map((day) => day.getTime())));
}

export const EXPORTS_CHECKED = new Date(Date.UTC(2026, 9, 23));

export function compareUpdated(slug: string): Date {
    const checked = rivalChecked(slug);
    return checked > EXPORTS_CHECKED ? checked : EXPORTS_CHECKED;
}

export const LISTS_CHECKED = new Date(Date.UTC(2026, 9, 9));

const LISTS_RECHECKED = {
    "best-budget-apps": new Date(Date.UTC(2026, 9, 23)),
    "best-budget-apps-canada": new Date(Date.UTC(2026, 10, 7)),
    "best-budget-apps-france": new Date(Date.UTC(2026, 10, 7)),
    "best-expense-tracker-apps": new Date(Date.UTC(2026, 10, 7)),
    "best-expense-tracker-apps-brazil": new Date(Date.UTC(2026, 10, 7)),
    "best-expense-tracker-apps-latin-america": new Date(Date.UTC(2026, 10, 3)),
    "best-open-source-expense-tracker-apps": new Date(Date.UTC(2026, 10, 7)),
    "50-30-20-rule": new Date(Date.UTC(2026, 10, 17)),
    "best-multi-currency-budget-apps": new Date(Date.UTC(2026, 10, 17)),
    "best-subscription-tracker-apps": new Date(Date.UTC(2026, 10, 17)),
    "cancel-app-store-subscription": new Date(Date.UTC(2026, 10, 17)),
    "cancel-chatgpt-subscription": new Date(Date.UTC(2026, 10, 17)),
    "cancel-google-play-subscription": new Date(Date.UTC(2026, 10, 17)),
    "how-to-cancel-a-subscription": new Date(Date.UTC(2026, 10, 17)),
    "budget-app-without-bank-account": new Date(Date.UTC(2026, 10, 16)),
    "budget-app-for-couples": new Date(Date.UTC(2026, 10, 24)),
    "budget-categories": new Date(Date.UTC(2026, 10, 17)),
    "how-much-do-budget-apps-cost": new Date(Date.UTC(2026, 10, 17)),
    "how-to-pay-cashea": new Date(Date.UTC(2026, 10, 7)),
    "mint-alternative": new Date(Date.UTC(2026, 9, 23)),
    "multi-currency-expense-tracker": new Date(Date.UTC(2026, 10, 11)),
    "track-money-sent-home": new Date(Date.UTC(2026, 10, 3)),
    "what-is-rocket-money": new Date(Date.UTC(2026, 10, 17)),
    "ynab-alternatives": new Date(Date.UTC(2026, 9, 23)),
};

export function listChecked(slug: string): Date {
    return hasKey(LISTS_RECHECKED, slug) ? LISTS_RECHECKED[slug] : LISTS_CHECKED;
}

export const GUIDES_UPDATED = new Date(Date.UTC(2026, 9, 23));

export function guideUpdated(slug: string): Date {
    const checked = listChecked(slug);
    return checked > GUIDES_UPDATED ? checked : GUIDES_UPDATED;
}

export const GUIDES_PUBLISHED = {
    "50-30-20-rule": new Date(Date.UTC(2026, 10, 17)),
    "ai-expense-tracker": new Date(Date.UTC(2026, 9, 23)),
    "apple-pay-expense-tracker": new Date(Date.UTC(2026, 9, 3)),
    "best-budget-apps": new Date(Date.UTC(2026, 9, 23)),
    "best-budget-apps-canada": new Date(Date.UTC(2026, 10, 7)),
    "best-budget-apps-france": new Date(Date.UTC(2026, 10, 7)),
    "best-expense-tracker-apps": new Date(Date.UTC(2026, 9, 9)),
    "best-expense-tracker-apps-brazil": new Date(Date.UTC(2026, 10, 7)),
    "best-expense-tracker-apps-latin-america": new Date(Date.UTC(2026, 10, 3)),
    "best-multi-currency-budget-apps": new Date(Date.UTC(2026, 10, 17)),
    "best-open-source-expense-tracker-apps": new Date(Date.UTC(2026, 9, 20)),
    "best-subscription-tracker-apps": new Date(Date.UTC(2026, 9, 9)),
    "budget-app-without-bank-account": new Date(Date.UTC(2026, 10, 16)),
    "budget-app-for-couples": new Date(Date.UTC(2026, 10, 24)),
    "budget-categories": new Date(Date.UTC(2026, 10, 17)),
    "budget-planner": new Date(Date.UTC(2026, 9, 7)),
    "cancel-app-store-subscription": new Date(Date.UTC(2026, 10, 17)),
    "cancel-chatgpt-subscription": new Date(Date.UTC(2026, 10, 17)),
    "cancel-google-play-subscription": new Date(Date.UTC(2026, 10, 17)),
    "expense-tracker-template": new Date(Date.UTC(2026, 9, 9)),
    "how-much-do-budget-apps-cost": new Date(Date.UTC(2026, 10, 17)),
    "how-to-cancel-a-subscription": new Date(Date.UTC(2026, 10, 17)),
    "how-to-pay-cashea": new Date(Date.UTC(2026, 10, 7)),
    "how-to-track-expenses": new Date(Date.UTC(2026, 9, 23)),
    "mint-alternative": new Date(Date.UTC(2026, 9, 7)),
    "multi-currency-expense-tracker": new Date(Date.UTC(2026, 9, 3)),
    "receipt-scanner": new Date(Date.UTC(2026, 9, 3)),
    "subscription-tracker": new Date(Date.UTC(2026, 9, 7)),
    "track-money-sent-home": new Date(Date.UTC(2026, 10, 3)),
    "voice-expense-tracker": new Date(Date.UTC(2026, 9, 9)),
    "what-is-rocket-money": new Date(Date.UTC(2026, 10, 17)),
    "ynab-alternatives": new Date(Date.UTC(2026, 9, 23)),
} satisfies Record<keyof Answers["guides"], Date>;

export const COUNTRIES_UPDATED = new Date(Date.UTC(2026, 11, 7));

export const HELP_PUBLISHED = new Date(Date.UTC(2026, 10, 17));
export const HELP_UPDATED = new Date(Date.UTC(2026, 10, 17));

// Docker builds exclude .git, so these come from each route's and dictionary's last commit and are bumped by hand.
export const PAGES_UPDATED = {
    "/": new Date(Date.UTC(2026, 11, 2)),
    "/about": new Date(Date.UTC(2026, 11, 5)),
    "/brand": new Date(Date.UTC(2026, 11, 5)),
    "/faq": new Date(Date.UTC(2026, 11, 5)),
    "/open": new Date(Date.UTC(2026, 10, 19)),
    "/pricing": new Date(Date.UTC(2026, 11, 5)),
    "/support": new Date(Date.UTC(2026, 10, 21)),
    "/tools": new Date(Date.UTC(2026, 11, 5)),
} as const;

export const CALCULATORS_UPDATED = new Date(Date.UTC(2026, 11, 3));

export const LEGAL_DAYS = {
    "delete-account": new Date(Date.UTC(2026, 10, 28)),
    privacy: new Date(Date.UTC(2026, 11, 7)),
    terms: new Date(Date.UTC(2026, 11, 6)),
} as const;

export function legalInForce(document: keyof typeof LEGAL_DAYS): Date | null {
    return LEGAL_DAYS[document].getTime() > Date.now() ? null : LEGAL_DAYS[document];
}

export function legalDate(document: keyof typeof LEGAL_DAYS, dateLocale: string): string {
    return longDate(LEGAL_DAYS[document], dateLocale);
}

export function longDate(day: Date, dateLocale: string): string {
    return day.toLocaleDateString(dateLocale, {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
        year: "numeric",
    });
}
