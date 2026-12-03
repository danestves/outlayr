import * as Effect from "effect/Effect";
import { Base64Url, Hex } from "effect/encoding";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { BankingError } from "../../provider";
import type { PlaidConfig, PlaidWebhookKey } from "./api";
import { PlaidWebhookKeyResponse, plaidCall } from "./api";

const MAX_AGE_SECONDS = 300;

const ITEM_CODES = new Set([
    "ERROR",
    "LOGIN_REPAIRED",
    "PENDING_DISCONNECT",
    "PENDING_EXPIRATION",
    "USER_ACCOUNT_REVOKED",
    "USER_PERMISSION_REVOKED",
]);

const WebhookEvent = Schema.Struct({
    item_id: Schema.optional(Schema.NullOr(Schema.String)),
    webhook_code: Schema.String,
    webhook_type: Schema.String,
});

const JwtHeader = Schema.Struct({
    alg: Schema.String,
    kid: Schema.optional(Schema.String),
});

const JwtPayload = Schema.Struct({
    iat: Schema.Number,
    request_body_sha256: Schema.String,
});

const decodeHeader = Schema.decodeUnknownOption(Schema.fromJsonString(JwtHeader));
const decodePayload = Schema.decodeUnknownOption(Schema.fromJsonString(JwtPayload));
const decodeWebhookEvent = Schema.decodeUnknownEffect(Schema.fromJsonString(WebhookEvent));

// Lengths are public, so comparing every byte keeps a wrong hash from returning early on the first mismatch.
const sameDigest = (left: string, right: string) => {
    if (left.length !== right.length) {
        return false;
    }
    let difference = 0;
    for (let index = 0; index < left.length; index += 1) {
        difference += left.codePointAt(index) === right.codePointAt(index) ? 0 : 1;
    }
    return difference === 0;
};

const keyFor = (config: PlaidConfig, cache: Map<string, PlaidWebhookKey>, kid: string) => {
    const cached = cache.get(kid);
    if (cached !== undefined) {
        return Effect.succeed(cached);
    }
    return plaidCall(config, PlaidWebhookKeyResponse, "readWebhook", "/webhook_verification_key/get", {
        key_id: kid,
    }).pipe(
        Effect.map(({ key }) => {
            cache.set(kid, key);
            return key;
        })
    );
};

const bodyDigest = (body: string) =>
    Effect.promise(async () => {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
        return Hex.encode(new Uint8Array(digest));
    });

const verifyWebhook = Effect.fn("PlaidBanking.verifyWebhook")(function* verifyWebhook(
    config: PlaidConfig,
    cache: Map<string, PlaidWebhookKey>,
    body: string,
    header: string,
    nowMs: number
) {
    const [headerB64, payloadB64, signatureB64] = header.split(".");
    if (headerB64 === undefined || payloadB64 === undefined || signatureB64 === undefined) {
        return false;
    }
    const headerJson = Base64Url.decodeString(headerB64);
    const payloadJson = Base64Url.decodeString(payloadB64);
    if (Result.isFailure(headerJson) || Result.isFailure(payloadJson)) {
        return false;
    }
    const headerValue = decodeHeader(headerJson.success);
    const payloadValue = decodePayload(payloadJson.success);
    if (Option.isNone(headerValue) || Option.isNone(payloadValue)) {
        return false;
    }
    const { alg, kid } = headerValue.value;
    const claims = payloadValue.value;
    if (alg !== "ES256" || kid === undefined) {
        return false;
    }
    const signature = Base64Url.decode(signatureB64);
    if (Result.isFailure(signature)) {
        return false;
    }
    const key = yield* keyFor(config, cache, kid);
    if (key.alg !== "ES256" || (key.expired_at !== null && key.expired_at !== undefined)) {
        return false;
    }
    const imported = yield* Effect.promise(() =>
        crypto.subtle.importKey(
            "jwk",
            { crv: key.crv, kty: key.kty, x: key.x, y: key.y },
            { name: "ECDSA", namedCurve: "P-256" },
            false,
            ["verify"]
        )
    );
    const signed = yield* Effect.promise(() =>
        crypto.subtle.verify(
            { hash: "SHA-256", name: "ECDSA" },
            imported,
            Uint8Array.from(signature.success),
            new TextEncoder().encode(`${headerB64}.${payloadB64}`)
        )
    );
    if (!signed || Math.abs(nowMs / 1000 - claims.iat) > MAX_AGE_SECONDS) {
        return false;
    }
    return sameDigest(yield* bodyDigest(body), claims.request_body_sha256.toLowerCase());
});

export const readPlaidWebhook = Effect.fn("PlaidBanking.readWebhook")(function* readPlaidWebhook(
    config: PlaidConfig,
    cache: Map<string, PlaidWebhookKey>,
    body: string,
    headers: Headers,
    nowMs: number
) {
    const header = headers.get("Plaid-Verification");
    const verified =
        header === null
            ? false
            : yield* verifyWebhook(config, cache, body, header, nowMs).pipe(
                  // A key the provider could not hand over must stay retryable; only a refused signature is unverified.
                  Effect.catchIf(
                      (error: BankingError) => error.reason !== "transport" && error.reason !== "rateLimited",
                      () => Effect.succeed(false)
                  )
              );
    if (!verified) {
        return yield* new BankingError({ operation: "readWebhook", provider: "plaid", reason: "unverified" });
    }
    const event = yield* decodeWebhookEvent(body).pipe(
        Effect.mapError(
            () =>
                new BankingError({
                    cause: "SchemaError",
                    operation: "readWebhook",
                    provider: "plaid",
                    reason: "transport",
                })
        )
    );
    // Some webhook types concern no Item, and answering them with an error would make Plaid retry forever.
    if (event.item_id === null || event.item_id === undefined) {
        return Option.none();
    }
    if (event.webhook_type === "TRANSACTIONS" && event.webhook_code === "SYNC_UPDATES_AVAILABLE") {
        return Option.some({ connection: event.item_id, kind: "transactions" as const });
    }
    if (event.webhook_type === "ITEM" && ITEM_CODES.has(event.webhook_code)) {
        return Option.some({ connection: event.item_id, kind: "account" as const });
    }
    return Option.none();
});
