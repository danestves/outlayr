import { pageUrl } from "@outlayr/shared/i18n";
import { SITE_URL } from "@outlayr/shared/urls";
import { createFileRoute } from "@tanstack/react-router";
import type { Post } from "content-collections";
import { getIntlayer } from "intlayer";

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

type Answers = ReturnType<typeof getIntlayer<"answers">>;

const FRONTMATTER = /^---\n[\s\S]*?\n---\n/u;
const SITE_LINK = /\]\(\//gu;

function questions(faq: readonly { answer: string; question: string }[]): string[] {
    return faq.length === 0 ? [] : ["### Questions", ...faq.map((item) => `**${item.question}**\n\n${item.answer}`)];
}

function list(items: readonly string[]): string {
    return items.map((item) => `- ${item}`).join("\n");
}

function row(cells: readonly string[]): string {
    return `| ${cells.join(" | ")} |`;
}

function guideText(slug: string, guide: Answers["guides"][keyof Answers["guides"]]): string {
    const lines = [`## ${guide.title}`, pageUrl(`/guides/${slug}`, "en"), guide.lead];
    if ("takeaways" in guide) {
        lines.push(list(guide.takeaways));
    }
    if ("facts" in guide) {
        lines.push(list(guide.facts.map((fact) => `${fact.label}: ${fact.text}`)));
    }
    if ("picked" in guide) {
        lines.push(...guide.picked);
    }
    if ("table" in guide) {
        const { caption, columns, corner, rows } = guide.table;
        lines.push(
            [
                row([corner, ...columns]),
                row([corner, ...columns].map(() => "---")),
                ...rows.map((item) => row([item.label, ...item.cells])),
            ].join("\n"),
            caption
        );
    }
    if ("downloads" in guide) {
        lines.push(list(guide.downloads.map((file) => `${file.label}: ${SITE_URL}${file.href}`)));
    }
    for (const app of "apps" in guide ? guide.apps : []) {
        lines.push(`### ${app.name}`, app.summary, list(app.facts.map((fact) => `${fact.label}: ${fact.text}`)));
    }
    if ("steps" in guide) {
        lines.push(guide.steps.map((step, index) => `${index + 1}. ${step.title}: ${step.text}`).join("\n"));
    }
    for (const section of "more" in guide ? guide.more : []) {
        lines.push(`### ${section.title}`, ...section.body);
    }
    return [...lines, ...questions(guide.faq)].join("\n\n");
}

function compareText(slug: string, page: Answers["compare"][keyof Answers["compare"]]): string {
    return [
        `## ${page.title}`,
        pageUrl(`/compare/${slug}`, "en"),
        page.lead,
        page.verdict,
        list(page.rows.map((item) => `${item.label}: Outlayr, ${item.outlayr}; ${page.rival}, ${item.rival}`)),
        ...("moving" in page
            ? [`### Moving from ${page.rival}`, list(page.moving.map((step) => `${step.label}: ${step.text}`))]
            : []),
        ...questions(page.faq),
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
    const { citable } = getIntlayer("site", "en");
    return [
        llms.trim(),
        "# Full text",
        citable(usPrices("en")),
        "# Guides",
        ...Object.entries(guides).map(([slug, guide]) => guideText(slug, guide)),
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
