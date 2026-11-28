import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";

import type { ReviewPushTargetsDoc } from "./_generated/docs";
import refs from "./_generated/refs";
import databaseSchema from "./_generated/schema";
import { DatabaseReader, DatabaseWriter, MutationCtx, MutationRunner, QueryRunner } from "./_generated/services";
import { MAX_ID_LENGTH } from "./captureLookup.spec";
import { requireBillingId } from "./lib/auth";
import { DEVICE_TOKEN, isDeadToken, rejectionReason } from "./lib/capturePush";
import { apnsConfig } from "./lib/config";
import { dieAsConvexError } from "./lib/convexError";
import { outboundHttp } from "./lib/http";
import { needsReviewAlert, reviewPushRequest } from "./lib/reviewPush";
import { refuseWhileDeleting } from "./lib/syncGuards";
import spec from "./reviewPush.spec";

// One stalled APNs call must not use up the action before the remaining phones are tried.
const APNS_TIMEOUT = Duration.seconds(10);

const targetFor = Effect.fn("ReviewPush.targetFor")(function* targetFor(userId: string, deviceId: string) {
    const reader = yield* DatabaseReader;
    return yield* reader
        .table("reviewPushTargets")
        .get("by_user_and_device", userId, deviceId)
        .pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));
});

// Off keeps a recent stamp on a row without a token, so turning alerts back on can't skip the daily limit.
const retireTarget = Effect.fn("ReviewPush.retireTarget")(function* retireTarget(row: ReviewPushTargetsDoc) {
    const writer = yield* DatabaseWriter;
    const { alertedAt, deviceId, environment, userId } = row;
    yield* needsReviewAlert(alertedAt, yield* Clock.currentTimeMillis)
        ? writer.table("reviewPushTargets").delete(row._id)
        : writer.table("reviewPushTargets").replace(row._id, { alertedAt, deviceId, environment, userId });
});

// A sign-out whose clear never reached us leaves the old account's row on this phone; the next account on it retires
// that row, so one account's alerts never reach a phone another account signed in on.
const retireOtherAccounts = Effect.fn("ReviewPush.retireOtherAccounts")(function* retireOtherAccounts(
    userId: string,
    rows: readonly ReviewPushTargetsDoc[]
) {
    for (const row of rows) {
        if (row.userId !== userId && row.token !== undefined) {
            yield* retireTarget(row);
        }
    }
});

const setTarget = FunctionImpl.make(
    databaseSchema,
    spec,
    "setTarget",
    Effect.fn("ReviewPush.setTarget")(
        function* setTarget({ deviceId, ...target }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireBillingId(ctx);
            if (!DEVICE_TOKEN.test(target.token) || deviceId.length > MAX_ID_LENGTH) {
                return false;
            }
            // The purge already ran, so a target set now would outlive the account.
            const deleting = yield* refuseWhileDeleting(userId).pipe(
                Effect.as(false),
                Effect.catchTags({ AccountDeleting: () => Effect.succeed(true) })
            );
            if (deleting) {
                return false;
            }
            const reader = yield* DatabaseReader;
            yield* retireOtherAccounts(
                userId,
                yield* reader
                    .table("reviewPushTargets")
                    .index("by_token", (q) => q.eq("token", target.token))
                    .collect()
            );
            const existing = yield* targetFor(userId, deviceId);
            const writer = yield* DatabaseWriter;
            yield* existing === null
                ? writer.table("reviewPushTargets").insert({ ...target, deviceId, userId })
                : writer.table("reviewPushTargets").patch(existing._id, target);
            return true;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const clearTarget = FunctionImpl.make(
    databaseSchema,
    spec,
    "clearTarget",
    Effect.fn("ReviewPush.clearTarget")(
        function* clearTarget({ deviceId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireBillingId(ctx);
            const existing = yield* targetFor(userId, deviceId);
            if (existing !== null) {
                yield* retireTarget(existing);
            }
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const claimDevice = FunctionImpl.make(
    databaseSchema,
    spec,
    "claimDevice",
    Effect.fn("ReviewPush.claimDevice")(
        function* claimDevice({ deviceId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireBillingId(ctx);
            const reader = yield* DatabaseReader;
            yield* retireOtherAccounts(
                userId,
                yield* reader
                    .table("reviewPushTargets")
                    .index("by_device", (q) => q.eq("deviceId", deviceId))
                    .collect()
            );
            return null;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const targets = FunctionImpl.make(
    databaseSchema,
    spec,
    "targets",
    Effect.fn("ReviewPush.targets")(function* targets({ ids }) {
        const reader = yield* DatabaseReader;
        const rows = yield* Effect.all(
            ids.map((id) =>
                reader
                    .table("reviewPushTargets")
                    .get(id)
                    .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }))
            ),
            { concurrency: "unbounded" }
        );
        return rows.flatMap((row) => (row?.token === undefined ? [] : [{ ...row, token: row.token }]));
    }, Effect.orDie)
);

const dropTarget = FunctionImpl.make(
    databaseSchema,
    spec,
    "dropTarget",
    Effect.fn("ReviewPush.dropTarget")(function* dropTarget({ id, token }) {
        const reader = yield* DatabaseReader;
        const row = yield* reader
            .table("reviewPushTargets")
            .get(id)
            .pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }));
        if (row?.token === token) {
            yield* (yield* DatabaseWriter).table("reviewPushTargets").delete(row._id);
        }
        return null;
    }, Effect.orDie)
);

const deliver = FunctionImpl.make(
    databaseSchema,
    spec,
    "deliver",
    Effect.fn("ReviewPush.deliver")(
        function* deliver({ count, ids, language }) {
            const credentials = yield* apnsConfig;
            if (ids.length === 0 || Option.isNone(credentials)) {
                return null;
            }
            const { runQuery } = yield* QueryRunner;
            const rows = yield* runQuery(refs.internal.reviewPush.targets, { ids });
            const nowSeconds = Math.floor((yield* Clock.currentTimeMillis) / 1000);
            const privateKey = Redacted.value(credentials.value.privateKey);
            for (const target of rows) {
                const sent = yield* Effect.gen(function* sent() {
                    const { init, url } = yield* Effect.tryPromise(() =>
                        reviewPushRequest({ ...credentials.value, privateKey }, target, count, language, nowSeconds)
                    );
                    const response = yield* HttpClient.execute(
                        HttpClientRequest.post(url).pipe(
                            HttpClientRequest.setHeaders(init.headers),
                            HttpClientRequest.bodyText(init.body, "application/json")
                        )
                    );
                    return {
                        reason: response.status === 200 ? undefined : rejectionReason(yield* response.text),
                        status: response.status,
                    };
                }).pipe(
                    Effect.timeout(APNS_TIMEOUT),
                    Effect.provide(outboundHttp),
                    Effect.catchCause((cause) => Console.warn("[review] push not sent", cause).pipe(Effect.as(null)))
                );
                if (sent === null) {
                    continue;
                }
                if (isDeadToken(sent.status, sent.reason)) {
                    const { runMutation } = yield* MutationRunner;
                    yield* runMutation(refs.internal.reviewPush.dropTarget, {
                        id: target._id,
                        token: target.token,
                    });
                } else if (sent.status !== 200) {
                    yield* Console.warn(`[review] push refused: ${sent.status} ${sent.reason ?? ""}`);
                }
            }
            return null;
        },
        Effect.catchCause((cause) => Console.warn("[review] delivery skipped", cause).pipe(Effect.as(null)))
    )
);

export default GroupImpl.make(databaseSchema, spec).pipe(
    Layer.provide(setTarget),
    Layer.provide(clearTarget),
    Layer.provide(claimDevice),
    Layer.provide(targets),
    Layer.provide(dropTarget),
    Layer.provide(deliver),
    GroupImpl.finalize
);
