import { Table } from "@confect/core";
import * as Schema from "effect/Schema";

import { KnownFeature } from "../featureFinder";

export const FeatureRequestStatus = Schema.Literals(["new", "planned", "shipped", "declined"]);

export type FeatureRequestStatus = typeof FeatureRequestStatus.Type;

/** What a submission stores; status and rejection are the owner's side. */
export const FeatureRequestInput = Schema.Struct({
    appVersion: Schema.String,
    locale: Schema.String,
    matchedFeature: Schema.optional(KnownFeature),
    notify: Schema.Boolean,
    osName: Schema.String,
    osVersion: Schema.String,
    reason: Schema.String,
    submissionId: Schema.String,
    userId: Schema.optional(Schema.String),
    wish: Schema.String,
});

export const FeatureRequest = Schema.Struct({
    ...FeatureRequestInput.fields,
    matchRejected: Schema.Boolean,
    status: FeatureRequestStatus,
    shippedNotifiedAt: Schema.optional(Schema.Number),
});

export default Table.make(() => FeatureRequest)
    .index("by_submissionId", ["submissionId"])
    .index("by_userId", ["userId"])
    .index("by_status", ["status"]);
