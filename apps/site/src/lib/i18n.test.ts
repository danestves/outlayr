import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { TRANSLATED, publishedLocales, servedPath } from "@outlayr/shared/i18n";
import { locales } from "intlayer";
import { expect, it } from "vite-plus/test";

import about from "../content/about.content";
import answers from "../content/answers.content";
import appUi from "../content/app-ui.content";
import blog from "../content/blog.content";
import brand from "../content/brand.content";
import demo from "../content/demo.content";
import faq from "../content/faq.content";
import help from "../content/help.content";
import home from "../content/home.content";
import horizon from "../content/horizon.content";
import open from "../content/open.content";
import pricing from "../content/pricing.content";
import site from "../content/site.content";
import story from "../content/story.content";
import support from "../content/support.content";
import tools from "../content/tools.content";

const CONTENT = join(import.meta.dirname, "../../content");
const EXTENSION = /\.(?:mdx|yaml)$/u;
const SHELL = [site.content];
const ANSWER = [...SHELL, answers.content.labels];
// Folders under content/ with a file per page and language, and what the page around that file renders.
const COLLECTIONS = [
    { around: [...SHELL, blog.content.minutes, blog.content.next, blog.content.questions], hub: "/blog/", in: "posts" },
    { around: ANSWER, hub: "/compare/", in: "compare" },
    { around: ANSWER, hub: "/countries/", in: "countries" },
    { around: ANSWER, hub: "/guides/", in: "guides" },
    { around: ANSWER, hub: "/help/", in: "help" },
] as const;
const TOOL = [...SHELL, tools.content.labels, answers.content.labels];

// What each gated page renders, so a string missing its locale cannot fall back to English there.
const PAGE_CONTENT: Record<string, readonly unknown[]> = {
    "/": [...SHELL, home.content, horizon.content, story.content, demo.content, appUi.content, pricing.content.more],
    "/pricing": [
        ...SHELL,
        pricing.content,
        home.content.limits,
        home.content.plansCopy,
        home.content.proOnly,
        story.content.pricing,
    ],
    "/about": [...SHELL, about.content],
    "/blog": [...SHELL, blog.content.lead, blog.content.meta, blog.content.minutes, blog.content.title],
    "/brand": [...SHELL, brand.content],
    "/guides": [...SHELL, answers.content.hubs.guides],
    "/compare": [...SHELL, answers.content.hubs.compare],
    "/delete-account": SHELL,
    "/faq": [...SHELL, faq.content, home.content.faq, help.content.hub, answers.content.labels, story.content],
    "/help": [...SHELL, help.content.hub],
    "/open": [...SHELL, open.content],
    "/privacy": SHELL,
    "/support": [...SHELL, support.content],
    "/terms": SHELL,
    "/tools": [...TOOL, tools.content.hub],
    "/tools/50-30-20-budget-calculator": [...TOOL, tools.content.pages["50-30-20-budget-calculator"]],
    "/tools/installment-calculator": [...TOOL, tools.content.pages["installment-calculator"]],
    "/tools/split-expenses-calculator": [...TOOL, tools.content.pages["split-expenses-calculator"]],
    "/tools/subscription-cost-calculator": [...TOOL, tools.content.pages["subscription-cost-calculator"]],
};

function untranslated(node: unknown, locale: string, path: string): string[] {
    if (typeof node !== "object" || node === null) {
        return [];
    }
    if ("nodeType" in node && node.nodeType === "translation" && "translation" in node) {
        const translations = node.translation as Record<string, unknown>;
        return locale in translations ? untranslated(translations[locale], locale, path) : [path];
    }
    return Object.entries(node).flatMap(([key, child]) => untranslated(child, locale, `${path}.${key}`));
}

it("translates every string a gated page renders", () => {
    for (const [locale, paths] of Object.entries(TRANSLATED)) {
        for (const path of paths) {
            const content = PAGE_CONTENT[path] ?? COLLECTIONS.find(({ hub }) => path.startsWith(hub))?.around;
            expect(content, `${path} has no PAGE_CONTENT entry`).toBeDefined();
            expect(content?.flatMap((node) => untranslated(node, locale, path))).toEqual([]);
        }
    }
});

it.each(COLLECTIONS)("publishes a page of $in in exactly the languages it is written in", ({ hub, in: folder }) => {
    const written = new Map(
        locales.map((locale) => {
            const directory = join(CONTENT, folder, locale);
            const files = existsSync(directory) ? readdirSync(directory) : [];
            return [locale, new Set(files.map((file) => `${hub}${file.replace(EXTENSION, "")}`))] as const;
        })
    );
    const listed = Object.values(TRANSLATED).flatMap((paths) => [...paths].filter((path) => path.startsWith(hub)));
    for (const page of new Set([...listed, ...[...written.values()].flatMap((pages) => [...pages])])) {
        const inFiles = locales.filter((locale) => written.get(locale)?.has(page));
        expect(publishedLocales(page), page).toEqual(inFiles);
    }
});

it.each([
    ["/help", "en", "/help"],
    ["/help", "de", "/de/help"],
    ["/help/how-does-apple-pay-logging-work", "pt", "/pt/help/how-does-apple-pay-logging-work"],
    ["/pricing", "fr", "/fr/pricing"],
    ["/guides/budget-planner", "de", "/guides/budget-planner"],
    ["/tools/dolar-hoy-bolivia", "de", "/es/tools/dolar-hoy-bolivia"],
    ["/blog/haushaltsbuch-app", "en", "/de/blog/haushaltsbuch-app"],
    ["/blog/aguinaldo", "pt", "/es/blog/aguinaldo"],
    ["/blog/52-week-savings-challenge", "es", "/es/blog/52-week-savings-challenge"],
    ["/blog/52-week-savings-challenge", "de", "/blog/52-week-savings-challenge"],
    ["/guides/free-open-source-ynab-alternatives", "es", "/guides/free-open-source-ynab-alternatives"],
] as const)("moves %s asked for in %s to %s", (path, locale, served) => {
    expect(servedPath(path, locale)).toBe(served);
});
