import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { components } from "../convex/_generated/api";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter, MutationCtx, QueryCtx } from "./_generated/services";
import spec, { SharedBy } from "./analyticsChoices.spec";
import { MAX_ID_LENGTH } from "./captureLookup.spec";
import { requireUserId } from "./lib/auth";
import { dieAsConvexError } from "./lib/convexError";
import { refuseWhileDeleting } from "./lib/syncGuards";

const nullOnMissing = { GetByIndexFailure: () => Effect.succeed(null) } as const;

const decodeSharedBy = Schema.decodeUnknownOption(SharedBy);

const choiceFor = Effect.fn("AnalyticsChoices.choiceFor")(function* choiceFor(
    userId: string,
    deviceId: string,
    profileId: string
) {
    const reader = yield* DatabaseReader;
    return yield* reader
        .table("analyticsChoices")
        .get("by_user_device_and_profile", userId, deviceId, profileId)
        .pipe(Effect.catchTags(nullOnMissing));
});

const set = FunctionImpl.make(
    databaseSchema,
    spec,
    "set",
    Effect.fn("AnalyticsChoices.set")(
        function* set({ deviceId, profileId, share }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            if ([deviceId, profileId].some((id) => id.length === 0 || id.length > MAX_ID_LENGTH)) {
                return false;
            }
            const deleting = yield* refuseWhileDeleting(userId).pipe(
                Effect.as(false),
                Effect.catchTags({ AccountDeleting: () => Effect.succeed(true) })
            );
            if (deleting) {
                return false;
            }
            const existing = yield* choiceFor(userId, deviceId, profileId);
            if (existing !== null) {
                if (existing.share !== share) {
                    yield* (yield* DatabaseWriter).table("analyticsChoices").patch(existing._id, { share });
                }
                return true;
            }
            yield* (yield* DatabaseWriter).table("analyticsChoices").insert({ deviceId, profileId, share, userId });
            return true;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const clear = FunctionImpl.make(
    databaseSchema,
    spec,
    "clear",
    Effect.fn("AnalyticsChoices.clear")(
        function* clear({ deviceId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            const rows = yield* (yield* DatabaseReader)
                .table("analyticsChoices")
                .index("by_user_device_and_profile", (q) => q.eq("userId", userId).eq("deviceId", deviceId))
                .collect();
            const writer = yield* DatabaseWriter;
            for (const row of rows) {
                yield* writer.table("analyticsChoices").delete(row._id);
            }
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const sharedBy = FunctionImpl.make(
    databaseSchema,
    spec,
    "sharedBy",
    Effect.fn("AnalyticsChoices.sharedBy")(function* sharedBy({ userId }) {
        const reader = yield* DatabaseReader;
        const rows = yield* reader
            .table("analyticsChoices")
            .index("by_userId", (q) => q.eq("userId", userId))
            .collect();
        if (rows.length === 0 || rows.some((row) => !row.share)) {
            return null;
        }
        const ctx = yield* QueryCtx;
        const user = yield* Effect.promise(() =>
            ctx.runQuery(components.betterAuth.adapter.findOne, {
                model: "user",
                where: [{ field: "_id", value: userId }],
            })
        );
        return Option.getOrNull(decodeSharedBy(user));
    }, Effect.orDie)
);

export default GroupImpl.make(databaseSchema, spec).pipe(
    Layer.provide(set),
    Layer.provide(clear),
    Layer.provide(sharedBy),
    GroupImpl.finalize
);
