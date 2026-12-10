import mdxRenderer from "@astrojs/mdx/server.js";
import { LANGUAGES, localeFromParam, pageUrl } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";
import type { APIRoute, GetStaticPaths } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { render } from "astro:content";

import FeedLink from "@/components/blog/feed-link.astro";
import { copyFor } from "@/lib/copy";
import { postDay, postsIn } from "@/lib/posts";
import { localeParams } from "@/lib/static-paths";

const XML_SPECIAL = /[&<>"]/gu;
const XML_ENTITIES = new Map([
    ['"', "&quot;"],
    ["&", "&amp;"],
    ["<", "&lt;"],
    [">", "&gt;"],
]);

function escapeXml(text: string): string {
    return text.replaceAll(XML_SPECIAL, (char) => XML_ENTITIES.get(char) ?? char);
}

function cdata(html: string): string {
    return `<![CDATA[${html.replaceAll("]]>", "]]]]><![CDATA[>")}]]>`;
}

const container = AstroContainer.create().then((created) => {
    created.addServerRenderer({ name: "astro:jsx", renderer: mdxRenderer });
    return created;
});

async function postHtml(entry: Awaited<ReturnType<typeof postsIn>>[number]["entry"]): Promise<string> {
    const { Content } = await render(entry);
    const renderer = await container;
    return renderer.renderToString(Content, { props: { components: { a: FeedLink } } });
}

async function feed(locale: SiteLocale): Promise<string> {
    const blog = copyFor("blog", locale);
    const self = pageUrl("/blog/rss.xml", locale);
    const posts = await postsIn(locale);
    const items = await Promise.all(
        posts.map(async (post) => {
            const url = pageUrl(`/blog/${post.slug}`, locale);
            return [
                "<item>",
                `<title>${escapeXml(post.title)}</title>`,
                `<link>${url}</link>`,
                `<guid isPermaLink="true">${url}</guid>`,
                `<pubDate>${postDay(post.published ?? post.date).toUTCString()}</pubDate>`,
                `<description>${escapeXml(post.lead)}</description>`,
                `<content:encoded>${cdata(await postHtml(post.entry))}</content:encoded>`,
                "</item>",
            ].join("");
        })
    );
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
        "<channel>",
        `<title>${escapeXml(blog.title)} · Outlayr</title>`,
        `<link>${pageUrl("/blog", locale)}</link>`,
        `<description>${escapeXml(blog.lead)}</description>`,
        `<language>${LANGUAGES[locale].lang}</language>`,
        `<atom:link href="${self}" rel="self" type="application/rss+xml"/>`,
        ...items,
        "</channel>",
        "</rss>",
    ].join("\n");
}

export const getStaticPaths = (() => localeParams("/blog").map((params) => ({ params }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => new Response(await feed(localeFromParam(params.locale)));
