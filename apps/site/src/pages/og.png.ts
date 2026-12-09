import { LANGUAGES, localeFromParam } from "@outlayr/shared/i18n";
import type { APIRoute } from "astro";

import { ogImagePath, ogKicker, ogVersion } from "@/lib/og";
import { renderOgPng } from "@/server/og/card";
import { parseOgSearch } from "@/server/og/params";

export const prerender = false;

// The version in the URL changes with the text and the template, so a URL never changes meaning.
const IMMUTABLE = "public, max-age=31536000, s-maxage=31536000, immutable";
const SHORT = "public, max-age=300, s-maxage=300";
const CACHE_LIMIT = 200;
// A render blocks the event loop for about 150 ms, so new cards past this budget get the static one instead.
const RENDERS_PER_SECOND = 4;
const SECOND_MS = 1000;
let budget = { count: 0, start: 0 };

function spendRender(): boolean {
    const now = Date.now();
    if (now - budget.start >= SECOND_MS) {
        budget = { count: 0, start: now };
    }
    budget.count += 1;
    return budget.count <= RENDERS_PER_SECOND;
}

// Keyed by the whole URL, not the version: a short hash someone collides on purpose must not swap another page's card.
const rendered = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

function remember(key: string, render: () => Promise<Uint8Array<ArrayBuffer>>): Promise<Uint8Array<ArrayBuffer>> {
    const hit = rendered.get(key);
    if (hit) {
        rendered.delete(key);
        rendered.set(key, hit);
        return hit;
    }
    const png = render();
    rendered.set(key, png);
    png.catch(() => rendered.delete(key));
    if (rendered.size > CACHE_LIMIT) {
        const [oldest] = rendered.keys();
        if (oldest !== undefined) {
            rendered.delete(oldest);
        }
    }
    return png;
}

// The server entry answers a redirect to a static /og/*.png with the file itself.
const redirect = (location: string, cacheControl: string) =>
    new Response(null, { headers: { "cache-control": cacheControl, location }, status: 302 });

const ogImage: APIRoute = async ({ request }) => {
    const url = new URL(request.url);
    const card = parseOgSearch(url.searchParams);
    if (!card) {
        return redirect(LANGUAGES[localeFromParam(url.searchParams.get("locale") ?? undefined)].image, SHORT);
    }
    const version = ogVersion(card);
    const canonical = ogImagePath(card);
    // Only the exact canonical query is immutable, so extra or reordered params can't mint more cache entries.
    // A missing or stale version points at whatever template is deployed, so that redirect must not outlive a bump.
    if (url.searchParams.get("v") !== version) {
        return redirect(canonical, SHORT);
    }
    if (`${url.pathname}?${url.searchParams.toString()}` !== canonical) {
        return new Response(null, { headers: { "cache-control": IMMUTABLE, location: canonical }, status: 308 });
    }
    const headers = { "cache-control": IMMUTABLE, "content-type": "image/png", etag: `"og-${version}"` };
    if (request.headers.get("if-none-match") === headers.etag) {
        return new Response(null, { headers, status: 304 });
    }
    if (!rendered.has(canonical) && !spendRender()) {
        return redirect(LANGUAGES[card.locale].image, "no-store");
    }
    try {
        const png = await remember(canonical, () => renderOgPng(card, ogKicker(card)));
        return new Response(request.method === "HEAD" ? null : png, { headers });
    } catch (error) {
        console.error("og.png render failed", error);
        return redirect(LANGUAGES[card.locale].image, SHORT);
    }
};

export const GET = ogImage;

export const HEAD = ogImage;
