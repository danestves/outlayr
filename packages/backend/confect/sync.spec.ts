import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";

import { OpeningCell, ProfileId, PulledRow, PushRow, SyncedTableName } from "./sync";

const PushResult = Schema.Struct({ accepted: Schema.Number, nextSeq: Schema.Number, skipped: Schema.Number });

const PullSinceResult = Schema.Struct({
    cursor: Schema.Number,
    hasMore: Schema.Boolean,
    rows: Schema.Array(PulledRow),
});

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.publicMutation({
            name: "push",
            args: () => ({
                deviceId: Schema.String,
                profileId: Schema.optional(ProfileId),
                rows: Schema.Array(PushRow),
            }),
            returns: () => PushResult,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            // Null tells a signed-out device to keep its queue; the old mutation keeps throwing for installed builds.
            name: "pushV2",
            args: () => ({
                deviceId: Schema.String,
                profileId: Schema.optional(ProfileId),
                rows: Schema.Array(PushRow),
            }),
            returns: () => Schema.NullOr(PushResult),
        })
    )
    .addFunction(
        FunctionSpec.publicQuery({
            name: "pullSince",
            args: () => ({
                cursor: Schema.Number,
                limit: Schema.optional(Schema.Number),
                profileId: Schema.optional(ProfileId),
                tables: Schema.optional(Schema.Array(SyncedTableName)),
            }),
            returns: () => PullSinceResult,
        })
    )
    .addFunction(
        FunctionSpec.publicQuery({
            // Null means signed out, never an empty page that would look like the end of the log.
            name: "pullSinceV2",
            args: () => ({
                cursor: Schema.Number,
                limit: Schema.optional(Schema.Number),
                profileId: Schema.optional(ProfileId),
                // The first pull of a web seed says what the seed holds, so the server leaves those rows out.
                seeded: Schema.optional(
                    Schema.Struct({
                        since: Schema.Number,
                        tables: Schema.Array(SyncedTableName),
                        through: Schema.Number,
                    })
                ),
                tables: Schema.optional(Schema.Array(SyncedTableName)),
            }),
            returns: () => Schema.NullOr(PullSinceResult),
        })
    )
    .addFunction(
        FunctionSpec.publicQuery({
            name: "pullRecent",
            args: () => ({
                profileId: Schema.optional(ProfileId),
                since: Schema.Number,
                tables: Schema.Array(SyncedTableName),
            }),
            returns: () =>
                Schema.NullOr(
                    Schema.Struct({
                        opening: Schema.Array(OpeningCell),
                        rows: Schema.Array(PulledRow),
                        since: Schema.Number,
                        // Optional because a web build deployed ahead of Convex must see none.
                        through: Schema.optional(Schema.Number),
                    })
                ),
        })
    )
    .addFunction(
        FunctionSpec.publicQuery({
            name: "currentSeq",
            args: () => ({ profileId: Schema.optional(ProfileId) }),
            returns: () => Schema.Number,
        })
    );
