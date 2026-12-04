import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";

import { BankingError } from "../../provider";
import type { BankAccountStatus } from "../../provider";

const TIMEOUT = Duration.seconds(15);
const PLAID_VERSION = "2020-09-14";
const SANDBOX = "https://sandbox.plaid.com";
const PRODUCTION = "https://production.plaid.com";

const RELINK_CODES = new Set([
    "ACCESS_NOT_GRANTED",
    "INSUFFICIENT_CREDENTIALS",
    "ITEM_LOCKED",
    "ITEM_LOGIN_REQUIRED",
    "PASSWORD_RESET_REQUIRED",
    "PENDING_DISCONNECT",
    "PENDING_EXPIRATION",
    "USER_SETUP_REQUIRED",
]);

const DISCONNECTED_CODES = new Set([
    "ACCOUNT_NOT_FOUND",
    // An account the user deselected in update mode answers every account-scoped call with this.
    "INVALID_ACCOUNT_ID",
    "INVALID_ACCESS_TOKEN",
    "ITEM_NOT_FOUND",
    "USER_ACCOUNT_REVOKED",
    "USER_PERMISSION_REVOKED",
]);

// /accounts/get can succeed while the Item still reports why its sign-in needs attention.
export const itemStatus = (error: { readonly error_code: string } | null | undefined): BankAccountStatus => {
    const code = error?.error_code;
    if (code !== undefined && DISCONNECTED_CODES.has(code)) {
        return "disconnected";
    }
    return code !== undefined && RELINK_CODES.has(code) ? "relink" : "active";
};

export type PlaidEnvironment = "sandbox" | "production";

export interface PlaidRequestOptions {
    readonly account_id?: string;
    readonly account_ids?: readonly string[];
    readonly include_optional_metadata?: boolean;
    readonly products?: readonly string[];
}

export interface PlaidRequestBody {
    access_token?: string;
    android_package_name?: string;
    client_name?: string;
    count?: number;
    country_codes?: readonly string[];
    cursor?: string;
    institution_data?: { readonly routing_number: string };
    institution_id?: string;
    key_id?: string;
    language?: string;
    link_customization_name?: string;
    offset?: number;
    options?: PlaidRequestOptions;
    products?: readonly string[];
    public_token?: string;
    redirect_uri?: string;
    transactions?: { readonly days_requested: number };
    user?: { readonly client_user_id: string };
    webhook?: string;
}

export interface PlaidConfig {
    readonly clientId: Redacted.Redacted;
    readonly environment: PlaidEnvironment;
    readonly secret: Redacted.Redacted;
}

const PlaidFailure = Schema.Struct({
    display_message: Schema.optional(Schema.NullOr(Schema.String)),
    error_code: Schema.String,
    error_message: Schema.optional(Schema.NullOr(Schema.String)),
    error_type: Schema.String,
    request_id: Schema.optional(Schema.String),
});
type PlaidFailure = typeof PlaidFailure.Type;

const PlaidBalance = Schema.Struct({
    available: Schema.optional(Schema.NullOr(Schema.Number)),
    current: Schema.optional(Schema.NullOr(Schema.Number)),
    iso_currency_code: Schema.optional(Schema.NullOr(Schema.String)),
    last_updated_datetime: Schema.optional(Schema.NullOr(Schema.String)),
    limit: Schema.optional(Schema.NullOr(Schema.Number)),
    unofficial_currency_code: Schema.optional(Schema.NullOr(Schema.String)),
});

export const PlaidAccount = Schema.Struct({
    account_id: Schema.String,
    balances: PlaidBalance,
    mask: Schema.optional(Schema.NullOr(Schema.String)),
    name: Schema.String,
    official_name: Schema.optional(Schema.NullOr(Schema.String)),
    subtype: Schema.optional(Schema.NullOr(Schema.String)),
    type: Schema.String,
});
export type PlaidAccount = typeof PlaidAccount.Type;

export const PlaidItemError = Schema.Struct({ error_code: Schema.String });
export type PlaidItemError = typeof PlaidItemError.Type;

export const PlaidItem = Schema.Struct({
    error: Schema.optional(Schema.NullOr(PlaidItemError)),
    institution_id: Schema.optional(Schema.NullOr(Schema.String)),
    institution_name: Schema.optional(Schema.NullOr(Schema.String)),
    item_id: Schema.String,
});
export type PlaidItem = typeof PlaidItem.Type;

export const PlaidItemStatus = Schema.Struct({
    transactions: Schema.optional(
        Schema.NullOr(
            Schema.Struct({
                last_successful_update: Schema.optional(Schema.NullOr(Schema.String)),
            })
        )
    ),
});
export type PlaidItemStatus = typeof PlaidItemStatus.Type;

export const PlaidAccounts = Schema.Struct({
    accounts: Schema.Array(PlaidAccount),
    item: PlaidItem,
});
export type PlaidAccounts = typeof PlaidAccounts.Type;

export const PlaidInstitution = Schema.Struct({
    institution_id: Schema.String,
    logo: Schema.optional(Schema.NullOr(Schema.String)),
    name: Schema.String,
    routing_numbers: Schema.optional(Schema.NullOr(Schema.Array(Schema.String))),
});
export type PlaidInstitution = typeof PlaidInstitution.Type;

export const PlaidInstitutions = Schema.Struct({
    institutions: Schema.Array(PlaidInstitution),
    total: Schema.Number,
});
export type PlaidInstitutions = typeof PlaidInstitutions.Type;

export const PlaidInstitutionResponse = Schema.Struct({ institution: PlaidInstitution });

export const PlaidTransaction = Schema.Struct({
    account_id: Schema.String,
    amount: Schema.Number,
    authorized_date: Schema.optional(Schema.NullOr(Schema.String)),
    authorized_datetime: Schema.optional(Schema.NullOr(Schema.String)),
    date: Schema.String,
    datetime: Schema.optional(Schema.NullOr(Schema.String)),
    iso_currency_code: Schema.optional(Schema.NullOr(Schema.String)),
    merchant_name: Schema.optional(Schema.NullOr(Schema.String)),
    name: Schema.String,
    pending: Schema.Boolean,
    pending_transaction_id: Schema.optional(Schema.NullOr(Schema.String)),
    transaction_id: Schema.String,
    unofficial_currency_code: Schema.optional(Schema.NullOr(Schema.String)),
});
export type PlaidTransaction = typeof PlaidTransaction.Type;

export const PlaidRemovedTransaction = Schema.Struct({
    account_id: Schema.String,
    transaction_id: Schema.String,
});
export type PlaidRemovedTransaction = typeof PlaidRemovedTransaction.Type;

export const PlaidSync = Schema.Struct({
    added: Schema.Array(PlaidTransaction),
    has_more: Schema.Boolean,
    modified: Schema.Array(PlaidTransaction),
    next_cursor: Schema.String,
    removed: Schema.Array(PlaidRemovedTransaction),
    // Absent on API versions before Plaid added it, so a missing status never reads as complete.
    transactions_update_status: Schema.optional(Schema.NullOr(Schema.String)),
});
export type PlaidSync = typeof PlaidSync.Type;

export const PlaidExchange = Schema.Struct({
    access_token: Schema.String,
    item_id: Schema.String,
});

export const PlaidLinkToken = Schema.Struct({ link_token: Schema.String });

export const PlaidItemResponse = Schema.Struct({
    item: PlaidItem,
    status: Schema.optional(Schema.NullOr(PlaidItemStatus)),
});

export const PlaidWebhookKey = Schema.Struct({
    alg: Schema.String,
    crv: Schema.String,
    expired_at: Schema.optional(Schema.Unknown),
    kid: Schema.String,
    kty: Schema.String,
    use: Schema.String,
    x: Schema.String,
    y: Schema.String,
});
export type PlaidWebhookKey = typeof PlaidWebhookKey.Type;

export const PlaidWebhookKeyResponse = Schema.Struct({ key: PlaidWebhookKey });

const reasonFor = (status: number, error: PlaidFailure | null): BankingError["reason"] => {
    if (status === 429 || error?.error_type === "RATE_LIMIT_EXCEEDED") {
        return "rateLimited";
    }
    if (error !== null && DISCONNECTED_CODES.has(error.error_code)) {
        return "disconnected";
    }
    if (error !== null && RELINK_CODES.has(error.error_code)) {
        return "relink";
    }
    return status >= 500 ? "transport" : "rejected";
};

const transport = (operation: string, cause: string, status?: number) =>
    new BankingError({ cause, operation, provider: "plaid", reason: "transport", status });

const apiFailure = (operation: string, status: number, error: PlaidFailure | null) =>
    new BankingError({
        cause: error === null ? undefined : error.error_code,
        operation,
        provider: "plaid",
        reason: reasonFor(status, error),
        status,
    });

export const plaidCall = <A, I>(
    config: PlaidConfig,
    schema: Schema.Codec<A, I>,
    operation: string,
    path: string,
    body: PlaidRequestBody
) => {
    const request = HttpClientRequest.post(`${config.environment === "production" ? PRODUCTION : SANDBOX}${path}`).pipe(
        HttpClientRequest.bodyJsonUnsafe(body),
        HttpClientRequest.setHeader("PLAID-CLIENT-ID", Redacted.value(config.clientId)),
        HttpClientRequest.setHeader("PLAID-SECRET", Redacted.value(config.secret)),
        HttpClientRequest.setHeader("Plaid-Version", PLAID_VERSION)
    );
    return Effect.gen(function* call() {
        const response = yield* HttpClient.execute(request);
        if (response.status < 200 || response.status >= 300) {
            const decoded = yield* HttpIncomingMessage.schemaBodyJson(PlaidFailure)(response).pipe(
                Effect.map(Option.some),
                Effect.catchCause(() => Effect.succeed(Option.none()))
            );
            return yield* apiFailure(operation, response.status, Option.getOrNull(decoded));
        }
        return yield* HttpIncomingMessage.schemaBodyJson(schema)(response).pipe(
            Effect.mapError(() => transport(operation, "SchemaError", response.status))
        );
    }).pipe(
        Effect.timeout(TIMEOUT),
        Effect.catchTags({
            HttpClientError: () => Effect.fail(transport(operation, "HttpClientError")),
            TimeoutError: () => Effect.fail(transport(operation, "TimeoutError")),
        })
    );
};
