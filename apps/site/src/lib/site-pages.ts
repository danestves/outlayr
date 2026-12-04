import { allGuideCards, allPosts } from "content-collections";
import { getIntlayer } from "intlayer";

import { hasKey } from "./has-key";
import { postDay } from "./posts";
import { RATE_MARKETS } from "./rates";
import { HELP_UPDATED, compareUpdated, guideUpdated, lastRevised, legalInForce } from "./site";

type SitePage = [path: string, updated: Date | null];

export function sitePages(): SitePage[] {
    const { compare, guides } = getIntlayer("answers");
    const { pages: tools } = getIntlayer("tools");
    const { articles } = getIntlayer("help");
    const today = new Date();
    const rivals = Object.keys(compare).map((slug): [string, Date] => [
        `/compare/${slug}`,
        lastRevised(`/compare/${slug}`, compareUpdated(slug)),
    ]);
    // A guide's newest language decides its date, whether a dictionary entry or a document wrote it.
    const guideDays = new Map(
        Object.keys(guides).map((slug) => [`/guides/${slug}`, lastRevised(`/guides/${slug}`, guideUpdated(slug))])
    );
    for (const card of allGuideCards) {
        const path = `/guides/${card.slug}`;
        const day = new Date(`${card.updated}T00:00:00Z`);
        const known = guideDays.get(path);
        guideDays.set(path, known && known > day ? known : day);
    }
    const answers = [...guideDays.entries()];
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
        ["/guides", new Date(Math.max(...answers.map(([, updated]) => updated.getTime())))],
        ["/compare", new Date(Math.max(...rivals.map(([, checked]) => checked.getTime())))],
        ["/tools", null],
        ["/blog", posts.length > 0 ? new Date(Math.max(...posts.map(([, updated]) => updated.getTime()))) : null],
        ...answers,
        ...Object.keys(articles).map((slug): [string, Date] => [`/help/${slug}`, HELP_UPDATED]),
        ...posts,
        // Rate pages change every business day; a fresh lastmod is what gets them recrawled.
        ...Object.keys(tools).map((slug): SitePage => [`/tools/${slug}`, hasKey(RATE_MARKETS, slug) ? today : null]),
        ...rivals,
    ];
}
