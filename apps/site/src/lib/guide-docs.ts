import type { Locale } from "@outlayr/shared/i18n";
import { createServerFn } from "@tanstack/react-start";
import { allGuideCards, allGuides } from "content-collections";
import type { GuideCard } from "content-collections";

export function guideCard(slug: string, locale: Locale): GuideCard | undefined {
    return allGuideCards.find((card) => card.slug === slug && card.locale === locale);
}

/** Guides that exist in this locale only as documents, with no dictionary entry behind them. */
export function docOnlyCards(locale: Locale, dictionarySlugs: readonly string[]): GuideCard[] {
    return allGuideCards.filter((card) => card.locale === locale && !dictionarySlugs.includes(card.slug));
}

export const getGuideDoc = createServerFn({ method: "GET" })
    .validator((input: { locale: Locale; slug: string }) => input)
    .handler(({ data }) => {
        const doc = allGuides.find((guide) => guide.slug === data.slug && guide.locale === data.locale);
        if (!doc) {
            return null;
        }
        const { date, description, faq, intro, lead, metaTitle, sections, title, updated } = doc;
        return { date, description, faq, intro, lead, metaTitle, sections, title, updated };
    });
