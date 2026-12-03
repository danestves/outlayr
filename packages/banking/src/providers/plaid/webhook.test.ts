import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import { Base64Url, Hex } from "effect/encoding";
import * as Exit from "effect/Exit";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { describe, expect, it } from "vite-plus/test";

import type { BankingClient, BankingError } from "../../provider";
import { plaid } from "./provider";

const KID = "kid_1";
const ENV = {
    CONVEX_SITE_URL: "https://example.convex.site",
    PLAID_CLIENT_ID: "client-id-value",
    PLAID_ENV: "sandbox",
    PLAID_SECRET: "plaid-secret-value",
};

const client = (): BankingClient =>
    Option.getOrThrow(
        Effect.runSync(
            plaid.connect.pipe(
                Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env: ENV }))
            )
        )
    );

const failureReason = async (effect: Effect.Effect<unknown, BankingError>) => {
    const exit = await Effect.runPromiseExit(effect);
    if (Exit.isSuccess(exit)) {
        throw new Error("Expected a failure");
    }
    const reason = exit.cause.reasons.find((candidate) => candidate._tag === "Fail");
    if (reason === undefined || reason._tag !== "Fail") {
        throw new Error("Expected a typed failure");
    }
    return reason.error.reason;
};

interface Recorded {
    readonly body: string;
    readonly method: string;
    readonly url: string;
}

const stubHttp = (respond: (request: Recorded) => Response) => {
    const requests: Recorded[] = [];
    const http = HttpClient.make((request) =>
        Effect.gen(function* recordRequest() {
            const web = yield* HttpClientRequest.toWeb(request).pipe(Effect.orDie);
            const recorded = { body: yield* Effect.promise(() => web.text()), method: web.method, url: web.url };
            requests.push(recorded);
            return HttpClientResponse.fromWeb(request, respond(recorded));
        })
    );
    return { layer: Layer.succeed(HttpClient.HttpClient, http), requests };
};

const NO_HTTP = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make(() => Effect.die(new Error("unexpected HTTP request")))
);

const bodyHashOf = (body: string) =>
    crypto.subtle
        .digest("SHA-256", new TextEncoder().encode(body))
        .then((digest) => Hex.encode(new Uint8Array(digest)));

const makeKey = async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    if (!("privateKey" in pair)) {
        throw new Error("Expected an ECDSA key pair");
    }
    const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    return { jwk, privateKey: pair.privateKey };
};

interface PublicJwk {
    readonly crv?: string;
    readonly kty?: string;
    readonly x?: string;
    readonly y?: string;
}

const keyResponse = (jwk: PublicJwk, extra: Record<string, unknown> = {}) =>
    Response.json({
        key: {
            alg: "ES256",
            created_at: 1_700_000_000,
            crv: jwk.crv,
            expired_at: null,
            kid: KID,
            kty: jwk.kty,
            use: "sig",
            x: jwk.x,
            y: jwk.y,
            ...extra,
        },
    });

const sign = async (
    body: string,
    privateKey: CryptoKey,
    options: { readonly alg?: string; readonly iat?: number; readonly hash?: string } = {}
) => {
    const header = Base64Url.encode(JSON.stringify({ alg: options.alg ?? "ES256", kid: KID }));
    const payload = Base64Url.encode(
        JSON.stringify({
            iat: options.iat ?? Math.floor(Date.now() / 1000),
            request_body_sha256: options.hash ?? (await bodyHashOf(body)),
        })
    );
    const input = `${header}.${payload}`;
    const signature = await crypto.subtle.sign(
        { hash: "SHA-256", name: "ECDSA" },
        privateKey,
        new TextEncoder().encode(input)
    );
    return `${input}.${Base64Url.encode(new Uint8Array(signature))}`;
};

const runRead = (body: string, header: string | null, respond: (request: Recorded) => Response) => {
    const http = stubHttp(respond);
    const headers = new Headers(header === null ? {} : { "Plaid-Verification": header });
    return { effect: client().readWebhook(body, headers).pipe(Effect.provide(http.layer)), requests: http.requests };
};

const transactions = (code: string) =>
    JSON.stringify({ item_id: "item_1", webhook_code: code, webhook_type: "TRANSACTIONS" });

describe("readWebhook", () => {
    it("reports a new transaction sync", async () => {
        const { jwk, privateKey } = await makeKey();
        const body = transactions("SYNC_UPDATES_AVAILABLE");
        const { effect } = runRead(body, await sign(body, privateKey), () => keyResponse(jwk));

        await expect(Effect.runPromise(effect)).resolves.toStrictEqual(
            Option.some({ connection: "item_1", kind: "transactions" })
        );
    });

    it("reports an item error as an account change", async () => {
        const { jwk, privateKey } = await makeKey();
        const body = JSON.stringify({ item_id: "item_1", webhook_code: "LOGIN_REPAIRED", webhook_type: "ITEM" });
        const { effect } = runRead(body, await sign(body, privateKey), () => keyResponse(jwk));

        await expect(Effect.runPromise(effect)).resolves.toStrictEqual(
            Option.some({ connection: "item_1", kind: "account" })
        );
    });

    it("rejects a body that does not match the signed hash", async () => {
        const { jwk, privateKey } = await makeKey();
        const body = transactions("SYNC_UPDATES_AVAILABLE");
        const token = await sign(transactions("SYNC_UPDATES_AVAILABLE"), privateKey, {
            hash: await bodyHashOf("other body"),
        });
        const { effect } = runRead(body, token, () => keyResponse(jwk));

        await expect(failureReason(effect)).resolves.toBe("unverified");
    });

    it("rejects a token older than five minutes", async () => {
        const { jwk, privateKey } = await makeKey();
        const body = transactions("SYNC_UPDATES_AVAILABLE");
        const token = await sign(body, privateKey, { iat: Math.floor(Date.now() / 1000) - 1000 });
        const { effect } = runRead(body, token, () => keyResponse(jwk));

        await expect(failureReason(effect)).resolves.toBe("unverified");
    });

    it("rejects an algorithm other than ES256", async () => {
        const { jwk, privateKey } = await makeKey();
        const body = transactions("SYNC_UPDATES_AVAILABLE");
        const token = await sign(body, privateKey, { alg: "HS256" });
        const { effect } = runRead(body, token, () => keyResponse(jwk));

        await expect(failureReason(effect)).resolves.toBe("unverified");
    });

    it("rejects an expired verification key", async () => {
        const { jwk, privateKey } = await makeKey();
        const body = transactions("SYNC_UPDATES_AVAILABLE");
        const { effect } = runRead(body, await sign(body, privateKey), () =>
            keyResponse(jwk, { expired_at: 1_700_000_100 })
        );

        await expect(failureReason(effect)).resolves.toBe("unverified");
    });

    it("rejects a request with no signature header", async () => {
        const { effect } = runRead(transactions("SYNC_UPDATES_AVAILABLE"), null, () => Response.json({}));

        await expect(failureReason(effect.pipe(Effect.provide(NO_HTTP)))).resolves.toBe("unverified");
    });

    it("keeps a verification key outage retryable", async () => {
        const { privateKey } = await makeKey();
        const body = transactions("SYNC_UPDATES_AVAILABLE");
        const { effect } = runRead(body, await sign(body, privateKey), () =>
            Response.json(
                { error_code: "INTERNAL_SERVER_ERROR", error_message: "boom", error_type: "API_ERROR" },
                { status: 500 }
            )
        );

        await expect(failureReason(effect)).resolves.toBe("transport");
    });

    it("caches the verification key per client", async () => {
        const { jwk, privateKey } = await makeKey();
        const body = transactions("SYNC_UPDATES_AVAILABLE");
        const token = await sign(body, privateKey);
        const service = client();
        const http = stubHttp(() => keyResponse(jwk));
        const headers = new Headers({ "Plaid-Verification": token });

        await Effect.runPromise(service.readWebhook(body, headers).pipe(Effect.provide(http.layer)));
        await Effect.runPromise(service.readWebhook(body, headers).pipe(Effect.provide(http.layer)));

        expect(http.requests.filter(({ url }) => url.endsWith("/webhook_verification_key/get"))).toHaveLength(1);
    });
});
