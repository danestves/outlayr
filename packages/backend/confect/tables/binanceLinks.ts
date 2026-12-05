import { Table } from "@confect/core";
import { LinkProblem, LinkStatus, Round, Sources } from "@outlayr/banking/binance";
import * as Schema from "effect/Schema";

// One live row per user: the sealed Binance key plus the sync cursors a phone-relayed round advances.
export default Table.make(() =>
    Schema.Struct({
        // Set from a 429/418 Retry-After; no round plans before it.
        backoffUntil: Schema.optional(Schema.Number),
        // sealGrant(JSON { apiKey, secret }), removed on unlink or rejection: never returned or logged.
        grant: Schema.optional(Schema.String),
        lease: Schema.optional(Schema.Struct({ token: Schema.String, until: Schema.Number })),
        linkedAt: Schema.Number,
        // Why a relink or rejection happened.
        problem: Schema.optional(LinkProblem),
        // Grows after -1021, starting at 15s and capped at 60s.
        recvWindowMs: Schema.optional(Schema.Number),
        // The requests the phone has not reported yet, so a full page can be paged again.
        round: Schema.optional(Round),
        sources: Schema.optional(Sources),
        status: LinkStatus,
        // The last report that filed something or confirmed there was nothing new.
        syncedAt: Schema.optional(Schema.Number),
        // Binance account uid from /api/v3/account; server-only, scoped into every asset accountId with the link id.
        uid: Schema.optional(Schema.String),
        userId: Schema.String,
        // Binance.US and other venues are separate exchanges, added later.
        venue: Schema.Literal("com"),
    })
).index("by_userId", ["userId"]);
