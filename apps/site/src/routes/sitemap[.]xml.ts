import { LANGUAGES, fallbackLocale, pageUrl, publishedLocales } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { loadRates } from "@/lib/get-rates";
import { hasKey } from "@/lib/has-key";
import { RATE_MARKETS } from "@/lib/rates";
import type { RateSlug } from "@/lib/rates";
import { sitePages } from "@/lib/site-pages";

async function rateDays(): Promise<ReadonlyMap<RateSlug, Date | null>> {
    const now = Date.now();
    const slugs = Object.keys(RATE_MARKETS).filter((slug) => hasKey(RATE_MARKETS, slug));
    const loaded = await Promise.all(
        slugs.map(async (slug): Promise<[RateSlug, Date | null]> => {
            const rates = await loadRates(slug);
            if (!rates) {
                return [slug, null];
            }
            const newest = Math.max(...rates.map((rate) => Date.parse(rate.updatedAt)));
            // BCV dates its rate for the next business day, so the feed can sit past now.
            return [slug, Number.isNaN(newest) ? null : new Date(Math.min(newest, now))];
        })
    );
    return new Map(loaded);
}

function sitemap(list: ReturnType<typeof sitePages>): string {
    const urls = list.flatMap(([path, updated]) => {
        const published = publishedLocales(path);
        return published.map((locale) => {
            const alternates = [
                ...published.map((alternate) => [LANGUAGES[alternate].hreflang, pageUrl(path, alternate)]),
                ["x-default", pageUrl(path, fallbackLocale(path))],
            ].map(([hreflang, href]) => `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}"/>`);
            return [
                "<url>",
                `<loc>${pageUrl(path, locale)}</loc>`,
                updated === null ? "" : `<lastmod>${updated.toISOString().slice(0, 10)}</lastmod>`,
                ...alternates,
                "</url>",
            ].join("");
        });
    });
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        ...urls,
        "</urlset>",
    ].join("\n");
}

export const Route = createFileRoute("/sitemap.xml")({
    server: {
        handlers: {
            GET: async () => {
                const body = sitemap(sitePages(await rateDays()));
                return new Response(body, {
                    headers: {
                        "cache-control": "public, max-age=3600",
                        "content-type": "application/xml; charset=utf-8",
                    },
                });
            },
        },
    },
});
