import { DEFAULT_LOCALE } from "@outlayr/shared/i18n";
import { getCollection } from "astro:content";

import { answerSlugs, guideDocs } from "./answers";
import { copyFor } from "./copy";
import { hasKey } from "./has-key";
import { postDay } from "./posts";
import { RATE_MARKETS } from "./rates";
import type { RateSlug } from "./rates";
import {
    CALCULATORS_UPDATED,
    COUNTRIES_UPDATED,
    GUIDES_PUBLISHED,
    HELP_UPDATED,
    PAGES_UPDATED,
    compareUpdated,
    guideUpdated,
    lastRevised,
    legalInForce,
} from "./site";

type SitePage = [path: string, updated: Date | null];

export async function sitePages(rateDays: ReadonlyMap<RateSlug, Date | null>): Promise<SitePage[]> {
    const { pages: tools } = copyFor("tools", DEFAULT_LOCALE);
    const [compare, countries, guides, articles, docs, entries] = await Promise.all([
        answerSlugs("compare"),
        answerSlugs("countries"),
        answerSlugs("guides"),
        answerSlugs("help"),
        guideDocs(),
        getCollection("posts"),
    ]);
    const rivals = compare.map((slug): [string, Date] => [
        `/compare/${slug}`,
        lastRevised(`/compare/${slug}`, compareUpdated(slug)),
    ]);
    // A guide's newest language decides its date.
    const answers = guides.map((slug): [string, Date] => {
        const path = `/guides/${slug}`;
        const days = docs.filter((doc) => doc.slug === slug).map((doc) => postDay(doc.updated).getTime());
        if (hasKey(GUIDES_PUBLISHED, slug)) {
            days.push(lastRevised(path, guideUpdated(slug)).getTime());
        }
        return [path, new Date(Math.max(...days))];
    });
    const countryPages = countries.map((slug): [string, Date] => [`/countries/${slug}`, COUNTRIES_UPDATED]);
    // Keyed by path, so a post in five languages is one sitemap entry with its alternates.
    const posts = [
        ...new Map(
            entries.map(({ data, id }) => [
                `/blog/${id.slice(id.indexOf("/") + 1)}`,
                postDay(data.published ?? data.date),
            ])
        ).entries(),
    ];
    return [
        ["/", PAGES_UPDATED["/"]],
        ["/pricing", PAGES_UPDATED["/pricing"]],
        ["/support", PAGES_UPDATED["/support"]],
        ["/about", PAGES_UPDATED["/about"]],
        ["/brand", PAGES_UPDATED["/brand"]],
        ["/open", PAGES_UPDATED["/open"]],
        ["/faq", PAGES_UPDATED["/faq"]],
        ["/terms", legalInForce("terms")],
        ["/privacy", legalInForce("privacy")],
        ["/delete-account", legalInForce("delete-account")],
        ["/help", HELP_UPDATED],
        ["/countries", COUNTRIES_UPDATED],
        ["/guides", new Date(Math.max(...answers.map(([, updated]) => updated.getTime())))],
        ["/compare", new Date(Math.max(...rivals.map(([, checked]) => checked.getTime())))],
        ["/tools", PAGES_UPDATED["/tools"]],
        ["/blog", posts.length > 0 ? new Date(Math.max(...posts.map(([, updated]) => updated.getTime()))) : null],
        ...answers,
        ...countryPages,
        ...articles.map((slug): [string, Date] => [`/help/${slug}`, HELP_UPDATED]),
        ...posts,
        // Rate pages change every business day; the feed's own date is what gets them recrawled.
        ...Object.keys(tools).map((slug): SitePage => [
            `/tools/${slug}`,
            hasKey(RATE_MARKETS, slug) ? (rateDays.get(slug) ?? null) : CALCULATORS_UPDATED,
        ]),
        ...rivals,
    ];
}
