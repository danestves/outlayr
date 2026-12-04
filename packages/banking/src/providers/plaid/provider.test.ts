import * as ConfigProvider from "effect/ConfigProvider";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as TestClock from "effect/testing/TestClock";
import { describe, expect, it } from "vite-plus/test";

import type { BankingClient, BankingError } from "../../provider";
import { plaid } from "./provider";

const SECRET = "plaid-secret-value";
const GRANT = "access-token-value";
const ENV = {
    CONVEX_SITE_URL: "https://example.convex.site",
    PLAID_CLIENT_ID: "client-id-value",
    PLAID_ENV: "sandbox",
    PLAID_SECRET: SECRET,
};

const client = (env: Record<string, string> = ENV): BankingClient =>
    Option.getOrThrow(
        Effect.runSync(
            plaid.connect.pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env })))
        )
    );

const configured = (env: Record<string, string>) =>
    Effect.runSync(
        plaid.connect.pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env })))
    );

const failureOf = async (effect: Effect.Effect<unknown, BankingError>) => {
    const exit = await Effect.runPromiseExit(effect);
    if (Exit.isSuccess(exit)) {
        throw new Error("Expected a failure");
    }
    const reason = exit.cause.reasons.find((candidate) => candidate._tag === "Fail");
    if (reason === undefined || reason._tag !== "Fail") {
        throw new Error("Expected a typed failure");
    }
    return reason.error;
};

const failureReason = async (effect: Effect.Effect<unknown, BankingError>) => (await failureOf(effect)).reason;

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

const item = { institution_id: "ins_1", institution_name: "Test Bank", item_id: "item_1" };

const account = (overrides: Record<string, unknown> = {}) => ({
    account_id: "acc_1",
    balances: {
        current: 1234.56,
        iso_currency_code: "USD",
        last_updated_datetime: "2026-12-01T10:00:00Z",
    },
    mask: "0000",
    name: "Checking",
    type: "depository",
    ...overrides,
});

const accountsResponse = (accounts = [account()]) => Response.json({ accounts, item });

const itemResponse = (lastSuccessfulUpdate: string | null = null) =>
    Response.json({ item, status: { transactions: { last_successful_update: lastSuccessfulUpdate } } });

const plaidError = (error_type: string, error_code: string, status: number) =>
    Response.json({ error_code, error_message: "boom", error_type, request_id: "req_1" }, { status });

describe("errors", () => {
    it("asks for a relink when the bank sign-in expired", async () => {
        const http = stubHttp(() => plaidError("ITEM_ERROR", "ITEM_LOGIN_REQUIRED", 400));

        const error = await failureOf(client().account({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)));

        expect(error.reason).toBe("relink");
        expect(error.status).toBe(400);
    });

    it("treats a removed item as disconnected", async () => {
        const http = stubHttp(() => plaidError("ITEM_ERROR", "ITEM_NOT_FOUND", 400));

        await expect(
            failureReason(client().disconnect({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)))
        ).resolves.toBe("disconnected");
    });

    it("recognizes Plaid's rate limit error type", async () => {
        const http = stubHttp(() => plaidError("RATE_LIMIT_EXCEEDED", "RATE_LIMIT", 400));

        await expect(
            failureReason(client().account({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)))
        ).resolves.toBe("rateLimited");
    });

    it("maps a server failure to transport with the status attached", async () => {
        const http = stubHttp(() => plaidError("API_ERROR", "INTERNAL_SERVER_ERROR", 500));

        const error = await failureOf(client().account({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)));

        expect(error.reason).toBe("transport");
        expect(error.status).toBe(500);
    });

    it("keeps the access token and secret out of a failed response", async () => {
        const http = stubHttp(() => plaidError("API_ERROR", "INTERNAL_SERVER_ERROR", 500));

        const error = await failureOf(client().account({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)));

        const serialized = `${JSON.stringify(error)}${String(error.cause)}`;
        expect(serialized).not.toContain(GRANT);
        expect(serialized).not.toContain(SECRET);
    });

    it("keeps the access token out of a decode failure", async () => {
        const http = stubHttp(() => Response.json({ accounts: [{}], item }));

        const error = await failureOf(client().account({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)));

        expect(error.reason).toBe("transport");
        expect(`${JSON.stringify(error)}${String(error.cause)}`).not.toContain(GRANT);
    });

    it("treats an account deselected in update mode as disconnected", async () => {
        const http = stubHttp(() => plaidError("INVALID_INPUT", "INVALID_ACCOUNT_ID", 400));

        await expect(
            failureReason(client().account({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)))
        ).resolves.toBe("disconnected");
    });

    it("maps the item's login error even though the accounts call succeeds", async () => {
        const cases = [
            { code: "ITEM_LOGIN_REQUIRED", status: "relink" },
            { code: "INVALID_ACCESS_TOKEN", status: "disconnected" },
        ] as const;
        for (const { code, status } of cases) {
            const http = stubHttp(() =>
                Response.json({ accounts: [account()], item: { ...item, error: { error_code: code } } })
            );

            const mapped = await Effect.runPromise(
                client().account({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer))
            );

            expect(mapped.status).toBe(status);
        }
    });
});

describe("config", () => {
    it("stays unconfigured without a valid PLAID_ENV, so production tokens never reach sandbox", () => {
        const withoutEnvironment = {
            CONVEX_SITE_URL: ENV.CONVEX_SITE_URL,
            PLAID_CLIENT_ID: ENV.PLAID_CLIENT_ID,
            PLAID_SECRET: SECRET,
        };

        expect(Option.isNone(configured(withoutEnvironment))).toBeTruthy();
        expect(Option.isNone(configured({ ...withoutEnvironment, PLAID_ENV: "staging" }))).toBeTruthy();
        expect(Option.isSome(configured({ ...withoutEnvironment, PLAID_ENV: "production" }))).toBeTruthy();
    });
});

describe("startLink", () => {
    const request = (body: string) => JSON.parse(body) as Record<string, unknown>;

    it("returns the redirect URI on iOS when one is configured", async () => {
        const http = stubHttp(() => Response.json({ link_token: "link_1" }));

        const session = await Effect.runPromise(
            client({ ...ENV, PLAID_REDIRECT_URI: "https://app.example/plaid" })
                .startLink({
                    balances: true,
                    holder: "user-1",
                    language: "en",
                    institution: { catchAll: true, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    platform: "ios",
                    repair: null,
                })
                .pipe(Effect.provide(http.layer))
        );

        expect(session).toStrictEqual({ clientSecret: "link_1", id: "link_1", kind: "sdk" });
        expect(request(http.requests[0]?.body ?? "{}").redirect_uri).toBe("https://app.example/plaid");
    });

    it("returns the Android package and no redirect URI on Android", async () => {
        const http = stubHttp(() => Response.json({ link_token: "link_1" }));

        await Effect.runPromise(
            client()
                .startLink({
                    balances: true,
                    holder: "user-1",
                    language: "en",
                    institution: { catchAll: true, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    platform: "android",
                    repair: null,
                })
                .pipe(Effect.provide(http.layer))
        );

        const body = request(http.requests[0]?.body ?? "{}");
        expect(body.android_package_name).toBe("com.tryoutlayr.app");
        expect(body.redirect_uri).toBeUndefined();
    });

    it("sends neither platform field on web", async () => {
        const http = stubHttp(() => Response.json({ link_token: "link_1" }));

        await Effect.runPromise(
            client()
                .startLink({
                    balances: true,
                    holder: "user-1",
                    language: "en",
                    institution: { catchAll: true, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    platform: "web",
                    repair: null,
                })
                .pipe(Effect.provide(http.layer))
        );

        const body = request(http.requests[0]?.body ?? "{}");
        expect(body.android_package_name).toBeUndefined();
        expect(body.redirect_uri).toBeUndefined();
    });

    it("opens Link in the requested language with its customization", async () => {
        const http = stubHttp(() => Response.json({ link_token: "link_1" }));

        await Effect.runPromise(
            client()
                .startLink({
                    balances: true,
                    holder: "user-1",
                    institution: { catchAll: true, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    language: "es-ES",
                    platform: "web",
                    repair: null,
                })
                .pipe(Effect.provide(http.layer))
        );

        const body = request(http.requests[0]?.body ?? "{}");
        expect(body.language).toBe("es");
        expect(body.link_customization_name).toBe("default_es");
    });

    it("falls back to English for a language Plaid does not have", async () => {
        const http = stubHttp(() => Response.json({ link_token: "link_1" }));

        await Effect.runPromise(
            client()
                .startLink({
                    balances: true,
                    holder: "user-1",
                    institution: { catchAll: true, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    language: "ja",
                    platform: "web",
                    repair: null,
                })
                .pipe(Effect.provide(http.layer))
        );

        const body = request(http.requests[0]?.body ?? "{}");
        expect(body.language).toBe("en");
        expect(body.link_customization_name).toBeUndefined();
    });

    it("starts update mode with the access token and without products", async () => {
        const http = stubHttp(() => Response.json({ link_token: "link_1" }));

        await Effect.runPromise(
            client()
                .startLink({
                    balances: true,
                    holder: "user-1",
                    language: "en",
                    institution: { catchAll: true, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    platform: "web",
                    repair: { grant: GRANT, id: "acc_1" },
                })
                .pipe(Effect.provide(http.layer))
        );

        const body = request(http.requests[0]?.body ?? "{}");
        expect(body.access_token).toBe(GRANT);
        expect(body.products).toBeUndefined();
        expect(body.transactions).toBeUndefined();
    });

    it("refuses a repair without an access token before calling Plaid", async () => {
        const http = stubHttp(() => Response.json({}));

        await expect(
            failureReason(
                client()
                    .startLink({
                        balances: true,
                        holder: "user-1",
                        language: "en",
                        institution: { catchAll: true, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                        platform: "web",
                        repair: { grant: null, id: "acc_1" },
                    })
                    .pipe(Effect.provide(http.layer))
            )
        ).resolves.toBe("rejected");
        expect(http.requests).toHaveLength(0);
    });

    it("highlights the picked bank with its routing number", async () => {
        const http = stubHttp(({ url }) => {
            if (url.endsWith("/institutions/get_by_id")) {
                return Response.json({
                    institution: { institution_id: "ins_1", name: "Test Bank", routing_numbers: ["011000015"] },
                });
            }
            return Response.json({ link_token: "link_1" });
        });

        await Effect.runPromise(
            client()
                .startLink({
                    balances: true,
                    holder: "user-1",
                    language: "en",
                    institution: { catchAll: false, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    platform: "web",
                    repair: null,
                })
                .pipe(Effect.provide(http.layer))
        );

        const link = http.requests.find(({ url }) => url.endsWith("/link/token/create"));
        expect(request(link?.body ?? "{}").institution_data).toStrictEqual({ routing_number: "011000015" });
    });

    it("still starts the link when the institution lookup fails", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/institutions/get_by_id")
                ? plaidError("INSTITUTION_ERROR", "INSTITUTION_NOT_FOUND", 400)
                : Response.json({ link_token: "link_1" })
        );

        await Effect.runPromise(
            client()
                .startLink({
                    balances: true,
                    holder: "user-1",
                    language: "en",
                    institution: { catchAll: false, country: "US", id: "ins_1", logo: null, name: "Test Bank" },
                    platform: "web",
                    repair: null,
                })
                .pipe(Effect.provide(http.layer))
        );

        const link = http.requests.find(({ url }) => url.endsWith("/link/token/create"));
        expect(request(link?.body ?? "{}").institution_data).toBeUndefined();
    });
});

describe("finishLink", () => {
    it("exchanges the public token and returns the access token with the accounts", async () => {
        const http = stubHttp(({ url }) => {
            if (url.endsWith("/item/public_token/exchange")) {
                return Response.json({ access_token: GRANT, item_id: "item_1" });
            }
            return accountsResponse();
        });

        const linked = await Effect.runPromise(
            client()
                .finishLink({ completion: "public-1", holder: "user-1", repair: null, sessionId: "link_1" })
                .pipe(Effect.provide(http.layer))
        );

        expect(linked.grant).toBe(GRANT);
        expect(linked.accounts).toHaveLength(1);
        expect(linked.accounts[0]?.connection).toBe("item_1");
        expect(linked.accounts[0]?.institution).toBe("Test Bank");
    });

    it("removes a just-exchanged item when reading its accounts fails", async () => {
        const http = stubHttp(({ url }) => {
            if (url.endsWith("/item/public_token/exchange")) {
                return Response.json({ access_token: GRANT, item_id: "item_1" });
            }
            if (url.endsWith("/item/remove")) {
                return Response.json({ removed: true });
            }
            return plaidError("API_ERROR", "INTERNAL_SERVER_ERROR", 500);
        });

        await expect(
            failureReason(
                client()
                    .finishLink({ completion: "public-1", holder: "user-1", repair: null, sessionId: "link_1" })
                    .pipe(Effect.provide(http.layer))
            )
        ).resolves.toBe("transport");
        expect(http.requests.at(-1)?.url).toMatch(/\/item\/remove$/);
    });

    it("keeps the same token when repairing instead of exchanging", async () => {
        const http = stubHttp(() => accountsResponse());

        const linked = await Effect.runPromise(
            client()
                .finishLink({
                    completion: null,
                    holder: "user-1",
                    repair: { grant: GRANT, id: "acc_1" },
                    sessionId: "link_1",
                })
                .pipe(Effect.provide(http.layer))
        );

        expect(linked.grant).toBe(GRANT);
        expect(http.requests.some(({ url }) => url.endsWith("/item/public_token/exchange"))).toBeFalsy();
    });

    it("rejects a new link with no public token", async () => {
        const http = stubHttp(() => Response.json({}));

        await expect(
            failureReason(
                client()
                    .finishLink({ completion: null, holder: "user-1", repair: null, sessionId: "link_1" })
                    .pipe(Effect.provide(http.layer))
            )
        ).resolves.toBe("rejected");
        expect(http.requests).toHaveLength(0);
    });
});

describe("disconnect", () => {
    it("removes the item with the account's grant", async () => {
        const http = stubHttp(() => Response.json({ removed: true }));

        await Effect.runPromise(client().disconnect({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer)));

        expect(http.requests[0]?.url).toMatch(/\/item\/remove$/);
        expect(JSON.parse(http.requests[0]?.body ?? "{}").access_token).toBe(GRANT);
    });

    it("rejects an account with no grant", async () => {
        const http = stubHttp(() => Response.json({}));

        await expect(
            failureReason(client().disconnect({ grant: null, id: "acc_1" }).pipe(Effect.provide(http.layer)))
        ).resolves.toBe("rejected");
        expect(http.requests).toHaveLength(0);
    });
});

describe("refreshBalance", () => {
    it("reads the balance from /accounts/get instead of the paid balance product", async () => {
        const http = stubHttp(() => accountsResponse());

        const refreshed = await Effect.runPromise(
            client().refreshBalance({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer))
        );

        expect(refreshed.pipe(Option.getOrThrow).balance).toStrictEqual({
            asOf: expect.any(Number),
            currency: "USD",
            currentMinor: 123_456,
        });
        expect(http.requests.map(({ url }) => url)).toStrictEqual(["https://sandbox.plaid.com/accounts/get"]);
        expect(JSON.parse(http.requests[0]?.body ?? "{}").options).toStrictEqual({ account_ids: ["acc_1"] });
    });

    it("stamps an unstamped balance with the item's last transactions update", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get")
                ? itemResponse("2026-12-02T10:00:00Z")
                : accountsResponse([account({ balances: { current: 1234.56, iso_currency_code: "USD" } })])
        );

        const refreshed = await Effect.runPromise(
            client().refreshBalance({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer))
        );

        expect(refreshed.pipe(Option.getOrThrow).balance?.asOf).toBe(Date.parse("2026-12-02T10:00:00Z"));
        expect(http.requests.map(({ url }) => url)).toStrictEqual([
            "https://sandbox.plaid.com/accounts/get",
            "https://sandbox.plaid.com/item/get",
        ]);
    });

    it("produces no balance when the item lookup fails, so the stored snapshot stays", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get")
                ? plaidError("API_ERROR", "INTERNAL_SERVER_ERROR", 500)
                : accountsResponse([account({ balances: { current: 1234.56, iso_currency_code: "USD" } })])
        );

        const refreshed = await Effect.runPromise(
            client().refreshBalance({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer))
        );

        expect(refreshed.pipe(Option.getOrThrow).balance).toBeNull();
    });

    it("dates an untimed balance by this read while the item has no update yet", async () => {
        const before = Date.now();
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get")
                ? itemResponse()
                : accountsResponse([account({ balances: { current: 1234.56, iso_currency_code: "USD" } })])
        );

        const refreshed = await Effect.runPromise(
            client().refreshBalance({ grant: GRANT, id: "acc_1" }).pipe(Effect.provide(http.layer))
        );

        const { balance } = refreshed.pipe(Option.getOrThrow);
        expect(balance?.asOf).toBeGreaterThanOrEqual(before);
        expect(balance?.asOf).toBeLessThanOrEqual(Date.now());
    });
});

describe("transactions", () => {
    const pending = (overrides: Record<string, unknown> = {}) => ({
        account_id: "acc_1",
        amount: 12.34,
        date: "2026-12-01",
        iso_currency_code: "USD",
        name: "Coffee",
        pending: true,
        transaction_id: "tx_pending",
        ...overrides,
    });

    const syncPage = (overrides: Record<string, unknown> = {}) =>
        Response.json({
            added: [],
            has_more: false,
            modified: [],
            next_cursor: "cursor_2",
            removed: [],
            ...overrides,
        });

    it("reports when the item last synced transactions", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get") ? itemResponse("2026-12-02T10:00:00Z") : syncPage()
        );

        const page = await Effect.runPromise(
            client().transactions({ grant: GRANT, id: "acc_1" }, Option.none()).pipe(Effect.provide(http.layer))
        );

        expect(Option.getOrNull(page.refreshedAt)).toBe(Date.parse("2026-12-02T10:00:00Z"));
        expect(page.cursor).toStrictEqual(Option.some("cursor_2"));
    });

    it("reports the history complete only once Plaid finishes the historical update", async () => {
        const statuses = [
            { complete: false, status: "INITIAL_UPDATE_COMPLETE" },
            { complete: true, status: "HISTORICAL_UPDATE_COMPLETE" },
        ] as const;
        for (const { complete, status } of statuses) {
            const http = stubHttp(({ url }) =>
                url.endsWith("/item/get") ? itemResponse() : syncPage({ transactions_update_status: status })
            );

            const page = await Effect.runPromise(
                client().transactions({ grant: GRANT, id: "acc_1" }, Option.none()).pipe(Effect.provide(http.layer))
            );

            expect(page.historyComplete).toBe(complete);
        }
    });

    it("keeps the cursor when Plaid has no data ready yet", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get") ? itemResponse() : syncPage({ next_cursor: "" })
        );

        const page = await Effect.runPromise(
            client()
                .transactions({ grant: GRANT, id: "acc_1" }, Option.some("cursor_1"))
                .pipe(Effect.provide(http.layer))
        );

        expect(page).toStrictEqual({
            cursor: Option.some("cursor_1"),
            historyComplete: false,
            refreshedAt: Option.none(),
            transactions: [],
        });
    });

    it("still syncs when the item read fails", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get")
                ? plaidError("API_ERROR", "INTERNAL_SERVER_ERROR", 500)
                : syncPage({ added: [pending({ pending: false })] })
        );

        const page = await Effect.runPromise(
            client().transactions({ grant: GRANT, id: "acc_1" }, Option.none()).pipe(Effect.provide(http.layer))
        );

        expect(page.transactions).toHaveLength(1);
        expect(Option.isNone(page.refreshedAt)).toBeTruthy();
        expect(http.requests.some(({ url }) => url.endsWith("/transactions/sync"))).toBeTruthy();
    });

    it("still syncs when the item reports no status", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get") ? Response.json({ item, status: null }) : syncPage()
        );

        const page = await Effect.runPromise(
            client().transactions({ grant: GRANT, id: "acc_1" }, Option.none()).pipe(Effect.provide(http.layer))
        );

        expect(page.transactions).toStrictEqual([]);
        expect(page.cursor).toStrictEqual(Option.some("cursor_2"));
        expect(Option.isNone(page.refreshedAt)).toBeTruthy();
    });

    it("restarts the page run when Plaid mutates during pagination", async () => {
        let syncs = 0;
        const http = stubHttp(({ url }) => {
            if (url.endsWith("/item/get")) {
                return itemResponse();
            }
            syncs += 1;
            return syncs === 1
                ? plaidError("TRANSACTIONS_ERROR", "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION", 400)
                : syncPage({
                      added: [
                          pending({
                              pending: false,
                              pending_transaction_id: "tx_pending",
                              transaction_id: "tx_posted",
                          }),
                      ],
                  });
        });

        const page = await Effect.runPromise(
            client()
                .transactions({ grant: GRANT, id: "acc_1" }, Option.some("cursor_1"))
                .pipe(Effect.provide(http.layer))
        );

        expect(syncs).toBe(2);
        expect(page.transactions.map(({ id }) => id)).toStrictEqual(["tx_pending"]);
        expect(page.transactions[0]?.status).toBe("posted");
        const cursors = http.requests
            .filter(({ url }) => url.endsWith("/transactions/sync"))
            .map(({ body }) => JSON.parse(body).cursor);
        expect(cursors).toStrictEqual(["cursor_1", "cursor_1"]);
    });

    it("files a removed pending id as posted and an unclaimed removal as void", async () => {
        const http = stubHttp(({ url }) =>
            url.endsWith("/item/get")
                ? itemResponse()
                : syncPage({
                      added: [
                          pending({
                              pending: false,
                              pending_transaction_id: "tx_pending",
                              transaction_id: "tx_posted",
                          }),
                      ],
                      removed: [
                          { account_id: "acc_1", transaction_id: "tx_pending" },
                          { account_id: "acc_1", transaction_id: "tx_dropped" },
                      ],
                  })
        );

        const page = await Effect.runPromise(
            client().transactions({ grant: GRANT, id: "acc_1" }, Option.none()).pipe(Effect.provide(http.layer))
        );

        expect(page.transactions).toHaveLength(2);
        const withoutVoid = page.transactions.find(({ status }) => status === "void");
        expect(withoutVoid).toMatchObject({
            amountMinor: 0,
            id: "tx_dropped",
            status: "void",
        });
        expect(page.transactions.find(({ id }) => id === "tx_pending")?.status).toBe("posted");
    });
});

// Paging waits between pages, so the clock is moved instead of slept through.
const institutionsOf = (layer: Layer.Layer<HttpClient.HttpClient>) =>
    Effect.gen(function* pageThrough() {
        const fiber = yield* Effect.forkChild(client().institutions());
        yield* TestClock.adjust(Duration.minutes(1));
        return yield* Fiber.join(fiber);
    }).pipe(Effect.provide(Layer.mergeAll(layer, TestClock.layer())));

describe("institutions", () => {
    it("pages by offset and prefixes base64 logos", async () => {
        const http = stubHttp(({ body }) => {
            const { offset } = JSON.parse(body);
            return offset === 0
                ? Response.json({
                      institutions: [
                          { institution_id: "ins_1", logo: "abc", name: "One" },
                          { institution_id: "ins_2", logo: null, name: "Two" },
                      ],
                      total: 3,
                  })
                : Response.json({
                      institutions: [{ institution_id: "ins_3", logo: null, name: "Three" }],
                      total: 3,
                  });
        });

        const list = await Effect.runPromise(institutionsOf(http.layer));

        expect(list.map(({ id }) => id)).toStrictEqual(["ins_1", "ins_2", "ins_3"]);
        expect(list[0]?.logo).toBe("data:image/png;base64,abc");
        expect(list[0]).toMatchObject({ catchAll: false, country: "US" });
        expect(
            http.requests
                .filter(({ url }) => url.endsWith("/institutions/get"))
                .map(({ body }) => JSON.parse(body).offset)
        ).toStrictEqual([0, 2]);
    });

    it("fails when a page repeats every id instead of looping forever", async () => {
        const http = stubHttp(() =>
            Response.json({
                institutions: [{ institution_id: "ins_1", logo: null, name: "One" }],
                total: 100,
            })
        );

        await expect(failureReason(institutionsOf(http.layer))).resolves.toBe("transport");
        expect(http.requests).toHaveLength(2);
    });
});
