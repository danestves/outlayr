import { FunctionSpec, GroupSpec } from "@confect/core";
import {
    BankAccount,
    BankAccountKind,
    BankAccountStatus,
    BankBalance,
    BankingProviderName,
    BankLinkIntent,
    BankTransaction,
    Institution,
    LinkPlatform,
} from "@outlayr/banking/provider";
import * as Schema from "effect/Schema";

import { Id } from "./_generated/id";

export const BankAccess = Schema.Literals(["allowed", "plan", "unavailable"]);

export const BankEventKind = Schema.Literals(["account", "balance", "transactions"]);

export const BankTransferLeg = Schema.Struct({
    // The ledger date the transfer was created with, so a leg is placed only while the row still carries it.
    convertedDate: Schema.Number,
    // The bank's own date for this leg: posted when it has one, otherwise the transaction date.
    date: Schema.Number,
    transferId: Schema.String,
});

export const BankAccountView = Schema.Struct({
    balance: Schema.NullOr(BankBalance),
    balances: Schema.Boolean,
    // The highest sync seq a pull wrote into the ledger for this bank account; null when none has filed yet.
    filedSeq: Schema.NullOr(Schema.Number),
    filesInto: Schema.NullOr(Schema.String),
    id: Id("bankAccounts"),
    institution: Schema.String,
    kind: BankAccountKind,
    last4: Schema.NullOr(Schema.String),
    linkedAt: Schema.Number,
    name: Schema.String,
    // LocalIds of this bank account's entries still pending at the bank: its posted figure leaves them out.
    pendingIds: Schema.Array(Schema.String),
    provider: BankingProviderName,
    pulledAt: Schema.NullOr(Schema.Number),
    status: BankAccountStatus,
    // When the provider last refreshed the history a pull listed, which may trail the balance snapshot.
    transactionsAsOf: Schema.NullOr(Schema.Number),
    // Each synthetic transfer leg this bank still reports near the current snapshot, with the bank's date for it.
    transferLegs: Schema.Array(BankTransferLeg),
    // False when the leg read hit its cap, so any leg missing from this list must make the comparison refuse.
    transferLegsComplete: Schema.Boolean,
});

const CardPaymentSide = Schema.Struct({
    accountId: Schema.String,
    amount: Schema.Number,
    date: Schema.Number,
    localId: Schema.String,
});

export const CardPaymentSuggestion = Schema.Struct({
    currency: Schema.String,
    inflow: CardPaymentSide,
    outflow: CardPaymentSide,
});

export const CardPaymentResult = Schema.Union([
    Schema.Struct({ kind: Schema.Literal("done") }),
    // The pair no longer matches what the server suggested: the user edited, paired or dismissed a side.
    Schema.Struct({ kind: Schema.Literal("changed") }),
]);

export const BankOverview = Schema.Struct({
    access: BankAccess,
    accounts: Schema.Array(BankAccountView),
    // When the privacy notice allowing balances takes effect; the phone compares it with its own clock.
    balancesOpenAt: Schema.Number,
});

export const InstitutionView = Schema.Struct({
    catchAll: Schema.Boolean,
    country: Schema.String,
    id: Id("bankInstitutions"),
    logo: Schema.NullOr(Schema.String),
    name: Schema.String,
    provider: BankingProviderName,
});

export const StartedLink = Schema.Union([
    Schema.Struct({
        clientSecret: Schema.String,
        id: Schema.String,
        kind: Schema.Literal("sdk"),
        provider: BankingProviderName,
    }),
    Schema.Struct({
        id: Schema.String,
        kind: Schema.Literal("redirect"),
        provider: BankingProviderName,
        url: Schema.String,
    }),
    Schema.Struct({ kind: Schema.Literals(["plan", "unavailable", "retired", "failed"]) }),
]);

export const FinishedLink = Schema.Union([
    // `added` names only the accounts this link inserted. `repaired` is false only when the account a sign in again
    // set out to fix is still not working.
    Schema.Struct({
        added: Schema.Array(Id("bankAccounts")),
        kind: Schema.Literal("linked"),
        repaired: Schema.Boolean,
    }),
    Schema.Struct({ kind: Schema.Literals(["plan", "unavailable", "failed"]) }),
]);

export const SavedAccounts = Schema.Union([
    Schema.Struct({ added: Schema.Array(Id("bankAccounts")), kind: Schema.Literal("saved") }),
    // The user started deletion, so nothing was written and a just-billed connection must be released.
    Schema.Struct({ kind: Schema.Literal("refused") }),
]);

export const PullTarget = Schema.Struct({
    accountId: Schema.String,
    balances: Schema.Boolean,
    cursor: Schema.NullOr(Schema.String),
    // Server-only credential for this row's provider connection; never returned by a public function.
    grant: Schema.NullOr(Schema.String),
    institution: Schema.String,
    last4: Schema.NullOr(Schema.String),
    provider: BankingProviderName,
    status: BankAccountStatus,
    userId: Schema.String,
});

export const BankAccountConnection = Schema.Struct({
    accountId: Schema.String,
    connection: Schema.NullOr(Schema.String),
    grant: Schema.NullOr(Schema.String),
    provider: BankingProviderName,
});

export const BankInstitutionLogo = Schema.Struct({
    contentType: Schema.String,
    data: Schema.String,
    externalId: Schema.String,
    hash: Schema.String,
});

export const StoredLogoHash = Schema.Struct({
    externalId: Schema.String,
    hash: Schema.String,
});

export const PendingLink = Schema.Struct({
    intent: BankLinkIntent,
    repair: Id("bankAccounts"),
});

export const AccountState = Schema.Struct({
    balance: Schema.NullOr(BankBalance),
    balances: Schema.Boolean,
    status: BankAccountStatus,
});

export const HolderLookup = Schema.Union([
    Schema.Struct({ holder: Schema.String, kind: Schema.Literal("holder") }),
    Schema.Struct({ kind: Schema.Literal("none") }),
    Schema.Struct({ kind: Schema.Literal("deleting") }),
]);

export const SavedHolder = Schema.Union([
    Schema.Struct({ holder: Schema.String, kind: Schema.Literal("saved") }),
    Schema.Struct({ kind: Schema.Literal("deleting") }),
]);

export const BankHolderRow = Schema.Struct({ holder: Schema.String, provider: BankingProviderName });

const AccountRef = { id: Id("bankAccounts") };

const SweepPage = { cursor: Schema.NullOr(Schema.String) };

export default GroupSpec.make()
    .addFunction(FunctionSpec.publicQuery({ args: () => ({}), name: "overview", returns: () => BankOverview }))
    .addFunction(
        FunctionSpec.publicQuery({
            // Null tells a signed-out client the answer is unknown; an empty list would read as no linked accounts.
            args: () => ({}),
            name: "overviewV2",
            returns: () => Schema.NullOr(BankOverview),
        })
    )
    .addFunction(
        FunctionSpec.publicQuery({
            // `now` comes from the phone: the 45-day window is a read bound, not server state.
            args: () => ({ now: Schema.Number }),
            name: "cardPayments",
            returns: () => Schema.Array(CardPaymentSuggestion),
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            // The amounts and dates the sheet showed: a corrected leg must not be converted behind the user's back.
            args: () => ({
                inflowAmount: Schema.Number,
                inflowDate: Schema.Number,
                inflowId: Schema.String,
                outflowAmount: Schema.Number,
                outflowDate: Schema.Number,
                outflowId: Schema.String,
            }),
            name: "confirmCardPayment",
            returns: () => CardPaymentResult,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ inflowId: Schema.String, outflowId: Schema.String }),
            name: "dismissCardPayment",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.publicMutation({ args: () => ({}), name: "refreshBalances", returns: () => Schema.Number })
    )
    .addFunction(
        FunctionSpec.publicAction({
            args: () => ({
                institution: Id("bankInstitutions"),
                language: Schema.optional(Schema.String),
                platform: Schema.optional(LinkPlatform),
                repair: Schema.NullOr(Id("bankAccounts")),
            }),
            name: "startLink",
            returns: () => StartedLink,
        })
    )
    .addFunction(
        FunctionSpec.publicAction({
            args: () => ({
                completion: Schema.NullOr(Schema.String),
                provider: BankingProviderName,
                repair: Schema.NullOr(Id("bankAccounts")),
                sessionId: Schema.String,
            }),
            name: "finishLink",
            returns: () => FinishedLink,
        })
    )
    .addFunction(
        FunctionSpec.publicQuery({
            // `providers` filters what a build can open; shipped builds omit it and only Stripe is served.
            // `region` only ranks the phone's country first; search never filters by country.
            args: () => ({
                providers: Schema.optional(Schema.Array(BankingProviderName)),
                q: Schema.String,
                region: Schema.NullOr(Schema.String),
            }),
            name: "searchInstitutions",
            returns: () => Schema.Array(InstitutionView),
        })
    )
    .addFunction(FunctionSpec.publicAction({ args: () => AccountRef, name: "unlink", returns: () => Schema.Boolean }))
    .addFunction(
        FunctionSpec.publicMutation({
            args: () => ({ ...AccountRef, accountId: Schema.NullOr(Schema.String) }),
            name: "setFilesInto",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ userId: Schema.String }),
            name: "accessFor",
            returns: () => BankAccess,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ provider: BankingProviderName, userId: Schema.String }),
            name: "holderFor",
            returns: () => HolderLookup,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            // Actions cannot read the job table, so the deletion guards in them ask this.
            args: () => ({ userId: Schema.String }),
            name: "deleting",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ userId: Schema.String }),
            name: "holdersOf",
            returns: () => Schema.Array(BankHolderRow),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ holder: Schema.String, provider: BankingProviderName, userId: Schema.String }),
            name: "saveHolder",
            returns: () => SavedHolder,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                intent: BankLinkIntent,
                provider: BankingProviderName,
                repair: Id("bankAccounts"),
                sessionId: Schema.String,
                userId: Schema.String,
            }),
            name: "saveLinkIntent",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ provider: BankingProviderName, sessionId: Schema.String, userId: Schema.String }),
            name: "linkIntentFor",
            returns: () => Schema.NullOr(PendingLink),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ userId: Schema.String }),
            name: "dropHolders",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                accounts: Schema.Array(BankAccount),
                grant: Schema.NullOr(Schema.String),
                provider: BankingProviderName,
                repair: Schema.Boolean,
                userId: Schema.String,
            }),
            name: "saveAccounts",
            returns: () => SavedAccounts,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ userId: Schema.String }),
            name: "dropAccounts",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ userId: Schema.String }),
            name: "accountsOf",
            returns: () => Schema.Array(BankAccountConnection),
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => AccountRef,
            name: "pullTarget",
            returns: () => Schema.NullOr(PullTarget),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => AccountRef,
            name: "claimPull",
            returns: () => Schema.NullOr(Schema.String),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ ...AccountRef, lease: Schema.String, txs: Schema.Array(BankTransaction) }),
            name: "fileTransactions",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ ...AccountRef, lease: Schema.String }),
            name: "releasePull",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                ...AccountRef,
                from: Schema.NullOr(Schema.String),
                historyComplete: Schema.Boolean,
                lease: Schema.String,
                refreshedAt: Schema.NullOr(Schema.Number),
                to: Schema.NullOr(Schema.String),
            }),
            name: "advanceCursor",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ ...AccountRef, status: BankAccountStatus }),
            name: "setStatus",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ ...AccountRef, ...AccountState.fields }),
            name: "saveAccountState",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            // Exactly one of `accountId` or `connection` names the target. A flat struct keeps the validator an
            // object, which Confect requires of every function's args.
            args: () => ({
                accountId: Schema.optional(Schema.String),
                connection: Schema.optional(Schema.String),
                kind: BankEventKind,
                provider: BankingProviderName,
            }),
            name: "onEvent",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => AccountRef,
            name: "detachAccount",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({ args: () => AccountRef, name: "removeAccount", returns: () => Schema.Null })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ bankAccountId: Id("bankAccounts") }),
            name: "dropBankEntries",
            returns: () => Schema.Null,
        })
    )
    .addFunction(FunctionSpec.internalAction({ args: () => AccountRef, name: "pull", returns: () => Schema.Null }))
    .addFunction(
        FunctionSpec.internalAction({ args: () => AccountRef, name: "refreshAccount", returns: () => Schema.Null })
    )
    .addFunction(
        FunctionSpec.internalAction({ args: () => AccountRef, name: "requestBalance", returns: () => Schema.Null })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => SweepPage,
            name: "lapsed",
            returns: () =>
                Schema.Struct({ cursor: Schema.NullOr(Schema.String), ids: Schema.Array(Id("bankAccounts")) }),
        })
    )
    .addFunction(FunctionSpec.internalAction({ args: () => SweepPage, name: "sweep", returns: () => Schema.Null }))
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => SweepPage,
            name: "linkedUsers",
            returns: () =>
                Schema.Struct({ cursor: Schema.NullOr(Schema.String), userIds: Schema.Array(Schema.String) }),
        })
    )
    .addFunction(
        FunctionSpec.internalAction({ args: () => SweepPage, name: "remirrorLinked", returns: () => Schema.Null })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ id: Id("bankInstitutions") }),
            name: "institutionFor",
            returns: () =>
                Schema.NullOr(
                    Schema.Struct({ institution: Institution, provider: BankingProviderName, retired: Schema.Boolean })
                ),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ id: Id("bankInstitutions") }),
            name: "countInstitutionUse",
            returns: () => Schema.Null,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({ provider: BankingProviderName, seenAt: Schema.Number }),
            name: "beginInstitutionSync",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                institutions: Schema.Array(Institution),
                provider: BankingProviderName,
                seenAt: Schema.Number,
            }),
            name: "saveInstitutions",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                cursor: Schema.NullOr(Schema.String),
                provider: BankingProviderName,
                seenAt: Schema.Number,
            }),
            name: "retireInstitutions",
            returns: () => Schema.NullOr(Schema.String),
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ externalId: Schema.String, provider: BankingProviderName }),
            name: "institutionLogo",
            returns: () => Schema.NullOr(Schema.Struct({ contentType: Schema.String, data: Schema.String })),
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            args: () => ({ externalIds: Schema.Array(Schema.String), provider: BankingProviderName }),
            name: "institutionLogoHashes",
            returns: () => Schema.Array(StoredLogoHash),
        })
    )
    .addFunction(
        FunctionSpec.internalMutation({
            args: () => ({
                logos: Schema.Array(BankInstitutionLogo),
                provider: BankingProviderName,
                seenAt: Schema.Number,
            }),
            name: "saveInstitutionLogos",
            returns: () => Schema.Boolean,
        })
    )
    .addFunction(
        FunctionSpec.internalAction({ args: () => ({}), name: "syncInstitutions", returns: () => Schema.Null })
    )
    .addFunction(
        FunctionSpec.internalMutation({ args: () => ({}), name: "queueInstitutionSync", returns: () => Schema.Null })
    );
