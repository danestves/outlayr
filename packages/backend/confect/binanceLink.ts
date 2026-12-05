import { ConvexError } from "convex/values";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

// Both parts are 64 alphanumerics; trimming happens before this check so a pasted newline does not refuse a good key.
export const API_CREDENTIAL = /^[A-Za-z0-9]{64}$/;

export class BinanceLinkError extends Schema.TaggedError<BinanceLinkError>()("BinanceLinkError", {
    reason: Schema.Literals(["invalidKey", "notFound", "leaseExpired"]),
}) {
    override get message(): string {
        if (this.reason === "invalidKey") {
            return "Check the Binance API key and secret";
        }
        return this.reason === "notFound" ? "Binance link not found" : "The Binance round is no longer open";
    }
}

export const StoredKey = Schema.Struct({ apiKey: Schema.String, secret: Schema.String });
export type StoredKey = typeof StoredKey.Type;

const decodeStoredKey = Schema.decodeUnknownOption(StoredKey);

export const parseStoredKey = (raw: string): Option.Option<StoredKey> => {
    try {
        const parsed: unknown = JSON.parse(raw);
        return decodeStoredKey(parsed);
    } catch {
        return Option.none();
    }
};

const refuse = (code: string, message: string) => Effect.die(new ConvexError({ code, message }));

export const accountDeletingRefusal = () => refuse("ACCOUNT_DELETING", "This account is being deleted");

export const binanceLinkRefusal = (error: BinanceLinkError) => {
    let code = "BINANCE_LEASE_EXPIRED";
    if (error.reason === "invalidKey") {
        code = "BINANCE_INVALID_KEY";
    } else if (error.reason === "notFound") {
        code = "BINANCE_LINK_NOT_FOUND";
    }
    return refuse(code, error.message);
};

export const proRefusal = () => refuse("PRO_REQUIRED", "Outlayr Pro is required for Binance");

export const unauthenticatedRefusal = () => refuse("UNAUTHENTICATED", "Sign in to link Binance");
