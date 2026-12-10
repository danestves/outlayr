import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";

import { EntitlementHook } from "./mail.spec";
import { PlanProperties } from "./proAnalytics";

const BackfillResult = Schema.Struct({ sent: Schema.Number, users: Schema.Number });

const ReportPage = Schema.Struct({
    continueCursor: Schema.String,
    isDone: Schema.Boolean,
    userIds: Schema.Array(Schema.String),
});

export type ReportPage = typeof ReportPage.Type;

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.internalMutation({
            name: "mirrorSubscriber",
            args: () => ({ appUserId: Schema.String, subscriber: Schema.String }),
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "mirroredEntitlement",
            args: () => ({ appUserId: Schema.String }),
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "sessionUserId",
            args: () => ({}),
            returns: () => Schema.NullOr(Schema.String),
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            name: "syncFromStore",
            args: () => ({}),
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "planReport",
            args: () => ({ appUserId: Schema.String }),
            returns: () => Schema.NullOr(PlanProperties),
        })
    )
    .addFunction(
        FunctionSpec.internalAction({
            name: "reportPlan",
            args: () => ({ appUserId: Schema.String }),
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "entitlementActivated",
            args: () => EntitlementHook,
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            name: "entitlementDeactivated",
            args: () => EntitlementHook,
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "planReportUsers",
            args: () => ({ cursor: Schema.NullOr(Schema.String) }),
            returns: () => ReportPage,
        })
    )
    .addFunction(
        FunctionSpec.internalAction({
            name: "backfillPlans",
            args: () => ({}),
            returns: () => BackfillResult,
        })
    );
