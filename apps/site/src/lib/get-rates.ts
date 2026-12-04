import { createServerFn } from "@tanstack/react-start";

import { hasKey } from "./has-key";
import { RATE_MARKETS, decodeQuotes, parseRates } from "./rates";
import type { Rate, RateSlug } from "./rates";

const FRESH_FOR_MS = 3 * 60 * 60 * 1000;
const RETRY_AFTER_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

const cache = new Map<RateSlug, { expires: number; rates: Promise<Rate[] | null> }>();

async function fetchQuotes(url: string): Promise<unknown[] | null> {
    try {
        const response = await fetch(url, {
            headers: { accept: "application/json" },
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!response.ok) {
            return null;
        }
        const body: unknown = await response.json();
        // An empty list from one feed means its rows are missing, so it counts as a failed fetch.
        return Array.isArray(body) && body.length > 0 ? body : null;
    } catch {
        return null;
    }
}

async function fetchRates(slug: RateSlug): Promise<{ complete: boolean; rates: Rate[] | null }> {
    const quotes = await Promise.all(RATE_MARKETS[slug].urls.map(fetchQuotes));
    const rates = parseRates(slug, decodeQuotes(quotes.flatMap((list) => list ?? [])), Date.now());
    return { complete: !quotes.includes(null), rates: rates.length > 0 ? rates : null };
}

function loadRates(slug: RateSlug): Promise<Rate[] | null> {
    const hit = cache.get(slug);
    if (hit && hit.expires > Date.now()) {
        return hit.rates;
    }
    const fetched = fetchRates(slug);
    const entry = { expires: Date.now() + FRESH_FOR_MS, rates: fetched.then(({ rates }) => rates) };
    cache.set(slug, entry);
    // A market with several feeds serves what loaded, but retries soon so a missing row comes back.
    void fetched.then(({ complete, rates }) => {
        if (!complete || rates === null) {
            entry.expires = Date.now() + RETRY_AFTER_MS;
        }
    });
    return entry.rates;
}

export const getRates = createServerFn({ method: "GET" })
    .validator((slug: string) => {
        if (!hasKey(RATE_MARKETS, slug)) {
            throw new Error("Unknown rate market");
        }
        return slug;
    })
    .handler(({ data }) => loadRates(data));
