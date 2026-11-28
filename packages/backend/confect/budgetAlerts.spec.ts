import { FunctionSpec, GroupSpec } from "@confect/core";
import * as Schema from "effect/Schema";

import { Id } from "./_generated/id";
import { ApnsEnvironment } from "./tables/captureKeys";

export const BudgetAlert = Schema.Struct({
    budgetId: Schema.String,
    currency: Schema.String,
    effectiveLimit: Schema.Number,
    kind: Schema.Literals(["category", "overall"]),
    level: Schema.Literals([80, 100]),
    name: Schema.NullOr(Schema.String),
    profile: Schema.optional(Schema.String),
    spent: Schema.Number,
    to: Schema.String,
    today: Schema.String,
});

export const TargetRow = Schema.Struct({
    _id: Id("budgetAlertTargets"),
    environment: ApnsEnvironment,
    hideAmounts: Schema.Boolean,
    language: Schema.String,
    token: Schema.String,
});

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({
                deviceId: Schema.String,
                environment: ApnsEnvironment,
                hideAmounts: Schema.Boolean,
                language: Schema.String,
                token: Schema.String,
            }),
            name: "setTarget",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ deviceId: Schema.String }),
            name: "clearTarget",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ deviceId: Schema.String }),
            name: "claimDevice",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ ids: Schema.Array(Id("budgetAlertTargets")) }),
            name: "targets",
            returns: () => Schema.Array(TargetRow),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ id: Id("budgetAlertTargets"), token: Schema.String }),
            name: "dropTarget",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ ledgerKey: Schema.String }),
            name: "check",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalAction({
            args: () => ({
                alerts: Schema.Array(BudgetAlert),
                targetIds: Schema.Array(Id("budgetAlertTargets")),
            }),
            name: "deliver",
            returns: () => Schema.Null,
        })
    );
