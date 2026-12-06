import { FunctionSpec, GroupSpec } from "@confect/core";
import { LinkProblem, LinkStatus, PlannedRequest, Round, Sources } from "@outlayr/banking/binance";
import { BankAccount } from "@outlayr/banking/provider";
import * as Schema from "effect/Schema";

import { Id } from "./_generated/id";

const LinkView = Schema.Struct({
    id: Id("binanceLinks"),
    problem: Schema.NullOr(LinkProblem),
    status: LinkStatus,
    syncedAt: Schema.NullOr(Schema.Number),
    venue: Schema.Literal("com"),
});

const LinkState = Schema.Struct({
    allowed: Schema.Boolean,
    link: Schema.NullOr(LinkView),
});

const LinkResult = Schema.Struct({
    linkId: Id("binanceLinks"),
    round: Round,
});

const RequestView = Schema.Struct({
    apiKey: Schema.String,
    id: Schema.String,
    method: Schema.Literals(["GET", "POST"]),
    url: Schema.String,
});

const NextRound = Schema.Struct({
    lease: Schema.String,
    requests: Schema.Array(RequestView),
});

const ReportResponse = Schema.Struct({
    body: Schema.String,
    id: Schema.String,
    retryAfter: Schema.NullOr(Schema.Number),
    status: Schema.Number,
});

const ReportResult = Schema.Struct({ more: Schema.Boolean });

const StoredLink = Schema.Struct({
    backoffUntil: Schema.optional(Schema.Number),
    grant: Schema.optional(Schema.String),
    lease: Schema.optional(Schema.Struct({ token: Schema.String, until: Schema.Number })),
    recvWindowMs: Schema.optional(Schema.Number),
    round: Schema.optional(Round),
    sources: Schema.optional(Sources),
    status: LinkStatus,
    syncedAt: Schema.optional(Schema.Number),
    uid: Schema.optional(Schema.String),
    userId: Schema.String,
    venue: Schema.Literal("com"),
});

const AssetAccount = Schema.Struct({
    accountId: Schema.String,
    currency: Schema.NullOr(Schema.String),
    id: Id("bankAccounts"),
});

const SavedLink = Schema.Union([
    Schema.Struct({ kind: Schema.Literal("verified") }),
    // The user started deletion, so no accounts were created.
    Schema.Struct({ kind: Schema.Literal("stale") }),
]);

const SavedAssetAccounts = Schema.Union([
    Schema.Struct({ added: Schema.Array(Id("bankAccounts")), kind: Schema.Literal("saved") }),
    // The link was unlinked or relinked since the report started, so its accounts must not come back.
    Schema.Struct({ kind: Schema.Literals(["refused", "stale"]) }),
]);

const FinishedRound = Schema.Struct({ more: Schema.Boolean });

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ apiKey: Schema.String, secret: Schema.String }),
            name: "link",
            returns: () => LinkResult,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ force: Schema.optional(Schema.Boolean), linkId: Id("binanceLinks") }),
            name: "nextRound",
            returns: () => Schema.NullOr(NextRound),
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            args: () => ({
                lease: Schema.String,
                linkId: Id("binanceLinks"),
                responses: Schema.Array(ReportResponse),
            }),
            name: "report",
            returns: () => ReportResult,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ linkId: Id("binanceLinks") }),
            name: "unlink",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(FunctionSpec.publicQuery({ args: () => ({}), name: "state", returns: () => Schema.NullOr(LinkState) }))
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ linkId: Id("binanceLinks") }),
            name: "linkFor",
            returns: () => Schema.NullOr(StoredLink),
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ linkId: Id("binanceLinks") }),
            name: "assetAccounts",
            returns: () => Schema.Array(AssetAccount),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                accounts: Schema.Array(BankAccount),
                lease: Schema.String,
                linkId: Id("binanceLinks"),
            }),
            name: "saveAssetAccounts",
            returns: () => SavedAssetAccounts,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                accounts: Schema.Array(BankAccount),
                lease: Schema.String,
                linkId: Id("binanceLinks"),
                sources: Sources,
                uid: Schema.String,
            }),
            name: "finishVerify",
            returns: () => SavedLink,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ lease: Schema.String, linkId: Id("binanceLinks"), problem: Schema.NullOr(LinkProblem) }),
            name: "reject",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ lease: Schema.String, linkId: Id("binanceLinks"), problem: LinkProblem }),
            name: "markRelink",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ lease: Schema.String, linkId: Id("binanceLinks"), until: Schema.Number }),
            name: "setBackoff",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ lease: Schema.String, linkId: Id("binanceLinks") }),
            name: "clearRound",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ lease: Schema.String, linkId: Id("binanceLinks"), recvWindowMs: Schema.Number }),
            name: "growRecvWindow",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                lease: Schema.String,
                linkId: Id("binanceLinks"),
                pending: Schema.Array(PlannedRequest),
                sources: Sources,
                syncedAt: Schema.Number,
            }),
            name: "finishRound",
            returns: () => FinishedRound,
        })
    );
