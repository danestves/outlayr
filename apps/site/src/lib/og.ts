import type { Locale } from "@outlayr/shared/i18n";
import { getIntlayer } from "intlayer";

// Bump to give every card a new URL after changing the template in src/server/og/card.tsx.
// The kicker labels in og.content.ts are hashed already, so editing them needs no bump.
export const OG_TEMPLATE = 1;
export const OG_PATH = "/og.png";
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_TITLE_LIMIT = 110;
export const OG_SUBTITLE_LIMIT = 200;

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

export interface OgCard {
    readonly accent: OgAccent;
    readonly kind: OgKind;
    readonly locale: Locale;
    readonly subtitle: string;
    readonly title: string;
}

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
export function ogCard(
    title: string,
    subtitle: string,
    { accent = "vermilion", kind, locale }: { accent?: OgAccent; kind: OgKind; locale: Locale }
): OgCard {
    return {
        accent,
        kind,
        locale,
        subtitle: clamp(subtitle, OG_SUBTITLE_LIMIT),
        title: clamp(title.replace(BRAND_SUFFIX, ""), OG_TITLE_LIMIT),
    };
}

export const ogKicker = (card: OgCard): string => getIntlayer("og", card.locale).kinds[card.kind];

const HASH_MODULUS = 2 ** 45;

// A plain polynomial hash, because head() reruns in the browser on client navigation and has no node:crypto there.
export function ogVersion(card: OgCard): string {
    const input = [OG_TEMPLATE, card.kind, card.locale, card.accent, ogKicker(card), card.title, card.subtitle].join(
        "\n"
    );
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
    search.set("v", ogVersion(card));
    return `${OG_PATH}?${search.toString()}`;
}
