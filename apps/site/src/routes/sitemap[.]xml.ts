import { LANGUAGES, fallbackLocale, pageUrl, publishedLocales } from "@outlayr/shared/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { sitePages } from "@/lib/site-pages";

function sitemap(): string {
    const list = sitePages();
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
            GET: () =>
                new Response(sitemap(), {
                    headers: {
                        "cache-control": "public, max-age=3600",
                        "content-type": "application/xml; charset=utf-8",
                    },
                }),
        },
    },
});
