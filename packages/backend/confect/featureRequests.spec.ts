import { FunctionSpec, GroupSpec } from "@confect/core";
import { LANGUAGES } from "@outlayr/email/language";
import * as Schema from "effect/Schema";

import { Id } from "./_generated/id";
import { KnownFeature } from "./featureFinder";
import { FeatureRequestInput, FeatureRequestStatus } from "./tables/featureRequests";

const Language = Schema.Literals(LANGUAGES);

export const submitArgs = {
    appVersion: Schema.String,
    // Ignored: a signed-in request is always filed under the account. Older app builds still send it.
    linkAccount: Schema.optional(Schema.Boolean),
    locale: Schema.String,
    notify: Schema.Boolean,
    osName: Schema.String,
    osVersion: Schema.String,
    reason: Schema.String,
    submissionId: Schema.String,
    wish: Schema.String,
};

export const SubmitStatus = Schema.Literals(["ok", "invalid", "rateLimited"]);

export type SubmitStatus = typeof SubmitStatus.Type;

export const sendReturns = Schema.Struct({
    feature: Schema.NullOr(KnownFeature),
    status: SubmitStatus,
});

export const rejectMatchArgs = {
    feature: KnownFeature,
    submissionId: Schema.String,
};

export default GroupSpec.make()
    .addFunction(FunctionSpec.publicAction({ args: () => submitArgs, name: "submit", returns: () => SubmitStatus }))
    .addFunction(FunctionSpec.publicAction({ args: () => submitArgs, name: "send", returns: () => sendReturns }))
    .addFunction(
        FunctionSpec.publicAction({ args: () => rejectMatchArgs, name: "rejectMatch", returns: () => SubmitStatus })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => FeatureRequestInput.fields,
            name: "record",
            returns: () => Schema.Struct({ created: Schema.Boolean, requestId: Id("featureRequests") }),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => rejectMatchArgs,
            name: "markMatchRejected",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                note: Schema.optional(Schema.String),
                requestId: Id("featureRequests"),
                status: FeatureRequestStatus,
            }),
            name: "setStatus",
            returns: () => Schema.Struct({ notified: Schema.Boolean }),
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ requestId: Id("featureRequests") }),
            name: "shippedRecipient",
            returns: () =>
                Schema.NullOr(Schema.Struct({ email: Schema.String, language: Language, wish: Schema.String })),
        })
    );
