import { FunctionSpec, GroupSpec } from "@confect/core";
import { OfferId, Period, Tier } from "@outlayr/money/pro-catalog";
import * as Schema from "effect/Schema";

import { ProState } from "./proTerm";

const Price = Schema.NullOr(Schema.Struct({ amount: Schema.Number, currency: Schema.String }));

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.internalAction({
            name: "createCheckout",
            args: () => ({ country: Schema.NullOr(Schema.String), offer: OfferId }),
            returns: () =>
                Schema.Union([
                    Schema.Struct({ kind: Schema.Literal("redirect"), url: Schema.String }),
                    Schema.Struct({ kind: Schema.Literals(["alreadyPro", "signedOut", "unavailable"]) }),
                ]),
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            name: "confirmCheckout",
            args: () => ({ sessionId: Schema.String }),
            returns: () => Schema.Literals(["unlocked", "unpaid", "unconfirmed"]),
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            name: "restore",
            args: () => ({}),
            returns: () => Schema.Literals(["restored", "nothing", "failed"]),
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            name: "openPortal",
            args: () => ({
                country: Schema.optional(Schema.NullOr(Schema.String)),
                flow: Schema.optional(Schema.Literal("upgrade")),
            }),
            returns: () => Schema.NullOr(Schema.String),
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            name: "plan",
            args: () => ({}),
            returns: () =>
                Schema.NullOr(
                    Schema.Struct({
                        addOn: Schema.NullOr(
                            Schema.Struct({
                                expiresAtMs: Schema.NullOr(Schema.Number),
                                price: Price,
                                state: ProState,
                                store: Schema.NullOr(Schema.String),
                            })
                        ),
                        expiresAtMs: Schema.NullOr(Schema.Number),
                        expiresDay: Schema.NullOr(Schema.String),
                        payments: Schema.Array(
                            Schema.Struct({ amount: Schema.Number, atMs: Schema.Number, currency: Schema.String })
                        ),
                        plan: Schema.NullOr(Period),
                        price: Price,
                        state: Schema.Union([ProState, Schema.Literals(["granted", "unbilled"])]),
                        store: Schema.NullOr(Schema.String),
                        tier: Schema.NullOr(Tier),
                    })
                ),
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "ledgerDay",
            args: () => ({ atMs: Schema.Number, nowMs: Schema.Number, userId: Schema.String }),
            returns: () => Schema.String,
        })
    );
