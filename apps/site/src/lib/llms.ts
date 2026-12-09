import { pageUrl } from "@outlayr/shared/i18n";
import { SITE_URL } from "@outlayr/shared/urls";
import { getIntlayer } from "intlayer";

import { answerPages, guideCards, guideDocs } from "./answers";
import type { AnswerPage } from "./answers";
import { llmsTxt } from "./llms-txt";
import { postsIn } from "./posts";
import type { Post } from "./posts";
import { usPrices } from "./pro-prices";
import { FOUNDER_NAME } from "./seo";
import { SOURCE_URL } from "./site";

type Faq = readonly { answer: string; question: string }[];
type Guide = Pick<AnswerPage<"guides">, "faq" | "lead" | "title"> & Partial<AnswerPage<"guides">>;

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
    if (guide.facts?.length) {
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
        lines.push(`### ${title}`, `${before}${link} (${label}): <${href}>${after}`);
    }
    return [...lines, ...questions(guide.faq)].join("\n\n");
}

function compareText(page: AnswerPage<"compare">): string {
    return [
        `## ${page.title}`,
        pageUrl(`/compare/${page.slug}`, "en"),
        page.lead,
        page.verdict,
        list(page.rows.map((item) => `${item.label}: Outlayr, ${item.outlayr}; ${page.rival}, ${item.rival}`)),
        `### Moving from ${page.rival}`,
        list(page.moving.map((step) => `${step.label}: ${step.text}`)),
        ...questions(page.faq),
    ].join("\n\n");
}

function guideDocText({ entry: { body = "", data }, slug }: Awaited<ReturnType<typeof guideDocs>>[number]): string {
    return [
        `## ${data.title}`,
        pageUrl(`/guides/${slug}`, "en"),
        data.lead,
        body.trim().replaceAll(SITE_LINK, `](${SITE_URL}/`),
        ...questions(data.faq),
    ].join("\n\n");
}

function postText({ body = "", ...post }: Post): string {
    return [
        `## ${post.title}`,
        pageUrl(`/blog/${post.slug}`, "en"),
        `By ${FOUNDER_NAME}, ${post.date}`,
        ...(post.figure
            ? [
                  `${post.figure.from.label}: ${post.figure.from.value}. ${post.figure.to.label}: ${post.figure.to.value}.`,
              ]
            : []),
        body.trim().replaceAll(SITE_LINK, `](${SITE_URL}/`),
        ...(post.shipped.length > 0
            ? [
                  "### Shipped",
                  list(
                      post.shipped.map(
                          (change) => `${change.date}: ${change.title} (<${SOURCE_URL}/pull/${change.pr}>)`
                      )
                  ),
              ]
            : []),
        ...questions(post.faq),
    ].join("\n\n");
}

export async function llmsFull(): Promise<string> {
    const { citable } = getIntlayer("site", "en");
    const [cards, guides, docs, countries, compare, posts] = await Promise.all([
        guideCards("en"),
        answerPages("guides", "en"),
        guideDocs("en"),
        answerPages("countries", "en"),
        answerPages("compare", "en"),
        postsIn("en"),
    ]);
    const guideTexts = new Map([
        ...guides.map((guide) => [guide.slug, guideText(`/guides/${guide.slug}`, guide)] as const),
        ...docs.map((doc) => [doc.slug, guideDocText(doc)] as const),
    ]);
    return [
        llmsTxt.trim(),
        "# Full text",
        citable(usPrices("en")),
        "# Guides",
        ...cards.map(({ slug }) => guideTexts.get(slug)),
        "# Countries",
        ...countries.map((page) => guideText(`/countries/${page.slug}`, { ...page, more: page.sections })),
        "# Comparisons",
        ...compare.map(compareText),
        "# Build log",
        ...posts.map(postText),
    ].join("\n\n");
}
