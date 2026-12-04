import { FunctionImpl, GroupImpl } from "@confect/server";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Schema from "effect/Schema";

import databaseSchema from "./_generated/schema";
import { ActionCtx } from "./_generated/services";
import { MAX_CONTEXT, captureSurveyEvent, rateLimiter, rejectMatchEvent, surveyEvent } from "./featureRequests";
import spec from "./featureRequests.spec";
import type { SubmitStatus, submitArgs } from "./featureRequests.spec";
import { authComponent } from "./lib/betterAuth";
import { outboundHttp } from "./lib/http";

type SubmitArgs = Schema.Struct<typeof submitArgs>["Type"];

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
    const user = yield* Effect.promise(() => authComponent.safeGetAuthUser(ctx));
    const submission = surveyEvent(args, user ? { email: user.email, userId: user._id } : null);
    if (submission === null) {
        return { feature: null, status: "invalid" as const };
    }

    if (!(yield* admit(user?._id ?? null))) {
        return { feature: null, status: "rateLimited" as const };
    }

    const status: SubmitStatus = yield* captureSurveyEvent(submission.event).pipe(Effect.provide(outboundHttp));
    return { feature: status === "ok" ? submission.feature : null, status };
});

const submit = FunctionImpl.make(
    databaseSchema,
    spec,
    "submit",
    Effect.fn("FeatureRequests.submit")(function* submit(args) {
        const { status } = yield* deliver(args);
        return status;
    }, Effect.orDie)
);

const send = FunctionImpl.make(
    databaseSchema,
    spec,
    "send",
    Effect.fn("FeatureRequests.send")(function* send(args) {
        return yield* deliver(args);
    }, Effect.orDie)
);

const rejectMatch = FunctionImpl.make(
    databaseSchema,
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

        return yield* captureSurveyEvent(rejectMatchEvent(id, feature)).pipe(Effect.provide(outboundHttp));
    }, Effect.orDie)
);

export default GroupImpl.make(databaseSchema, spec).pipe(
    Layer.provide(submit),
    Layer.provide(send),
    Layer.provide(rejectMatch),
    GroupImpl.finalize
);
