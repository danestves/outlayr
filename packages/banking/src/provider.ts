import { isPickableCurrency, isUsdPegged } from "@outlayr/money/currency";
import * as Config from "effect/Config";
import type * as Effect from "effect/Effect";
import type * as HttpClient from "effect/http/HttpClient";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

export const BankingProviderName = Schema.Literals(["stripe", "plaid", "binance"]);
export type BankingProviderName = typeof BankingProviderName.Type;

// Provider feeds carry any ISO code, including historical ones the ledger cannot pick; only the account currency
// decides what the ledger stores, so balances and transactions keep the old three-letter check.
const FeedCurrencyCode = Schema.String.check(
    Schema.makeFilter((code: string) => /^[A-Z]{3}$/.test(code) || isUsdPegged(code))
);
const AccountCurrencyCode = Schema.String.check(Schema.makeFilter((code: string) => isPickableCurrency(code)));

export const BankAccountKind = Schema.Literals(["cash", "credit", "investment", "other"]);
export type BankAccountKind = typeof BankAccountKind.Type;

// `relink` keeps past data readable but nothing new arrives until the user signs in to the bank again.
export const BankAccountStatus = Schema.Literals(["active", "relink", "disconnected"]);
export type BankAccountStatus = typeof BankAccountStatus.Type;

// Why a repair link started: an expired sign-in needs access, an already active account needs balance permission.
export const BankLinkIntent = Schema.Literals(["access", "balances"]);
export type BankLinkIntent = typeof BankLinkIntent.Type;

// Minor units keep the bank's sign: positive means money the holder has, negative means debt the holder owes.
export const BankBalance = Schema.Struct({
    asOf: Schema.Int,
    currency: FeedCurrencyCode,
    currentMinor: Schema.Int,
});
export type BankBalance = typeof BankBalance.Type;

export const BankAccount = Schema.Struct({
    // Null when the bank reports none, even with the permission granted.
    balance: Schema.NullOr(BankBalance),
    // Whether the user granted balance access; links made before it was requested need a relink.
    balances: Schema.Boolean,
    // Accounts from one bank sign-in share it. Where the provider can only end the whole sign-in (Plaid's Item),
    // disconnecting waits for the last account of it.
    connection: Schema.String,
    // The account's own currency when it differs from the ledger's; absent for banks, which follow the ledger.
    currency: Schema.optional(AccountCurrencyCode),
    id: Schema.String,
    institution: Schema.String,
    kind: BankAccountKind,
    last4: Schema.NullOr(Schema.String),
    name: Schema.String,
    status: BankAccountStatus,
});
export type BankAccount = typeof BankAccount.Type;

export const BankTransactionStatus = Schema.Literals(["pending", "posted", "void"]);
export type BankTransactionStatus = typeof BankTransactionStatus.Type;

export const BankTransaction = Schema.Struct({
    accountId: Schema.String,
    // Smallest currency unit, negative when money leaves the account.
    amountMinor: Schema.Int,
    currency: FeedCurrencyCode,
    description: Schema.String,
    // Stable from pending to posted to void, so a re-pull updates one entry instead of adding another.
    id: Schema.String,
    // When the bank posted it, in ms; absent while it is still pending.
    postedAt: Schema.optional(Schema.Number),
    status: BankTransactionStatus,
    transactedAt: Schema.Int,
});
export type BankTransaction = typeof BankTransaction.Type;

// Signals only: events arrive late, twice or out of order, so read the account or pull from the cursor.
// A provider that reports per sign-in names the `connection`, which covers every account linked in it.
export type BankingEvent = { readonly kind: "account" | "balance" | "transactions" } & (
    | { readonly accountId: string }
    | { readonly connection: string }
);

// `grant` is the provider's credential for the account's connection (Plaid's access token): stored server-side only,
// never logged, never sent to a client. Null for providers that reach an account by id alone.
export interface BankAccountRef {
    readonly grant: string | null;
    readonly id: string;
}

export class BankingError extends Schema.TaggedError<BankingError>()("BankingError", {
    cause: Schema.optional(Schema.Defect()),
    operation: Schema.String,
    provider: BankingProviderName,
    reason: Schema.Literals(["relink", "disconnected", "rateLimited", "rejected", "unverified", "transport"]),
    status: Schema.optional(Schema.Number),
}) {
    override get message(): string {
        const status = this.status === undefined ? "" : ` ${this.status}`;
        return `${this.provider} ${this.operation} failed: ${this.reason}${status}`;
    }
}

export const Institution = Schema.Struct({
    // A catch-all row opens the provider's own bank picker for `country` instead of one bank.
    catchAll: Schema.Boolean,
    // ISO 3166-1 alpha-2. A bank in several countries is one row per country, since each has its own login.
    country: Schema.String.check(Schema.isPattern(/^[A-Z]{2}$/)),
    // The provider's own id, stable across syncs.
    id: Schema.String,
    // An https URL or a data: URI.
    logo: Schema.NullOr(Schema.String),
    name: Schema.String,
});
export type Institution = typeof Institution.Type;

export const LinkPlatform = Schema.Literals(["android", "ios", "web"]);
export type LinkPlatform = typeof LinkPlatform.Type;

export interface LinkRequest {
    // Ask for balance access too; off until the policy that names balances is in force.
    readonly balances: boolean;
    readonly holder: string;
    readonly institution: Institution;
    // The app's UI language as a BCP 47 tag, so the provider's own screens open in the same language.
    readonly language: string;
    // Where the link UI opens; bank sign-ins that leave the app come back differently on each.
    readonly platform: LinkPlatform;
    // A linked account whose sign-in expired; a provider with an update flow repairs that connection instead of
    // starting a new one.
    readonly repair: BankAccountRef | null;
}

export interface FinishLinkRequest {
    // What the flow handed back on success (a public token, a redirect's code); Stripe needs none.
    readonly completion: string | null;
    readonly holder: string;
    // Set when the session was started to repair this account.
    readonly repair: BankAccountRef | null;
    readonly sessionId: string;
}

export interface LinkedAccounts {
    readonly accounts: readonly BankAccount[];
    // The credential every later call on these accounts needs; see `BankAccountRef`.
    readonly grant: string | null;
}

export type LinkSession =
    | { readonly clientSecret: string; readonly id: string; readonly kind: "sdk" }
    // The bank's own login page; it sends the user back to us with a code that `finishLink` exchanges.
    | { readonly id: string; readonly kind: "redirect"; readonly url: string };

export interface TransactionPage {
    // Hand back on the next pull to get only what was added or changed since this one.
    readonly cursor: Option.Option<string>;
    // False while the provider is still backfilling older history, so a total computed from it can still change.
    readonly historyComplete: boolean;
    // When the provider last refreshed this history, so a snapshot newer than it is not anchored yet.
    readonly refreshedAt: Option.Option<number>;
    readonly transactions: readonly BankTransaction[];
}

type Call<A> = Effect.Effect<A, BankingError, HttpClient.HttpClient>;

export interface BankingClient {
    readonly account: (account: BankAccountRef) => Call<BankAccount>;
    // Retrying after a timeout must not leave the user with a second holder.
    readonly createHolder: (user: { readonly email: string; readonly id: string }) => Call<string>;
    // Ends the account's connection at providers that cannot drop one account alone.
    readonly disconnect: (account: BankAccountRef) => Call<void>;
    // Fails with `rejected` when the session was not started for `holder`.
    readonly finishLink: (request: FinishLinkRequest) => Call<LinkedAccounts>;
    readonly readWebhook: (body: string, headers: Headers) => Call<Option.Option<BankingEvent>>;
    // Disconnects every account of the given holders plus any holder found by search for this user, then deletes
    // those holders. Safe to repeat.
    readonly forgetUser: (userId: string, holders: readonly string[]) => Call<void>;
    // Every bank the provider can link today; a bank missing from a successful call is retired from search.
    readonly institutions: () => Call<readonly Institution[]>;
    // Asks the provider for a fresh balance; providers may reject while one is not available yet. A provider that
    // refreshes in the background returns none and reports the snapshot as a later event.
    readonly refreshBalance: (account: BankAccountRef) => Call<Option.Option<BankAccount>>;
    readonly startLink: (request: LinkRequest) => Call<LinkSession>;
    // An account with no finished refresh yet returns no transactions and keeps the cursor.
    readonly transactions: (account: BankAccountRef, cursor: Option.Option<string>) => Call<TransactionPage>;
}

export interface BankingProvider {
    readonly connect: Config.Config<Option.Option<BankingClient>>;
}

export const secret = (name: string) =>
    Config.Redacted(name).pipe(Config.option, Config.map(Option.filter((value) => Redacted.value(value) !== "")));
