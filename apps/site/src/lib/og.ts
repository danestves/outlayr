import type { SiteLocale } from "@outlayr/shared/i18n";

import { copyFor } from "./copy";

// Bump to give every card a new URL after changing src/server/og/card.tsx or any og.content.ts string
// other than the kicker labels, which are hashed already.
export const OG_TEMPLATE = 2;
export const OG_PATH = "/og.png";
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_TITLE_LIMIT = 110;
export const OG_SUBTITLE_LIMIT = 200;
export const OG_FIGURE_LIMIT = 24;
export const OG_WHEN_LIMIT = 40;

export const OG_KINDS = [
    "page",
    "home",
    "blog",
    "guide",
    "help",
    "compare",
    "tool",
    "country",
    "pricing",
    "legal",
] as const;
export type OgKind = (typeof OG_KINDS)[number];

export const OG_ACCENTS = ["vermilion", "green", "blue", "amber"] as const;
export type OgAccent = (typeof OG_ACCENTS)[number];

/** What a section's card draws besides its title. `day` is an ISO day. Paired optional fields show only together. */
export type OgDetail =
    | { readonly day?: string; readonly kind: "blog"; readonly minutes?: number }
    | { readonly country?: string; readonly kind: "country" }
    | { readonly day: string; readonly kind: "legal" }
    | { readonly kind: "pricing"; readonly monthly: string; readonly yearly: string }
    | { readonly figure?: string; readonly kind: "tool"; readonly when?: string }
    | { readonly kind: Exclude<OgKind, "blog" | "country" | "legal" | "pricing" | "tool"> };

export type OgOptions = OgDetail & { readonly accent?: OgAccent; readonly locale: SiteLocale };

export type OgCard = OgDetail & {
    readonly accent: OgAccent;
    readonly locale: SiteLocale;
    readonly subtitle: string;
    readonly title: string;
};

const BRAND_SUFFIX = /\s+[·|]\s+Outlayr$/u;
const SPACES = /\s+/gu;

function clamp(text: string, limit: number): string {
    const points = [...text.replaceAll(SPACES, " ").trim()];
    return points.length > limit
        ? `${points
              .slice(0, limit - 1)
              .join("")
              .trimEnd()}…`
        : points.join("");
}

/** The card a page shares. The logo is on the card, so the " · Outlayr" of its <title> comes off. */
export function ogCard(title: string, subtitle: string, options: OgOptions): OgCard {
    return {
        ...options,
        accent: options.accent ?? "vermilion",
        subtitle: clamp(subtitle, OG_SUBTITLE_LIMIT),
        title: clamp(title.replace(BRAND_SUFFIX, ""), OG_TITLE_LIMIT),
    };
}

/** The detail fields as query entries, in the one order both the URL and its version use. */
function detailEntries(card: OgCard): [string, string][] {
    switch (card.kind) {
        case "blog": {
            return card.day && card.minutes
                ? [
                      ["day", card.day],
                      ["minutes", String(card.minutes)],
                  ]
                : [];
        }
        case "country": {
            return card.country ? [["country", card.country]] : [];
        }
        case "legal": {
            return [["day", card.day]];
        }
        case "pricing": {
            return [
                ["monthly", card.monthly],
                ["yearly", card.yearly],
            ];
        }
        case "tool": {
            return card.figure && card.when
                ? [
                      ["figure", card.figure],
                      ["when", card.when],
                  ]
                : [];
        }
        default: {
            return [];
        }
    }
}

export const ogKicker = (card: OgCard): string => copyFor("og", card.locale).kinds[card.kind];

const HASH_MODULUS = 2 ** 45;

// A plain polynomial hash, because head() reruns in the browser on client navigation and has no node:crypto there.
export function ogVersion(card: OgCard): string {
    const input = [
        OG_TEMPLATE,
        card.kind,
        card.locale,
        card.accent,
        ogKicker(card),
        card.title,
        card.subtitle,
        ...detailEntries(card).flat(),
    ].join("\n");
    let hash = 0;
    for (const char of input) {
        hash = (hash * 131 + (char.codePointAt(0) ?? 0)) % HASH_MODULUS;
    }
    return hash.toString(36);
}

export function ogImagePath(card: OgCard): string {
    const search = new URLSearchParams({ kind: card.kind, locale: card.locale, title: card.title });
    if (card.subtitle) {
        search.set("subtitle", card.subtitle);
    }
    if (card.accent !== "vermilion") {
        search.set("accent", card.accent);
    }
    for (const [key, value] of detailEntries(card)) {
        search.set(key, value);
    }
    search.set("v", ogVersion(card));
    return `${OG_PATH}?${search.toString()}`;
}
