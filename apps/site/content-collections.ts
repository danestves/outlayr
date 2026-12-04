import path from "node:path";

import { defineCollection, defineConfig } from "@content-collections/core";
import { compileMDX } from "@content-collections/mdx";
import * as Schema from "effect/Schema";
import GithubSlugger from "github-slugger";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";

const HEADING = /^(#{1,6})\s+(.+)$/;
const WHITESPACE = /\s+/u;

const decodeLocale = Schema.decodeUnknownSync(Schema.Literals(["en", "es", "pt", "fr", "de", "it", "nl", "ja", "ko"]));
const decodeSlug = Schema.decodeUnknownSync(Schema.Literals(["terms", "privacy", "delete-account"]));
const PAIRED = { en: "es", es: "en" } as const;
const IsoDay = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/));
const Figure = Schema.Struct({ label: Schema.String, value: Schema.String });
const Faq = Schema.Array(Schema.Struct({ answer: Schema.String, question: Schema.String }));
const WORDS_PER_MINUTE = 220;

const legal = defineCollection({
    directory: "content/legal",
    include: "**/*.mdx",
    name: "legal",
    schema: Schema.toStandardSchemaV1(
        Schema.Struct({
            content: Schema.String,
            description: Schema.String,
            intro: Schema.String,
            title: Schema.String,
        })
    ),
    transform: async (document, context) => {
        const { _meta, content, ...frontmatter } = document;
        const slugger = new GithubSlugger();
        const toc = content.split("\n").flatMap((line) => {
            const [, level, title] = HEADING.exec(line) ?? [];
            if (!(level && title)) {
                return [];
            }
            const id = slugger.slug(title);
            return level === "##" ? [{ id, title }] : [];
        });
        return {
            ...frontmatter,
            locale: decodeLocale(_meta.directory),
            mdx: await compileMDX(context, document, { rehypePlugins: [rehypeSlug], remarkPlugins: [remarkGfm] }),
            slug: decodeSlug(path.basename(_meta.fileName, ".mdx")),
            toc,
        };
    },
});

const posts = defineCollection({
    directory: "content/posts",
    include: "**/*.mdx",
    name: "posts",
    schema: Schema.toStandardSchemaV1(
        Schema.Struct({
            content: Schema.String,
            date: IsoDay,
            description: Schema.String,
            faq: Schema.optionalKey(Faq),
            figure: Schema.optionalKey(Schema.Struct({ from: Figure, to: Figure })),
            lead: Schema.String,
            published: Schema.optionalKey(IsoDay),
            shipped: Schema.Array(Schema.Struct({ date: IsoDay, pr: Schema.Int, title: Schema.String })),
            title: Schema.String,
        })
    ),
    transform: async (document, context) => {
        const { _meta, content, ...frontmatter } = document;
        const locale = decodeLocale(_meta.directory);
        for (const day of [frontmatter.date, frontmatter.published ?? frontmatter.date]) {
            const parsed = new Date(`${day}T00:00:00Z`);
            if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) {
                throw new Error(`content/posts/${_meta.filePath} has an impossible date, ${day}`);
            }
        }
        // A de, fr or pt post may be written for that language alone; en and es always ship together.
        const pair = locale === "en" || locale === "es" ? PAIRED[locale] : undefined;
        const siblings = await context.collection.documents();
        if (
            pair &&
            !siblings.some((other) => other._meta.fileName === _meta.fileName && other._meta.directory === pair)
        ) {
            throw new Error(`content/posts/${_meta.filePath} has no ${pair} version; write it in both en and es`);
        }
        return {
            ...frontmatter,
            faq: frontmatter.faq ?? [],
            locale,
            mdx: await compileMDX(context, document, { rehypePlugins: [rehypeSlug], remarkPlugins: [remarkGfm] }),
            minutes: Math.max(1, Math.round(content.split(WHITESPACE).length / WORDS_PER_MINUTE)),
            slug: path.basename(_meta.fileName, ".mdx"),
        };
    },
});

const GuideFrontmatter = Schema.Struct({
    date: IsoDay,
    description: Schema.String,
    faq: Faq,
    lead: Schema.String,
    metaTitle: Schema.optionalKey(Schema.String),
    title: Schema.String,
    updated: Schema.optionalKey(IsoDay),
});

const guideMeta = (fileName: string, directory: string) => ({
    locale: decodeLocale(directory),
    slug: path.basename(fileName, ".mdx"),
});

// The route reads full guides on the server; cards stay small enough for the hub and related links to import.
const guideCards = defineCollection({
    directory: "content/guides",
    include: "**/*.mdx",
    name: "guideCards",
    schema: Schema.toStandardSchemaV1(Schema.Struct({ ...GuideFrontmatter.fields, content: Schema.String })),
    transform: ({ _meta, date, lead, title, updated }) => ({
        ...guideMeta(_meta.fileName, _meta.directory),
        date,
        lead,
        title,
        updated: updated ?? date,
    }),
});

const guides = defineCollection({
    directory: "content/guides",
    include: "**/*.mdx",
    name: "guides",
    schema: Schema.toStandardSchemaV1(Schema.Struct({ ...GuideFrontmatter.fields, content: Schema.String })),
    transform: async (document, context) => {
        const { _meta, content, ...frontmatter } = document;
        const slugger = new GithubSlugger();
        const chunks: { lines: string[]; title: string | null }[] = [{ lines: [], title: null }];
        for (const line of content.split("\n")) {
            const [, level, title] = HEADING.exec(line) ?? [];
            if (level === "##" && title) {
                chunks.push({ lines: [], title });
            } else {
                chunks.at(-1)?.lines.push(line);
            }
        }
        const compile = (lines: readonly string[]) =>
            compileMDX(
                context,
                { ...document, content: lines.join("\n") },
                { rehypePlugins: [rehypeSlug], remarkPlugins: [remarkGfm] }
            );
        const [intro, ...rest] = chunks;
        return {
            ...frontmatter,
            ...guideMeta(_meta.fileName, _meta.directory),
            intro: intro && intro.lines.join("").trim() ? await compile(intro.lines) : null,
            sections: await Promise.all(
                rest.map(async ({ lines, title }) => ({
                    id: slugger.slug(title ?? ""),
                    mdx: await compile(lines),
                    title: title ?? "",
                }))
            ),
            updated: frontmatter.updated ?? frontmatter.date,
        };
    },
});

export default defineConfig({ content: [legal, posts, guideCards, guides] });
