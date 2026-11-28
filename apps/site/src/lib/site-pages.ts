import { defaultLocale, getIntlayer } from "intlayer";

import { postDay, postsIn } from "./posts";
import { HELP_UPDATED, compareUpdated, guideUpdated, legalInForce } from "./site";

export function sitePages(): [path: string, updated: Date | null][] {
    const { compare, guides } = getIntlayer("answers");
    const { pages: tools } = getIntlayer("tools");
    const { articles } = getIntlayer("help");
    const rivals = Object.keys(compare).map((slug): [string, Date] => [`/compare/${slug}`, compareUpdated(slug)]);
    const answers = Object.keys(guides).map((slug): [string, Date] => [`/guides/${slug}`, guideUpdated(slug)]);
    const posts = postsIn(defaultLocale).map((post): [string, Date] => [
        `/blog/${post.slug}`,
        postDay(post.published ?? post.date),
    ]);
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
        ...Object.keys(tools).map((slug): [string, null] => [`/tools/${slug}`, null]),
        ...rivals,
    ];
}
