import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Schema from "effect/Schema";

import refs from "./_generated/refs";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import { ActionCtx, DatabaseReader, DatabaseWriter, MutationRunner, Scheduler } from "./_generated/services";
import featureRequestsTable from "./_generated/tables/featureRequests";
import { MAX_CONTEXT, rateLimiter, requestRow, supportEmail } from "./featureRequests";
import spec from "./featureRequests.spec";
import type { submitArgs } from "./featureRequests.spec";
import { sessionUser } from "./lib/authUser";
import { SUPPORT_EMAIL } from "./lib/email";
import { recipientOf } from "./lib/mailRecipient";
import { sendEmail } from "./lib/sendEmail";

type SubmitArgs = Schema.Struct<typeof submitArgs>["Type"];

const nullOnMissing = { GetByIdFailure: () => Effect.succeed(null) } as const;
const nullOnMissingIndex = { GetByIndexFailure: () => Effect.succeed(null) } as const;

const admit = Effect.fn("FeatureRequests.admit")(function* admit(userId: string | null) {
    const ctx = yield* ActionCtx;
    const caller = yield* Effect.promise(() =>
        userId
            ? rateLimiter.limit(ctx, "featureRequestsPerUser", { key: userId })
            : rateLimiter.limit(ctx, "featureRequestsAnonymous")
    );
    if (!caller.ok) {
        return false;
    }
    const global = yield* Effect.promise(() => rateLimiter.limit(ctx, "featureRequestsGlobal"));
    return global.ok;
});

const deliver = Effect.fn("FeatureRequests.deliver")(function* deliver(args: SubmitArgs) {
    const ctx = yield* ActionCtx;
    const user = yield* Effect.promise(() => sessionUser(ctx));
    // The app shows a guest the signed-out form, so a guest's request stays unlinked too.
    const account = user && user.isAnonymous !== true ? { email: user.email, userId: user._id } : null;
    const row = requestRow(args, account);
    if (row === null) {
        return { feature: null, status: "invalid" as const };
    }

    if (!(yield* admit(user?._id ?? null))) {
        return { feature: null, status: "rateLimited" as const };
    }

    const { runMutation } = yield* MutationRunner;
    const { created, requestId } = yield* runMutation(refs.internal.featureRequests.record, row);
    if (!created) {
        return { feature: row.matchedFeature ?? null, status: "ok" as const };
    }
    // The row is saved, so a mail outage must not turn the request into a failure.
    yield* sendEmail(SUPPORT_EMAIL, supportEmail(row, requestId, account)).pipe(
        Effect.catchTags({
            EmailError: (error) => Console.error("[featureRequests] support email not sent", error.message),
        })
    );
    return { feature: row.matchedFeature ?? null, status: "ok" as const };
});

const submit = FunctionImpl.make(
    spec,
    "submit",
    Effect.fn("FeatureRequests.submit")(function* submit(args) {
        const { status } = yield* deliver(args);
        return status;
    }, Effect.orDie)
);

const send = FunctionImpl.make(
    spec,
    "send",
    Effect.fn("FeatureRequests.send")(function* send(args) {
        return yield* deliver(args);
    }, Effect.orDie)
);

const rejectMatch = FunctionImpl.make(
    spec,
    "rejectMatch",
    Effect.fn("FeatureRequests.rejectMatch")(function* rejectMatch({ feature, submissionId }) {
        const ctx = yield* ActionCtx;
        const id = submissionId.trim();
        if (id === "" || id.length > MAX_CONTEXT) {
            return "invalid" as const;
        }

        const limit = yield* Effect.promise(() => rateLimiter.limit(ctx, "featureMatchRejections"));
        if (!limit.ok) {
            return "rateLimited" as const;
        }

        const { runMutation } = yield* MutationRunner;
        yield* runMutation(refs.internal.featureRequests.markMatchRejected, { feature, submissionId: id });
        return "ok" as const;
    }, Effect.orDie)
);

const record = FunctionImpl.make(
    spec,
    "record",
    Effect.fn("FeatureRequests.record")(function* record(row) {
        const existing = yield* (yield* DatabaseReader)
            .table(featureRequestsTable)
            .get("by_submissionId", row.submissionId)
            .pipe(Effect.catchTags(nullOnMissingIndex));
        // The app retries a send that timed out with the same submission id; that must not file it twice.
        if (existing !== null) {
            return { created: false, requestId: existing._id };
        }
        const writer = yield* DatabaseWriter;
        const requestId = yield* writer
            .table(featureRequestsTable)
            .insert({ ...row, matchRejected: false, status: "new" });
        return { created: true, requestId };
    }, Effect.orDie)
);

const markMatchRejected = FunctionImpl.make(
    spec,
    "markMatchRejected",
    Effect.fn("FeatureRequests.markMatchRejected")(function* markMatchRejected({ feature, submissionId }) {
        const reader = yield* DatabaseReader;
        const row = yield* reader
            .table(featureRequestsTable)
            .get("by_submissionId", submissionId)
            .pipe(Effect.catchTags(nullOnMissingIndex));
        // Answering "ok" when nothing matches keeps the app from retrying a stale answer.
        if (row !== null && row.matchedFeature === feature) {
            yield* (yield* DatabaseWriter).table(featureRequestsTable).patch(row._id, { matchRejected: true });
        }
        return null;
    }, Effect.orDie)
);

const setStatus = FunctionImpl.make(
    spec,
    "setStatus",
    Effect.fn("FeatureRequests.setStatus")(function* setStatus({ note, requestId, status }) {
        const reader = yield* DatabaseReader;
        const row = yield* reader.table(featureRequestsTable).get(requestId);
        const writer = yield* DatabaseWriter;
        yield* writer.table(featureRequestsTable).patch(requestId, { status });
        const notify =
            status === "shipped" && row.notify && row.userId !== undefined && row.shippedNotifiedAt === undefined;
        if (!notify) {
            return { notified: false };
        }
        yield* writer
            .table(featureRequestsTable)
            .patch(requestId, { shippedNotifiedAt: yield* Clock.currentTimeMillis });
        const scheduler = yield* Scheduler;
        yield* scheduler.runAfter(Duration.zero, refs.internal.mailDelivery.sendFeatureShipped, { note, requestId });
        return { notified: true };
    }, Effect.orDie)
);

const shippedRecipient = FunctionImpl.make(
    spec,
    "shippedRecipient",
    Effect.fn("FeatureRequests.shippedRecipient")(function* shippedRecipient({ requestId }) {
        const reader = yield* DatabaseReader;
        const row = yield* reader.table(featureRequestsTable).get(requestId).pipe(Effect.catchTags(nullOnMissing));
        if (row === null || row.userId === undefined) {
            return null;
        }
        const recipient = yield* recipientOf(row.userId);
        return recipient === null ? null : { ...recipient, wish: row.wish };
    }, Effect.orDie)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(submit),
    Layer.provide(send),
    Layer.provide(rejectMatch),
    Layer.provide(record),
    Layer.provide(markMatchRejected),
    Layer.provide(setStatus),
    Layer.provide(shippedRecipient),
    GroupImpl.finalize
);
