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

let inFlight: Promise<StoreRating | null> | null = null;

function keepLastGood(): StoreRating | null {
    const value = cached?.value ?? null;
    cached = { expires: Date.now() + MISS_TTL_MS, value };
    return value;
}

async function fetchRating(): Promise<StoreRating | null> {
    try {
        const response = await fetch(LOOKUP_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) {
            throw new Error(`App Store lookup failed with ${response.status}`);
        }
        const { results } = decodeLookup(await response.json());
        const [first] = results;
        const value = first && first.userRatingCount >= 1 ? { rating: first.averageUserRating } : null;
        if (!value) {
            return keepLastGood();
        }
        cached = { expires: Date.now() + HIT_TTL_MS, value };
        return value;
    } catch {
        return keepLastGood();
    }
}

function refresh(): Promise<StoreRating | null> {
    if (!inFlight) {
        inFlight = fetchRating().finally(() => {
            inFlight = null;
        });
    }
    return inFlight;
}

export const getStoreRating = createServerFn({ method: "GET" }).handler(async () => {
    if (cached === null) {
        return refresh();
    }
    if (cached.expires > Date.now()) {
        return cached.value;
    }
    if (!inFlight) {
        void refresh();
    }
    return cached.value;
});
