import { isPublished, localeFromParam, localePrefix } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";
import { getCollection, getEntry } from "astro:content";
import type { CollectionEntry } from "astro:content";

import type { AnswerItem } from "@/components/answer-hub";

import { copyFor } from "./copy";
import { hasKey } from "./has-key";
import type { PageRef } from "./site";
import { SITE_PATHS } from "./site-paths";

type Kind = "compare" | "countries" | "guides" | "help";
export type AnswerPage<K extends Kind> = CollectionEntry<K>["data"] & { slug: string };

const SNIPPET = /\{\{([\w.-]+)\}\}/gu;
const HELP_ORDER = [
    "how-does-apple-pay-logging-work",
    "can-i-track-expenses-in-several-currencies",
    "does-outlayr-link-my-bank",
    "how-do-i-add-an-expense-by-voice",
    "how-do-i-scan-a-receipt",
    "how-do-subscription-reminders-work",
    "how-do-i-track-an-installment-purchase",
];
const ORDER: readonly string[] = [...SITE_PATHS, ...HELP_ORDER.map((slug) => `/help/${slug}`)];

function rank(path: string): number {
    const index = ORDER.indexOf(path);
    return index === -1 ? ORDER.length : index;
}

function inOrder<T extends { slug: string }>(hub: Kind, pages: readonly T[]): T[] {
    return pages.toSorted((a, b) => rank(`/${hub}/${a.slug}`) - rank(`/${hub}/${b.slug}`));
}

function slugOf(id: string): string {
    return id.slice(id.indexOf("/") + 1);
}

function fillSnippets<T>(data: T, snippets: Readonly<Record<string, string>>): T {
    const filled = JSON.stringify(data).replaceAll(SNIPPET, (_, name: string) => {
        if (!hasKey(snippets, name)) {
            throw new Error(`content/snippets has no ${name}`);
        }
        return JSON.stringify(snippets[name]).slice(1, -1);
    });
    return JSON.parse(filled);
}

/** The pages of one kind written in a language, in the order the hubs list them. */
export async function answerPages<K extends Kind>(kind: K, locale: SiteLocale): Promise<AnswerPage<K>[]> {
    const snippets = await getEntry("snippets", locale);
    const entries = await getCollection(kind, ({ id }) => id.startsWith(`${locale}/`));
    return inOrder(
        kind,
        entries.map(({ data, id }) => ({ ...fillSnippets(data, snippets?.data ?? {}), slug: slugOf(id) }))
    );
}

export async function answerPage<K extends Kind>(kind: K, slug: string, locale: SiteLocale): Promise<AnswerPage<K>> {
    const pages = await answerPages(kind, locale);
    const page = pages.find((item) => item.slug === slug);
    if (!page) {
        throw new Error(`content/${kind} has no ${locale}/${slug}`);
    }
    return page;
}

/** Guides written as one document: market guides, and languages whose refresh outgrew the YAML fields. */
export async function guideDocs(locale?: SiteLocale) {
    const entries = await getCollection("guideDocs", ({ id }) => locale === undefined || id.startsWith(`${locale}/`));
    return entries.map((entry) => ({ entry, slug: slugOf(entry.id), updated: entry.data.updated ?? entry.data.date }));
}

export async function guideCards(locale: SiteLocale) {
    const [pages, docs] = await Promise.all([answerPages("guides", locale), guideDocs(locale)]);
    return inOrder("guides", [
        ...pages.map(({ lead, meta, slug, title }) => ({ lead, metaTitle: meta.title, slug, title })),
        ...docs.map(({ entry: { data }, slug }) => ({
            lead: data.lead,
            metaTitle: data.title,
            slug,
            title: data.title,
        })),
    ]);
}

/** Every slug of one kind, in any language. */
export async function answerSlugs(kind: Kind): Promise<string[]> {
    const entries = await getCollection(kind);
    const docs = kind === "guides" ? await getCollection("guideDocs") : [];
    const slugs = new Set([...entries, ...docs].map(({ id }) => slugOf(id)));
    return inOrder(
        kind,
        [...slugs].map((slug) => ({ slug }))
    ).map(({ slug }) => slug);
}

/** The cards for a page's related links, without the ones this language doesn't have. */
export async function pageLinks(refs: readonly PageRef[], locale: SiteLocale): Promise<AnswerItem[]> {
    const { footer } = copyFor("site", locale);
    const { pages: tools } = copyFor("tools", locale);
    const [compare, countries, guides] = await Promise.all([
        answerPages("compare", locale),
        answerPages("countries", locale),
        guideCards(locale),
    ]);
    const cards = new Map<string, AnswerItem>();
    for (const { lead, slug, title } of countries) {
        cards.set(`/countries/${slug}`, { name: title, path: `/countries/${slug}`, text: lead });
    }
    for (const { lead, slug, title } of guides) {
        cards.set(`/guides/${slug}`, { kicker: footer.guides, name: title, path: `/guides/${slug}`, text: lead });
    }
    for (const { slug, summary, title } of compare) {
        cards.set(`/compare/${slug}`, { kicker: footer.compare, name: title, path: `/compare/${slug}`, text: summary });
    }
    for (const [slug, { lead, title }] of Object.entries(tools)) {
        cards.set(`/tools/${slug}`, { kicker: footer.tools, name: title, path: `/tools/${slug}`, text: lead });
    }
    return refs
        .filter((ref) => isPublished(ref, locale))
        .map((ref) => {
            const card = cards.get(ref);
            if (!card) {
                throw new Error(`No ${locale} page for related link ${ref}`);
            }
            return card;
        });
}

/** getStaticPaths for `[...locale]/<kind>/[slug]`, one path per file. */
export async function answerParams(kind: Kind) {
    const entries = await getCollection(kind);
    const docs = kind === "guides" ? await getCollection("guideDocs") : [];
    return [...entries, ...docs].map(({ id }) => {
        const locale = localeFromParam(id.slice(0, id.indexOf("/")));
        return { params: { locale: localePrefix(locale) || undefined, slug: slugOf(id) } };
    });
}
