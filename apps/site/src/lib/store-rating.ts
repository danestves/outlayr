import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";

const LOOKUP_URL = "https://itunes.apple.com/lookup?id=6801652978&country=us";

const TIMEOUT_MS = 1500;

const HIT_TTL_MS = 6 * 60 * 60 * 1000;

const MISS_TTL_MS = 10 * 60 * 1000;

const Lookup = Schema.Struct({
    results: Schema.Array(
        Schema.Struct({
            averageUserRating: Schema.Number,
            userRatingCount: Schema.Number,
        })
    ),
});

const decodeLookup = Schema.decodeUnknownSync(Lookup);

export interface StoreRating {
    readonly rating: number;
}

let cached: { expires: number; value: StoreRating | null } | null = null;

export const getStoreRating = createServerFn({ method: "GET" }).handler(async () => {
    const now = Date.now();
    if (cached && cached.expires > now) {
        return cached.value;
    }
    try {
        const response = await fetch(LOOKUP_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) {
            throw new Error(`App Store lookup failed with ${response.status}`);
        }
        const { results } = decodeLookup(await response.json());
        const [first] = results;
        const value = first && first.userRatingCount >= 1 ? { rating: first.averageUserRating } : null;
        cached = { expires: now + (value ? HIT_TTL_MS : MISS_TTL_MS), value };
        return value;
    } catch {
        cached = { expires: now + MISS_TTL_MS, value: null };
        return null;
    }
});
