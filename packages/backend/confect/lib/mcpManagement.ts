import type { RateLookup } from "@outlayr/money/rates";
import * as Effect from "effect/Effect";

import { DatabaseReader, DatabaseWriter, MutationCtx } from "../_generated/services";
import { keyedLocalId } from "../mcpEntries";
import { ManagementError } from "../mcpManagement";
import { isPro } from "../revenuecat";
import { dieAsConvexError } from "./convexError";
import { sha256Hex } from "./sha256Hex";
import { refuseWhileDeleting } from "./syncGuards";

export const requirePro = Effect.fn("McpManagement.requirePro")(function* requirePro(userId: string) {
    const ctx = yield* MutationCtx;
    if (!(yield* isPro(ctx, userId))) {
        return yield* managementError("Managing the synced ledger requires Outlayr Pro.");
    }
    yield* refuseWhileDeleting(userId);
});

export const managementError = (message: string) => new ManagementError({ message });
export const handleErrors = Effect.catchTags({
    AccountDeleting: dieAsConvexError,
    ManagementError: dieAsConvexError,
});

export const createId = Effect.fn("McpManagement.createId")(function* createId(
    userId: string,
    tool: string,
    key: string,
    input: readonly (string | number | boolean | null)[]
) {
    if (key.trim().length === 0 || key.length > 200) {
        return yield* managementError("Use an idempotency key of 1 to 200 characters.");
    }
    const id = yield* keyedLocalId(userId, `${tool}:${key}`);
    const fingerprint = yield* sha256Hex(JSON.stringify(input));
    const reader = yield* DatabaseReader;
    const request = yield* reader
        .table("mcpCreateRequests")
        .get("by_userId_and_localId", userId, id)
        .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
    if (request) {
        if (request.fingerprint !== fingerprint) {
            return yield* managementError("This idempotency key is already used for a different request.");
        }
        return id;
    }
    const writer = yield* DatabaseWriter;
    yield* writer.table("mcpCreateRequests").insert({ fingerprint, localId: id, userId });
    return id;
});

export const writeRates = Effect.fn("McpManagement.writeRates")(function* writeRates() {
    const ctx = yield* MutationCtx;
    const lookup: RateLookup = (quote, rateType, day) =>
        Effect.promise(() =>
            ctx.db
                .query("exchangeRates")
                .withIndex("by_quote_and_rateType_and_date", (q) =>
                    q.eq("quote", quote).eq("rateType", rateType).lte("date", day)
                )
                .order("desc")
                .first()
        );
    return lookup;
});
