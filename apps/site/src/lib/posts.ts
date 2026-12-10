import type { SiteLocale } from "@outlayr/shared/i18n";
import { getCollection } from "astro:content";

const WHITESPACE = /\s+/u;
const WORDS_PER_MINUTE = 220;

export type Post = Awaited<ReturnType<typeof postsIn>>[number];

/** The posts written in a language, newest first. */
export async function postsIn(locale: SiteLocale) {
    const entries = await getCollection("posts", ({ id }) => id.startsWith(`${locale}/`));
    return entries
        .map((entry) => ({
            ...entry.data,
            body: entry.body,
            entry,
            minutes: Math.max(1, Math.round((entry.body ?? "").split(WHITESPACE).length / WORDS_PER_MINUTE)),
            slug: entry.id.slice(entry.id.indexOf("/") + 1),
        }))
        .toSorted((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export function postDay(date: string): Date {
    return new Date(`${date}T00:00:00Z`);
}
