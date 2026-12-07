import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";

import type { Database } from "@/db/client";

import { Meta } from "./app-meta-core";

// Best effort: it only delays a review ask, so it must never fail the capture or drain that hit the limit.
export const noteLimitHit = Effect.fn("LimitHit.note")(
    function* noteLimitHit(db: Database) {
        yield* Meta.set(db, "limitHitAt", yield* Clock.currentTimeMillis);
    },
    Effect.catchCause((cause) => Effect.logWarning("Failed to note a limit hit", cause))
);
