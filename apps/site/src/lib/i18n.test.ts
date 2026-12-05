import { readdirSync } from "node:fs";
import { join } from "node:path";

import { LOCAL_GUIDES, TRANSLATED, isPublished, servedPath } from "@outlayr/shared/i18n";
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

const MDX = /\.mdx$/u;
const SHELL = [site.content];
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
    ...Object.fromEntries(
        Object.values(TRANSLATED)
            .flatMap((paths) => [...paths].filter((path) => path.startsWith("/blog/")))
            .map((path) => [path, [...SHELL, blog.content.minutes, blog.content.next, blog.content.questions]])
    ),
    "/brand": [...SHELL, brand.content],
    "/guides": [...SHELL, answers.content.hubs.guides],
    // Guide documents render their own text; the page around them is the shared labels.
    "/guides/50-30-20-rule": [...SHELL, answers.content.labels],
    "/guides/split-expenses": [...SHELL, answers.content.labels],
    "/guides/best-budget-apps-canada": [
        ...SHELL,
        answers.content.labels,
        answers.content.guides["best-budget-apps-canada"],
    ],
    "/guides/best-budget-apps-france": [
        ...SHELL,
        answers.content.labels,
        answers.content.guides["best-budget-apps-france"],
    ],
    "/guides/best-expense-tracker-apps-brazil": [
        ...SHELL,
        answers.content.labels,
        answers.content.guides["best-expense-tracker-apps-brazil"],
    ],
    "/guides/expense-tracker-template": [
        ...SHELL,
        answers.content.labels,
        answers.content.guides["expense-tracker-template"],
    ],
    "/compare": [
        ...SHELL,
        answers.content.hubs.compare,
        ...Object.values(answers.content.compare).map((page) => [page.rival, page.site, page.summary]),
    ],
    ...Object.fromEntries(
        Object.entries(answers.content.compare).map(([slug, page]) => [
            `/compare/${slug}`,
            [...SHELL, answers.content.labels, page],
        ])
    ),
    "/delete-account": SHELL,
    "/faq": [
        ...SHELL,
        faq.content,
        home.content.faq,
        help.content.articles,
        help.content.hub,
        answers.content.labels,
        story.content,
    ],
    "/help": [...SHELL, help.content.hub],
    ...Object.fromEntries(
        Object.entries(help.content.articles).map(([slug, page]) => [
            `/help/${slug}`,
            [...SHELL, answers.content.labels, page],
        ])
    ),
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
            const content = PAGE_CONTENT[path];
            expect(content, `${path} has no PAGE_CONTENT entry`).toBeDefined();
            expect(content?.flatMap((node) => untranslated(node, locale, path))).toEqual([]);
        }
    }
});

it("publishes a post written for one language in that language only", () => {
    const posts = join(import.meta.dirname, "../../content/posts");
    const slugs = (locale: string) => new Set(readdirSync(join(posts, locale)).map((file) => file.replace(MDX, "")));
    const english = slugs("en");
    for (const locale of ["de", "fr", "pt"] as const) {
        const written = slugs(locale);
        for (const slug of written) {
            const page = `/blog/${slug}`;
            expect(isPublished(page, locale), `${page} is not published in ${locale}`).toBe(true);
            expect(isPublished(page, "en"), `${page} has no English file`).toBe(english.has(slug));
        }
        for (const page of TRANSLATED[locale] ?? []) {
            if (page.startsWith("/blog/")) {
                expect(written.has(page.slice("/blog/".length)), `${page} has no ${locale} file`).toBe(true);
            }
        }
    }
});

it("publishes every guide document in its language, and a market guide nowhere else", () => {
    const guides = join(import.meta.dirname, "../../content/guides");
    const written = readdirSync(guides).flatMap((folder) => {
        const locale = locales.find((candidate) => candidate === folder);
        expect(locale, `content/guides/${folder} is not a locale`).toBeDefined();
        return readdirSync(join(guides, folder)).map((file) => ({ locale, path: `/guides/${file.replace(MDX, "")}` }));
    });
    for (const { locale, path } of written) {
        expect(locale && isPublished(path, locale), `${path} is not published in ${locale}`).toBe(true);
    }
    for (const [owner, paths] of Object.entries(LOCAL_GUIDES)) {
        for (const path of paths) {
            expect(written, `${path} has no ${owner} file`).toContainEqual({ locale: owner, path });
            for (const locale of locales.filter((other) => other !== owner)) {
                expect(isPublished(path, locale), `${path} is published in ${locale}`).toBe(false);
            }
        }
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
] as const)("moves %s asked for in %s to %s", (path, locale, served) => {
    expect(servedPath(path, locale)).toBe(served);
});
