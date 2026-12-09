import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection } from "astro:content";

const day = z.iso.date();
const faq = z.array(z.object({ answer: z.string(), question: z.string() }));
const figure = z.object({ label: z.string(), value: z.string() });
const meta = z.strictObject({ description: z.string(), title: z.string() });
const paths = z.array(z.templateLiteral(["/", z.string()]));
const prose = z.array(z.string());
const fact = z.strictObject({ label: z.string(), source: z.url().optional(), text: z.string() });
const section = z.strictObject({
    body: prose,
    id: z.string(),
    sources: z.array(z.url()).optional(),
    title: z.string(),
});
const downloads = z.array(z.strictObject({ href: z.string(), label: z.string() }));

// YAML reads an unquoted 2026-12-08 as a Date.
const isoDay = z.preprocess((value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value), day);

// One file per page and language: content/<collection>/<locale>/<slug>. `{{name}}` in YAML text is a snippet.
export const collections = {
    compare: defineCollection({
        loader: glob({ base: "./content/compare", pattern: "**/*.yaml" }),
        schema: z.strictObject({
            bestFor: z.strictObject({ outlayr: z.string(), rival: z.string() }),
            faq,
            fit: z.strictObject({ outlayr: prose, rival: prose }),
            lead: z.string(),
            meta,
            moving: z.array(fact),
            related: paths,
            rival: z.string(),
            rows: z.array(z.strictObject({ label: z.string(), outlayr: z.string(), rival: z.string() })),
            site: z.string(),
            source: z.url(),
            summary: z.string(),
            title: z.string(),
            verdict: z.string(),
        }),
    }),
    countries: defineCollection({
        loader: glob({ base: "./content/countries", pattern: "**/*.yaml" }),
        schema: z.strictObject({
            country: z.string(),
            facts: z.array(fact),
            faq,
            lead: z.string(),
            links: paths,
            meta,
            sections: z.array(section),
            summary: z.strictObject({ currencies: z.string(), installments: z.string(), rates: z.string() }),
            title: z.string(),
        }),
    }),
    guideDocs: defineCollection({
        loader: glob({ base: "./content/guides", pattern: "**/*.mdx" }),
        schema: z.strictObject({
            date: isoDay,
            description: z.string(),
            downloads: downloads.optional(),
            faq,
            lead: z.string(),
            metaTitle: z.string().optional(),
            related: paths.default([]),
            title: z.string(),
            updated: isoDay.optional(),
        }),
    }),
    guides: defineCollection({
        loader: glob({ base: "./content/guides", pattern: "**/*.yaml" }),
        schema: z.strictObject({
            apps: z
                .array(
                    z.strictObject({
                        facts: z.array(fact.extend({ short: z.string().optional() })),
                        name: z.string(),
                        slug: z.string(),
                        summary: z.string(),
                    })
                )
                .optional(),
            columns: prose.optional(),
            downloads: downloads.optional(),
            facts: z.array(fact).default([]),
            faq,
            lead: z.string(),
            meta,
            more: z.array(section).default([]),
            picked: prose.optional(),
            plateAlt: z.string().optional(),
            reading: z
                .strictObject({
                    after: z.string(),
                    before: z.string(),
                    href: z.url(),
                    label: z.string(),
                    link: z.string(),
                    title: z.string(),
                })
                .optional(),
            related: paths,
            sources: z.string().optional(),
            steps: z.array(z.strictObject({ text: z.string(), title: z.string() })).optional(),
            table: z
                .strictObject({
                    caption: z.string(),
                    columns: prose,
                    corner: z.string(),
                    rows: z.array(z.strictObject({ cells: prose, label: z.string() })),
                })
                .optional(),
            takeaways: prose.optional(),
            title: z.string(),
        }),
    }),
    help: defineCollection({
        loader: glob({ base: "./content/help", pattern: "**/*.yaml" }),
        schema: z.strictObject({
            faq: faq.default([]),
            lead: z.string(),
            meta,
            more: z.array(section).default([]),
            related: paths,
            steps: z.array(z.strictObject({ id: z.string(), items: prose, title: z.string() })),
            title: z.string(),
        }),
    }),
    legal: defineCollection({
        loader: glob({ base: "./content/legal", pattern: "**/*.mdx" }),
        schema: z.object({ description: z.string(), intro: z.string(), title: z.string() }),
    }),
    posts: defineCollection({
        loader: glob({ base: "./content/posts", pattern: "**/*.mdx" }),
        schema: z.object({
            date: isoDay,
            description: z.string(),
            faq: faq.default([]),
            figure: z.object({ from: figure, to: figure }).optional(),
            lead: z.string(),
            published: isoDay.optional(),
            shipped: z.array(z.object({ date: isoDay, pr: z.int(), title: z.string() })),
            title: z.string(),
        }),
    }),
    snippets: defineCollection({
        loader: glob({ base: "./content/snippets", pattern: "*.yaml" }),
        schema: z.record(z.string(), z.string()),
    }),
};
