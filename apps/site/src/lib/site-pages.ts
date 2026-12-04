import { allPosts } from "content-collections";
import { getIntlayer } from "intlayer";

import { hasKey } from "./has-key";
import { postDay } from "./posts";
import { RATE_MARKETS } from "./rates";
import { HELP_UPDATED, COUNTRIES_UPDATED, compareUpdated, guideUpdated, legalInForce } from "./site";

type SitePage = [path: string, updated: Date | null];

export function sitePages(): SitePage[] {
    const { compare, guides } = getIntlayer("answers");
    const { pages: countries } = getIntlayer("countries");
    const { pages: tools } = getIntlayer("tools");
    const { articles } = getIntlayer("help");
    const today = new Date();
    const rivals = Object.keys(compare).map((slug): [string, Date] => [`/compare/${slug}`, compareUpdated(slug)]);
    const answers = Object.keys(guides).map((slug): [string, Date] => [`/guides/${slug}`, guideUpdated(slug)]);
    const countryPages = Object.keys(countries).map((slug): [string, Date] => [
        `/countries/${slug}`,
        COUNTRIES_UPDATED,
    ]);
    // Keyed by path, so a post in five languages is one sitemap entry with its alternates.
    const posts = [
        ...new Map(allPosts.map((post) => [`/blog/${post.slug}`, postDay(post.published ?? post.date)])).entries(),
    ];
    return [
        ["/", null],
        ["/pricing", null],
        ["/support", null],
        ["/about", null],
        ["/brand", null],
        ["/open", null],
        ["/terms", legalInForce("terms")],
        ["/privacy", legalInForce("privacy")],
        ["/delete-account", legalInForce("delete-account")],
        ["/help", HELP_UPDATED],
        ["/countries", COUNTRIES_UPDATED],
        ["/guides", new Date(Math.max(...answers.map(([, updated]) => updated.getTime())))],
        ["/compare", new Date(Math.max(...rivals.map(([, checked]) => checked.getTime())))],
        ["/tools", null],
        ["/blog", posts.length > 0 ? new Date(Math.max(...posts.map(([, updated]) => updated.getTime()))) : null],
        ...answers,
        ...countryPages,
        ...Object.keys(articles).map((slug): [string, Date] => [`/help/${slug}`, HELP_UPDATED]),
        ...posts,
        // Rate pages change every business day; a fresh lastmod is what gets them recrawled.
        ...Object.keys(tools).map((slug): SitePage => [`/tools/${slug}`, hasKey(RATE_MARKETS, slug) ? today : null]),
        ...rivals,
    ];
}
