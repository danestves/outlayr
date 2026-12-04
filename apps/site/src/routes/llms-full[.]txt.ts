import { pageUrl } from "@outlayr/shared/i18n";
import { SITE_URL } from "@outlayr/shared/urls";
import { createFileRoute } from "@tanstack/react-router";
import { allGuides } from "content-collections";
import type { Post } from "content-collections";
import { getIntlayer } from "intlayer";

import { docOnlyCards, guideCard } from "@/lib/guide-docs";
import { postsIn } from "@/lib/posts";
import { usPrices } from "@/lib/pro-prices";
import { FOUNDER_NAME } from "@/lib/seo";
import { SOURCE_URL } from "@/lib/site";

import llms from "../../public/llms.txt?raw";

const POST_FILES = import.meta.glob<string>("../../content/posts/en/*.mdx", {
    eager: true,
    import: "default",
    query: "?raw",
});

const GUIDE_FILES = import.meta.glob<string>("../../content/guides/en/*.mdx", {
    eager: true,
    import: "default",
    query: "?raw",
});

type Faq = readonly { answer: string; question: string }[];
interface Fact {
    label: string;
    text: string;
}

// Structural, not the dictionary's union: narrowing 30+ guide types with `in` costs tsc ~450 MB.
interface Guide {
    apps?: readonly { facts: readonly Fact[]; name: string; summary: string }[];
    downloads?: readonly { href: string; label: string }[];
    facts?: readonly Fact[];
    faq: Faq;
    lead: string;
    more?: readonly { body: readonly string[]; title: string }[];
    picked?: readonly string[];
    reading?: {
        after: string;
        before: string;
        href: string;
        label: string;
        link: string;
        title: string;
    };
    steps?: readonly { text: string; title: string }[];
    table?: {
        caption: string;
        columns: readonly string[];
        corner: string;
        rows: readonly { cells: readonly string[]; label: string }[];
    };
    takeaways?: readonly string[];
    title: string;
}

interface Comparison {
    faq: Faq;
    lead: string;
    moving?: readonly Fact[];
    rival: string;
    rows: readonly { label: string; outlayr: string; rival: string }[];
    title: string;
    verdict: string;
}

const FRONTMATTER = /^---\n[\s\S]*?\n---\n/u;
const SITE_LINK = /\]\(\//gu;

function questions(faq: Faq): string[] {
    return faq.length === 0 ? [] : ["### Questions", ...faq.map((item) => `**${item.question}**\n\n${item.answer}`)];
}

function list(items: readonly string[]): string {
    return items.map((item) => `- ${item}`).join("\n");
}

function row(cells: readonly string[]): string {
    return `| ${cells.join(" | ")} |`;
}

function guideText(path: string, guide: Guide): string {
    const lines = [`## ${guide.title}`, pageUrl(path, "en"), guide.lead];
    if (guide.takeaways) {
        lines.push(list(guide.takeaways));
    }
    if (guide.facts) {
        lines.push(list(guide.facts.map((fact) => `${fact.label}: ${fact.text}`)));
    }
    if (guide.table) {
        const { caption, columns, corner, rows } = guide.table;
        const header = [corner, ...columns];
        lines.push(
            [row(header), row(header.map(() => "---")), ...rows.map((item) => row([item.label, ...item.cells]))].join(
                "\n"
            ),
            caption
        );
    }
    if (guide.downloads) {
        lines.push(list(guide.downloads.map((file) => `${file.label}: ${SITE_URL}${file.href}`)));
    }
    lines.push(...(guide.picked ?? []));
    for (const app of guide.apps ?? []) {
        lines.push(`### ${app.name}`, app.summary, list(app.facts.map((fact) => `${fact.label}: ${fact.text}`)));
    }
    if (guide.steps) {
        lines.push(guide.steps.map((step, index) => `${index + 1}. ${step.title}: ${step.text}`).join("\n"));
    }
    for (const section of guide.more ?? []) {
        lines.push(`### ${section.title}`, ...section.body);
    }
    if (guide.reading) {
        const { after, before, href, label, link, title } = guide.reading;
        lines.push(`### ${title}`, `${before}${link} (${label}): ${href}${after}`);
    }
    return [...lines, ...questions(guide.faq)].join("\n\n");
}

function compareText(slug: string, page: Comparison): string {
    return [
        `## ${page.title}`,
        pageUrl(`/compare/${slug}`, "en"),
        page.lead,
        page.verdict,
        list(page.rows.map((item) => `${item.label}: Outlayr, ${item.outlayr}; ${page.rival}, ${item.rival}`)),
        ...(page.moving
            ? [`### Moving from ${page.rival}`, list(page.moving.map((step) => `${step.label}: ${step.text}`))]
            : []),
        ...questions(page.faq),
    ].join("\n\n");
}

function guideDocText(slug: string): string {
    const doc = allGuides.find((guide) => guide.slug === slug && guide.locale === "en");
    const body = (GUIDE_FILES[`../../content/guides/en/${slug}.mdx`] ?? "").replace(FRONTMATTER, "").trim();
    return [
        `## ${doc?.title ?? slug}`,
        pageUrl(`/guides/${slug}`, "en"),
        doc?.lead ?? "",
        body.replaceAll(SITE_LINK, `](${SITE_URL}/`),
        ...questions(doc?.faq ?? []),
    ].join("\n\n");
}

function postText(post: Post): string {
    const body = (POST_FILES[`../../content/posts/en/${post.slug}.mdx`] ?? "").replace(FRONTMATTER, "").trim();
    return [
        `## ${post.title}`,
        pageUrl(`/blog/${post.slug}`, "en"),
        `By ${FOUNDER_NAME}, ${post.date}`,
        ...(post.figure
            ? [
                  `${post.figure.from.label}: ${post.figure.from.value}. ${post.figure.to.label}: ${post.figure.to.value}.`,
              ]
            : []),
        body.replaceAll(SITE_LINK, `](${SITE_URL}/`),
        ...(post.shipped.length > 0
            ? [
                  "### Shipped",
                  list(
                      post.shipped.map((change) => `${change.date}: ${change.title} (${SOURCE_URL}/pull/${change.pr})`)
                  ),
              ]
            : []),
        ...questions(post.faq),
    ].join("\n\n");
}

function llmsFull(): string {
    const { compare, guides } = getIntlayer("answers", "en");
    const { pages: countries } = getIntlayer("countries", "en");
    const { citable } = getIntlayer("site", "en");
    return [
        llms.trim(),
        "# Full text",
        citable(usPrices("en")),
        "# Guides",
        ...Object.entries(guides).map(([slug, guide]) =>
            guideCard(slug, "en") ? guideDocText(slug) : guideText(`/guides/${slug}`, guide)
        ),
        ...docOnlyCards("en", Object.keys(guides)).map((card) => guideDocText(card.slug)),
        "# Countries",
        ...Object.entries(countries).map(([slug, page]) =>
            guideText(`/countries/${slug}`, { ...page, more: page.sections })
        ),
        "# Comparisons",
        ...Object.entries(compare).map(([slug, page]) => compareText(slug, page)),
        "# Build log",
        ...postsIn("en").map(postText),
    ].join("\n\n");
}

export const Route = createFileRoute("/llms-full.txt")({
    server: {
        handlers: {
            GET: () =>
                new Response(llmsFull(), {
                    headers: {
                        "cache-control": "public, max-age=3600",
                        "content-type": "text/plain; charset=utf-8",
                    },
                }),
        },
    },
});
