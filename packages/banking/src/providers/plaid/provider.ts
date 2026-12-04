import * as Clock from "effect/Clock";
import * as Config from "effect/Config";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";

import { BankingError, secret } from "../../provider";
import type {
    BankAccountRef,
    BankingClient,
    BankingProvider,
    FinishLinkRequest,
    Institution,
    LinkRequest,
} from "../../provider";
import type {
    PlaidConfig,
    PlaidEnvironment,
    PlaidItem,
    PlaidItemStatus,
    PlaidRequestBody,
    PlaidWebhookKey,
} from "./api";
import {
    itemStatus,
    PlaidAccounts,
    PlaidExchange,
    PlaidInstitutionResponse,
    PlaidInstitutions,
    PlaidItemResponse,
    PlaidLinkToken,
    PlaidSync,
    plaidCall,
} from "./api";
import { toBankAccount, toBankTransactions } from "./transform";
import { readPlaidWebhook } from "./webhook";

const DEFAULT_ANDROID_PACKAGE = "com.tryoutlayr.app";
const SYNC_PAGE_SIZE = 500;
const INSTITUTION_PAGE_SIZE = 500;
const INSTITUTION_PAGE_GAP = Duration.seconds(2);
const MUTATION_DURING_PAGINATION = "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION";

interface PlaidClientConfig extends PlaidConfig {
    readonly androidPackage: string;
    readonly redirectUri: Option.Option<string>;
    readonly webhookUrl: string;
}

const failure = (operation: string, reason: BankingError["reason"]) =>
    new BankingError({ operation, provider: "plaid", reason });

const optionalString = (name: string) =>
    Config.String(name).pipe(Config.option, Config.map(Option.filter((value) => value !== "")));

const LINK_LANGUAGES = ["de", "es", "fr", "it", "nl", "pt"] as const;
type LinkLanguage = (typeof LINK_LANGUAGES)[number] | "en";

const linkLanguage = (tag: string): LinkLanguage => {
    const primary = tag.split("-")[0]?.toLowerCase() ?? "";
    return LINK_LANGUAGES.find((language) => language === primary) ?? "en";
};

const platformBody = (
    platform: LinkRequest["platform"],
    redirectUri: Option.Option<string>,
    androidPackage: string
) => {
    if (platform === "android") {
        return { android_package_name: androidPackage };
    }
    if (platform === "ios") {
        return Option.match(redirectUri, {
            onNone: () => ({}),
            onSome: (uri) => ({ redirect_uri: uri }),
        });
    }
    return {};
};

const readAccount = Effect.fn("PlaidBanking.readAccount")(function* readAccount({
    config,
    operation,
    ref,
}: {
    config: PlaidConfig;
    operation: string;
    ref: BankAccountRef;
}) {
    const { grant, id } = ref;
    if (grant === null) {
        return yield* failure(operation, "rejected");
    }
    const response = yield* plaidCall(config, PlaidAccounts, operation, "/accounts/get", {
        access_token: grant,
        options: { account_ids: [id] },
    });
    const raw = response.accounts.find((candidate) => candidate.account_id === id);
    if (raw === undefined) {
        return yield* failure(operation, "disconnected");
    }
    const institution = yield* institutionName(config, response.item, operation);
    const nowMs = yield* Clock.currentTimeMillis;
    const stamped = raw.balances.last_updated_datetime;
    const balanceAsOf =
        stamped === null || stamped === undefined
            ? yield* untimedBalanceAsOf(config, grant, operation, nowMs)
            : Option.none<number>();
    return toBankAccount(raw, {
        balanceAsOf,
        connection: response.item.item_id,
        institution,
        status: itemStatus(response.item.error),
    });
});

const makeClient = (config: PlaidClientConfig): BankingClient => {
    const keys = new Map<string, PlaidWebhookKey>();
    return {
        account: (ref) => readAccount({ config, operation: "account", ref }),
        createHolder: ({ id }) => Effect.succeed(id),
        disconnect: Effect.fn("PlaidBanking.disconnect")(function* disconnect({ grant }: BankAccountRef) {
            if (grant === null) {
                return yield* failure("disconnect", "rejected");
            }
            yield* plaidCall(config, Schema.Unknown, "disconnect", "/item/remove", { access_token: grant });
        }),
        finishLink: Effect.fn("PlaidBanking.finishLink")(function* finishLink({
            completion,
            repair,
        }: FinishLinkRequest) {
            if (repair !== null) {
                if (repair.grant === null) {
                    return yield* failure("finishLink", "rejected");
                }
                return { accounts: yield* linkedAccounts(config, repair.grant), grant: repair.grant };
            }
            if (completion === null) {
                return yield* failure("finishLink", "rejected");
            }
            const exchange = yield* plaidCall(config, PlaidExchange, "finishLink", "/item/public_token/exchange", {
                public_token: completion,
            });
            const accounts = yield* linkedAccounts(config, exchange.access_token).pipe(
                Effect.catchCause((cause) =>
                    Effect.gen(function* removeOrphanItem() {
                        // The exchange already billed an Item; removing it keeps a failed link from leaving one behind.
                        yield* plaidCall(config, Schema.Unknown, "finishLink", "/item/remove", {
                            access_token: exchange.access_token,
                        }).pipe(
                            Effect.retry({
                                schedule: Schedule.exponential(Duration.millis(200)),
                                times: 3,
                                while: (error: BankingError) =>
                                    error.reason === "transport" || error.reason === "rateLimited",
                            }),
                            Effect.catchCause(() => Effect.void)
                        );
                        return yield* Effect.failCause(cause);
                    })
                )
            );
            return { accounts, grant: exchange.access_token };
        }),
        forgetUser: () => Effect.void,
        institutions: Effect.fn("PlaidBanking.institutions")(function* institutions() {
            const collected: Institution[] = [];
            const seen = new Set<string>();
            let offset = 0;
            for (;;) {
                const page = yield* institutionsPage(config, offset);
                if (page.institutions.length === 0) {
                    break;
                }
                const before = seen.size;
                for (const raw of page.institutions) {
                    if (seen.has(raw.institution_id)) {
                        continue;
                    }
                    seen.add(raw.institution_id);
                    collected.push({
                        catchAll: false,
                        country: "US",
                        id: raw.institution_id,
                        logo: raw.logo ? `data:image/png;base64,${raw.logo}` : null,
                        name: raw.name,
                    });
                }
                if (seen.size === before) {
                    return yield* failure("institutions", "transport");
                }
                offset += page.institutions.length;
                if (offset >= page.total) {
                    break;
                }
                // INSTITUTIONS_GET_LIMIT trips after about ten back-to-back pages.
                yield* Effect.sleep(INSTITUTION_PAGE_GAP);
            }
            return collected;
        }),
        readWebhook: Effect.fn("PlaidBanking.readWebhook")(function* readWebhook(body: string, headers: Headers) {
            const nowMs = yield* Clock.currentTimeMillis;
            return yield* readPlaidWebhook(config, keys, body, headers, nowMs);
        }),
        refreshBalance: (ref) =>
            readAccount({ config, operation: "refreshBalance", ref }).pipe(Effect.map(Option.some)),
        startLink: Effect.fn("PlaidBanking.startLink")(function* startLink({
            holder,
            institution,
            language: tag,
            platform,
            repair,
        }: LinkRequest) {
            if (institution.country !== "US") {
                return yield* failure("startLink", "rejected");
            }
            const language = linkLanguage(tag);
            const body: PlaidRequestBody = {
                client_name: "Outlayr",
                country_codes: ["US"],
                language,
                user: { client_user_id: holder },
                webhook: config.webhookUrl,
                ...platformBody(platform, config.redirectUri, config.androidPackage),
            };
            // Plaid skips a customization whose language differs from `language`, so each language has its own
            // dashboard copy of `default`.
            if (language !== "en") {
                body.link_customization_name = `default_${language}`;
            }
            if (repair === null) {
                body.products = ["transactions"];
                body.transactions = { days_requested: 730 };
            } else if (repair.grant === null) {
                return yield* failure("startLink", "rejected");
            } else {
                body.access_token = repair.grant;
            }
            if (repair === null && !institution.catchAll) {
                const routing = yield* institutionRoute(config, institution.id).pipe(
                    Effect.catchCause(() => Effect.succeed(null))
                );
                if (routing !== null) {
                    body.institution_data = { routing_number: routing };
                }
            }
            const link = yield* plaidCall(config, PlaidLinkToken, "startLink", "/link/token/create", body);
            return { clientSecret: link.link_token, id: link.link_token, kind: "sdk" as const };
        }),
        transactions: Effect.fn("PlaidBanking.transactions")(function* transactions(
            { grant, id }: BankAccountRef,
            cursor: Option.Option<string>
        ) {
            if (grant === null) {
                return yield* failure("transactions", "rejected");
            }
            const nowMs = yield* Clock.currentTimeMillis;
            // Only the refresh timestamp comes from here: the first sync is what makes Plaid report updates, so a
            // failed or empty item read must not skip it.
            const refreshedAt = yield* plaidCall(config, PlaidItemResponse, "transactions", "/item/get", {
                access_token: grant,
            }).pipe(
                Effect.map(({ status }) => refreshedAtOf(status)),
                Effect.catchCause(() => Effect.succeed(Option.none<number>()))
            );
            for (let attempt = 0; ; attempt += 1) {
                const pages: PlaidSync[] = [];
                let pageCursor = Option.getOrUndefined(cursor);
                let restarted = false;
                for (;;) {
                    const syncBody: PlaidRequestBody = {
                        access_token: grant,
                        count: SYNC_PAGE_SIZE,
                        options: { account_id: id },
                    };
                    if (pageCursor !== undefined) {
                        syncBody.cursor = pageCursor;
                    }
                    const page = yield* plaidCall(
                        config,
                        PlaidSync,
                        "transactions",
                        "/transactions/sync",
                        syncBody
                    ).pipe(
                        Effect.map(Option.some),
                        Effect.catchIf(
                            (error: BankingError) => error.cause === MUTATION_DURING_PAGINATION && attempt < 2,
                            () => Effect.succeed(Option.none())
                        )
                    );
                    if (Option.isNone(page)) {
                        restarted = true;
                        break;
                    }
                    if (pages.length === 0 && page.value.next_cursor === "") {
                        return { cursor, historyComplete: false, refreshedAt: Option.none<number>(), transactions: [] };
                    }
                    pages.push(page.value);
                    if (!page.value.has_more) {
                        break;
                    }
                    pageCursor = page.value.next_cursor;
                }
                if (restarted) {
                    continue;
                }
                const merged: PlaidSync = {
                    added: pages.flatMap((page) => page.added),
                    has_more: false,
                    modified: pages.flatMap((page) => page.modified),
                    next_cursor: pages.at(-1)?.next_cursor ?? "",
                    removed: pages.flatMap((page) => page.removed),
                };
                return {
                    cursor: Option.some(merged.next_cursor),
                    // The initial sync returns about 30 days; only the historical run that follows is the whole past.
                    historyComplete: pages.some(
                        ({ transactions_update_status }) => transactions_update_status === "HISTORICAL_UPDATE_COMPLETE"
                    ),
                    refreshedAt,
                    transactions: toBankTransactions(merged, id, nowMs),
                };
            }
        }),
    };
};

const institutionRoute = (config: PlaidConfig, institutionId: string) =>
    plaidCall(config, PlaidInstitutionResponse, "startLink", "/institutions/get_by_id", {
        country_codes: ["US"],
        institution_id: institutionId,
        options: { include_optional_metadata: false },
    }).pipe(Effect.map(({ institution }) => institution.routing_numbers?.[0] ?? null));

const institutionName = (config: PlaidConfig, item: PlaidItem, operation: string) => {
    if (item.institution_name !== null && item.institution_name !== undefined && item.institution_name !== "") {
        return Effect.succeed(item.institution_name);
    }
    if (item.institution_id === null || item.institution_id === undefined) {
        return Effect.succeed("Bank");
    }
    return plaidCall(config, PlaidInstitutionResponse, operation, "/institutions/get_by_id", {
        country_codes: ["US"],
        institution_id: item.institution_id,
        options: { include_optional_metadata: false },
    }).pipe(
        Effect.map(({ institution }) => institution.name || "Bank"),
        Effect.catchCause(() => Effect.succeed("Bank"))
    );
};

const linkedAccounts = Effect.fn("PlaidBanking.linkedAccounts")(function* linkedAccounts(
    config: PlaidConfig,
    accessToken: string
) {
    const response = yield* plaidCall(config, PlaidAccounts, "finishLink", "/accounts/get", {
        access_token: accessToken,
    });
    const institution = yield* institutionName(config, response.item, "finishLink");
    const nowMs = yield* Clock.currentTimeMillis;
    const status = itemStatus(response.item.error);
    const untimed = response.accounts.some((raw) => {
        const stamped = raw.balances.last_updated_datetime;
        return stamped === null || stamped === undefined;
    });
    const balanceAsOf = untimed ? yield* untimedBalanceAsOf(config, accessToken, "finishLink", nowMs) : Option.none();
    return response.accounts.map((raw) =>
        toBankAccount(raw, { balanceAsOf, connection: response.item.item_id, institution, status })
    );
});

const refreshedAtOf = (status: PlaidItemStatus | null | undefined) => {
    const updated = status?.transactions?.last_successful_update;
    if (updated === null || updated === undefined) {
        return Option.none<number>();
    }
    const parsed = Date.parse(updated);
    return Number.isFinite(parsed) ? Option.some(parsed) : Option.none<number>();
};

// /item/get is free, so an unstamped balance gets the Item's last transactions update instead of the read time.
// `none` means the read failed, so the balance has no date and must not replace a stored one.
const untimedBalanceAsOf = (config: PlaidConfig, grant: string, operation: string, nowMs: number) =>
    plaidCall(config, PlaidItemResponse, operation, "/item/get", { access_token: grant }).pipe(
        Effect.map(({ status }) => Option.some(Option.getOrElse(refreshedAtOf(status), () => nowMs))),
        Effect.catchCause(() => Effect.succeed(Option.none<number>()))
    );

const institutionsPage = Effect.fn("PlaidBanking.institutionsPage")(function* institutionsPage(
    config: PlaidConfig,
    offset: number
) {
    for (let retry = 0; ; retry += 1) {
        const result = yield* plaidCall(config, PlaidInstitutions, "institutions", "/institutions/get", {
            count: INSTITUTION_PAGE_SIZE,
            country_codes: ["US"],
            offset,
            options: { include_optional_metadata: true, products: ["transactions"] },
        }).pipe(
            Effect.map(Option.some),
            Effect.catchIf(
                (error: BankingError) => error.reason === "rateLimited" && retry < 5,
                () => Effect.succeed(Option.none())
            )
        );
        if (Option.isSome(result)) {
            return result.value;
        }
        yield* Effect.sleep(Duration.seconds(10 * (retry + 1)));
    }
});

export const plaid: BankingProvider = {
    connect: Config.all({
        androidPackage: optionalString("PLAID_ANDROID_PACKAGE"),
        clientId: secret("PLAID_CLIENT_ID"),
        // No default: sandbox answers production tokens with INVALID_ACCESS_TOKEN, which reads as a deleted Item.
        environment: Config.String("PLAID_ENV").pipe(
            Config.option,
            Config.map(
                Option.filter((value): value is PlaidEnvironment => value === "sandbox" || value === "production")
            )
        ),
        redirectUri: optionalString("PLAID_REDIRECT_URI"),
        secret: secret("PLAID_SECRET"),
        siteUrl: Config.String("CONVEX_SITE_URL").pipe(
            Config.option,
            Config.map(Option.filter((value) => value !== ""))
        ),
    }).pipe(
        Config.map(({ androidPackage, clientId, environment, redirectUri, secret: plaidSecret, siteUrl }) => {
            if (
                Option.isNone(clientId) ||
                Option.isNone(environment) ||
                Option.isNone(plaidSecret) ||
                Option.isNone(siteUrl)
            ) {
                return Option.none();
            }
            return Option.some(
                makeClient({
                    androidPackage: Option.getOrElse(androidPackage, () => DEFAULT_ANDROID_PACKAGE),
                    clientId: clientId.value,
                    environment: environment.value,
                    redirectUri,
                    secret: plaidSecret.value,
                    webhookUrl: `${siteUrl.value.replace(/\/+$/, "")}/banking/plaid`,
                })
            );
        })
    ),
};
