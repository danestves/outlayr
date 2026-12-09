import { Ref } from "@confect/core";
import type { Document, QueryInitializer } from "@confect/server";
import type { PatchValue } from "@confect/server/DatabaseWriter";
import { Workpool } from "@convex-dev/workpool";
import type {
    BankingProviderName,
    BankAccount,
    BankAccountStatus,
    BankBalance,
    BankLinkIntent,
    Institution,
} from "@outlayr/banking/provider";
import { isPerson, toAccountKind } from "@outlayr/money/account-kind";
import { decimalsFor } from "@outlayr/money/currency";
import { entryRow } from "@outlayr/money/entry-row";
import { DAY_MS, fixedOffset, utcOffsetOf, zoneCalendar } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { containsTokens } from "@outlayr/money/match-card-account";
import { merchantKey } from "@outlayr/money/merchant-key";
import type { RateLookup } from "@outlayr/money/rates";
import { roundMoney } from "@outlayr/money/round";
import { legColumns } from "@outlayr/money/transfer-row";
import * as Clock from "effect/Clock";
import * as Console from "effect/Console";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import { components } from "../convex/_generated/api";
import type { QueryCtx as ConvexQueryCtx } from "../convex/_generated/server";
import type { AccountsDoc, BankAccountsDoc, BankEntriesDoc, TransactionsDoc } from "./_generated/docs";
import type { Id } from "./_generated/id";
import refs from "./_generated/refs";
import type databaseSchema from "./_generated/schema";
import { FunctionImpl, GroupImpl } from "./_generated/server";
import {
    ActionCtx,
    DatabaseReader,
    DatabaseWriter,
    MutationCtx,
    MutationRunner,
    QueryCtx,
    QueryRunner,
    Scheduler,
} from "./_generated/services";
import accountsTable from "./_generated/tables/accounts";
import bankAccountsTable from "./_generated/tables/bankAccounts";
import bankEntriesTable from "./_generated/tables/bankEntries";
import bankHoldersTable from "./_generated/tables/bankHolders";
import bankInstitutionLogosTable from "./_generated/tables/bankInstitutionLogos";
import bankInstitutionsTable from "./_generated/tables/bankInstitutions";
import bankInstitutionSyncsTable from "./_generated/tables/bankInstitutionSyncs";
import categoriesTable from "./_generated/tables/categories";
import convertedPaymentsTable from "./_generated/tables/convertedPayments";
import installmentPlansTable from "./_generated/tables/installmentPlans";
import reviewPushTargetsTable from "./_generated/tables/reviewPushTargets";
import syncStateTable from "./_generated/tables/syncState";
import transactionAttachmentsTable from "./_generated/tables/transactionAttachments";
import transactionPhotosTable from "./_generated/tables/transactionPhotos";
import transactionsTable from "./_generated/tables/transactions";
import transactionSplitsTable from "./_generated/tables/transactionSplits";
import transactionTagsTable from "./_generated/tables/transactionTags";
import transfersTable from "./_generated/tables/transfers";
import { BANK_DEVICE_ID, configuredClients, isAlreadyDisconnected, toBankEntry } from "./banking";
import type { BankEntry } from "./banking";
import spec from "./banking.spec";
import { DECEMBER_NOTICE_AT_MS } from "./legal";
import { PURGE_BATCH } from "./lib/account";
import { optionalUserId, requireUserId } from "./lib/auth";
import { authUserById, sessionUser } from "./lib/authUser";
import { scheduleBudgetAlertCheck } from "./lib/budgetAlerts";
import { convexSiteUrl, revenueCatSecretKey } from "./lib/config";
import { dieAsConvexError } from "./lib/convexError";
import { outboundHttp } from "./lib/http";
import { scheduleCellRefresh } from "./lib/ledgerCells";
import { stateOf } from "./lib/mailState";
import { needsReview, needsReviewAlert } from "./lib/reviewPush";
import { refuseWhileDeleting, seqCounter } from "./lib/syncGuards";
import { emitEntriesFiled } from "./lib/webhookEvents";
import type { FiledEntry } from "./lib/webhookEvents";
import { fold, keyedLocalId, MEMORY_WINDOW } from "./mcpEntries";
import { setting, storedZone } from "./mcpLedger.impl";
import { hasBanking, storeSubscriber } from "./revenuecat";

type Entitled = Parameters<typeof hasBanking>[0];

const WRITE_CHUNK = 100;
const LAPSED_SCAN = 25;
// Stripe charges per successful balance refresh, so one account has at most one a day however often asked.
const BALANCE_REFRESH_MS = DAY_MS;
// Matches the action time limit, so a crashed pull blocks its account for one run at most.
const PULL_LEASE_MS = 10 * 60 * 1000;
const REVIEW_TARGET_PAGE = 20;
const LINK_SPAN_MS = 4 * DAY_MS;
const EXACT_SPAN_MS = 3 * DAY_MS;
const LINK_AMOUNT_EPSILON = 0.005;
// A card payment posts on both sides within a couple of days; the statement lag never reaches a week.
const CARD_PAYMENT_SPAN_MS = 3 * DAY_MS;
// Suggestions only look back far enough to cover a statement cycle; anything older is history.
const CARD_PAYMENT_WINDOW_MS = 45 * DAY_MS;
// A packed account still yields its suggestions: the 45-day window and this cut bound the read.
const CARD_PAYMENT_ROWS = 200;
const CARD_PAYMENT_BANKS = 20;
const CARD_PAYMENT_LIMIT = 20;
// A survey that cannot read every row it needs refuses every suggestion, so this bounds the damage one page can do.
const CARD_PAYMENT_READS = 300;
// A dependent row proves the entry was shaped after filing, and more than this many is not worth reading to know.
const DEPENDENT_ROWS = 4;
// Every paired leg, however old: a transfer the user moved may carry a leg posted well before the snapshot.
const TRANSFER_LEG_ROWS = 500;
// A page files 100 entries, so each may read only a few rows' link status before the index-read budget runs out.
const LINK_READS_PER_ENTRY = 8;
const SUBSCRIPTION_PRICE_BAND = { max: 2, min: 0.5 } as const;
const INSTITUTION_PAGE = 200;
const INSTITUTION_SEARCH_LIMIT = 50;
const REGION_ROWS = 20;
const POPULAR_ROWS = 8;
const CATCH_ALL_LIMIT = 20;
// Builds that omit `providers` predate Plaid, so they still see only Stripe.
const DEFAULT_PROVIDERS: readonly BankingProviderName[] = ["stripe"];
const SEARCH_MAX_LENGTH = 100;
const SEARCH_MAX_TERMS = 16;
const WHITESPACE = /\s+/;
// One bank sign-in's rows are few; this bounds the sibling read without cutting a real connection short.
const CONNECTION_ROWS = 100;
const LOGO_PREFIX = "data:";
// Base64 images are large, so each mutation carries a small batch well under the argument limit.
const LOGO_BATCH = 50;

type Configured = Effect.Success<ReturnType<typeof configuredClients>>[number];

const getById = <A>(effect: Effect.Effect<A, Document.DocumentDecodeError | QueryInitializer.GetByIdFailure>) =>
    effect.pipe(Effect.catchTags({ GetByIdFailure: () => Effect.succeed(null) }));

const getByIndex = <A>(effect: Effect.Effect<A, Document.DocumentDecodeError | QueryInitializer.GetByIndexFailure>) =>
    effect.pipe(Effect.catchTags({ GetByIndexFailure: () => Effect.succeed(null) }));

// Every provider call takes the row's credential with its id; old rows have none, which providers that use ids ignore.
const accountRef = Effect.fn("Banking.accountRef")(function* accountRef(row: {
    readonly accountId: string;
    readonly grant?: string | null;
}) {
    const { runQuery } = yield* QueryRunner;
    const sealed = row.grant ?? null;
    return {
        grant: sealed === null ? null : yield* runQuery(refs.internal.bankGrants.open, { sealed }).pipe(Effect.orDie),
        id: row.accountId,
    };
});

// Convex search rejects a query with more than 16 terms.
const boundSearch = (query: string) =>
    query.trim().slice(0, SEARCH_MAX_LENGTH).split(WHITESPACE).slice(0, SEARCH_MAX_TERMS).join(" ");

// Region only decides what ranks first: a stable partition keeps the search's own relevance order otherwise.
export const rankInstitutions = <Row extends { readonly country: string }>(
    rows: readonly Row[],
    region: string | null
): Row[] => {
    if (region === null) {
        return [...rows];
    }
    const local = rows.filter((row) => row.country === region);
    return [...local, ...rows.filter((row) => row.country !== region)];
};

// Round-robin keeps every wanted provider visible in a page one provider could otherwise fill.
const interleave = <Row>(pages: readonly (readonly Row[])[]): Row[] => {
    const merged: Row[] = [];
    const longest = Math.max(0, ...pages.map((page) => page.length));
    for (let index = 0; index < longest; index += 1) {
        for (const page of pages) {
            const row = page[index];
            if (row !== undefined) {
                merged.push(row);
            }
        }
    }
    return merged;
};

export const logoHash = (data: string) => {
    let hash = 0x81_1c_9d_c5;
    for (let index = 0; index < data.length; index += 1) {
        // oxlint-disable-next-line no-bitwise -- FNV-1a is defined over XOR and an unsigned multiply.
        hash ^= data.codePointAt(index) ?? 0;
        hash = Math.imul(hash, 0x01_00_01_93);
    }
    // oxlint-disable-next-line no-bitwise -- an unsigned cast keeps the hex stable across runs.
    return (hash >>> 0).toString(16).padStart(8, "0");
};

const decodedLogo = (logo: string) => {
    const comma = logo.indexOf(",");
    if (comma === -1) {
        return null;
    }
    const [contentType, encoding] = logo.slice(LOGO_PREFIX.length, comma).split(";");
    if (contentType === undefined || !contentType.startsWith("image/") || encoding !== "base64") {
        return null;
    }
    const data = logo.slice(comma + 1);
    return data === "" ? null : { contentType, data };
};

export interface InstitutionLogo {
    readonly contentType: string;
    readonly data: string;
    readonly externalId: string;
    readonly hash: string;
}

// The served URL stands in for the image, so search and the sync never carry megabytes of base64 in a row.
export const planLogos = (
    institutions: readonly Institution[],
    provider: BankingProviderName,
    siteUrl: string | null
) => {
    const logos = new Map<string, InstitutionLogo>();
    const rewritten = institutions.map((institution) => {
        const { logo } = institution;
        if (siteUrl === null || logo === null || !logo.startsWith(LOGO_PREFIX)) {
            return institution;
        }
        const decoded = decodedLogo(logo);
        if (decoded === null) {
            return institution;
        }
        const hash = logoHash(decoded.data);
        if (!logos.has(institution.id)) {
            logos.set(institution.id, { ...decoded, externalId: institution.id, hash });
        }
        return {
            ...institution,
            logo: `${siteUrl}/banking/logos/${provider}/${encodeURIComponent(institution.id)}?v=${hash}`,
        };
    });
    return { institutions: rewritten, logos: [...logos.values()] };
};

// A stored hash that matches means the bytes never changed, so the sync writes no image for it.
export const changedLogos = (
    logos: readonly InstitutionLogo[],
    stored: readonly { readonly externalId: string; readonly hash: string }[]
) => {
    const known = new Map(stored.map((row) => [row.externalId, row.hash]));
    return logos.filter((logo) => known.get(logo.externalId) !== logo.hash);
};

// Snapshots arrive out of order, so a late or null one must not erase a balance that is newer than it.
export const nextBalance = (
    stored: BankBalance | null,
    incoming: BankBalance | null,
    access: { readonly balances: boolean; readonly status: BankAccountStatus }
): BankBalance | null => {
    if (access.status === "disconnected" || !access.balances) {
        return null;
    }
    if (incoming === null) {
        return stored;
    }
    if (stored === null) {
        return incoming;
    }
    return incoming.asOf >= stored.asOf ? incoming : stored;
};

// The opening balance that makes the account's derived balance land on the bank's figure; null when it counts another
// currency, since converting here would pick a rate the ledger never stored.
export const openingFromBank = ({
    balance,
    currency,
    history,
}: {
    readonly balance: BankBalance;
    readonly currency: string;
    readonly history: number;
}): number | null => {
    if (balance.currency !== currency) {
        return null;
    }
    const digits = decimalsFor(currency);
    const target = balance.currentMinor / 10 ** digits;
    return roundMoney(target - history, digits);
};

type InstitutionDoc = Document.Document<typeof databaseSchema, "bankInstitutions">;

const institutionView = (row: InstitutionDoc) => ({
    catchAll: row.catchAll,
    country: row.country,
    id: row._id,
    logo: row.logo,
    name: row.name,
    provider: row.provider,
});

const accessForUser = Effect.fn("Banking.accessForUser")(function* accessForUser(
    ctx: Entitled,
    userId: string,
    configured: readonly Configured[]
) {
    if (configured.length === 0) {
        return "unavailable" as const;
    }
    return (yield* hasBanking(ctx, userId)) ? ("allowed" as const) : ("plan" as const);
});

const bankingUser = Effect.fn("Banking.user")(function* bankingUser() {
    const ctx = yield* ActionCtx;
    const user = yield* Effect.promise(() => sessionUser(ctx));
    return user && user.isAnonymous !== true ? { email: user.email, id: String(user._id) } : null;
});

const deletingAccount = (userId: string) =>
    refuseWhileDeleting(userId).pipe(
        Effect.as(false),
        Effect.catchTags({ AccountDeleting: () => Effect.succeed(true) })
    );

// A synthetic transfer keeps the ledger's own date, but the bank may post its leg another day, so the comparison
// needs the bank's date for each leg. Every paired leg is read, however old, because the user may have moved the
// transfer across the snapshot. A full page means a leg may be missing, and the caller refuses the comparison.
const transferLegsFor = Effect.fn("Banking.transferLegsFor")(function* transferLegsFor(
    bankAccountId: Id<"bankAccounts">
) {
    const reader = yield* DatabaseReader;
    const entries = yield* reader
        .table(bankEntriesTable)
        .index("by_bankAccountId_and_transferId", (q) => q.eq("bankAccountId", bankAccountId).gte("transferId", ""))
        .take(TRANSFER_LEG_ROWS);
    const legs: { convertedDate: number; date: number; transferId: string }[] = [];
    let complete = entries.length < TRANSFER_LEG_ROWS;
    for (const entry of entries) {
        if (entry.transferId === undefined) {
            continue;
        }
        // Without the conversion date a moved transfer can't be told from an unmoved one, so refuse the comparison.
        if (entry.pairedDate === undefined) {
            complete = false;
            continue;
        }
        legs.push({
            convertedDate: entry.pairedDate,
            date: entry.postedAt ?? entry.date,
            transferId: entry.transferId,
        });
    }
    return { complete, legs: legs.sort((left, right) => left.date - right.date) };
});

const overviewFor = Effect.fn("Banking.overviewFor")(function* overviewFor(ctx: ConvexQueryCtx, userId: string) {
    const configured = yield* configuredClients();
    const reader = yield* DatabaseReader;
    const rows = yield* reader
        .table(bankAccountsTable)
        .index("by_userId", (q) => q.eq("userId", userId))
        .collect();
    const accounts = yield* Effect.all(
        rows.map((row) =>
            Effect.gen(function* accountView() {
                const balance = row.balance ?? null;
                const pending = yield* reader
                    .table(bankEntriesTable)
                    .index("by_bankAccountId_and_status", (q) => q.eq("bankAccountId", row._id).eq("status", "pending"))
                    .collect();
                // A charge pending at the snapshot posts later with its original date, so the ledger total
                // already counts it while the bank's posted figure still leaves it out.
                let postedLater: readonly BankEntriesDoc[] = [];
                if (balance !== null) {
                    const posted = yield* reader
                        .table(bankEntriesTable)
                        .index("by_bankAccountId_and_postedAt", (q) =>
                            q.eq("bankAccountId", row._id).gt("postedAt", balance.asOf)
                        )
                        .collect();
                    postedLater = posted.filter((entry) => entry.status === "posted");
                }
                const transferLegs = balance === null ? { complete: true, legs: [] } : yield* transferLegsFor(row._id);
                return {
                    balance,
                    balances: row.balances ?? false,
                    filedSeq: row.filedSeq ?? null,
                    filesInto: row.filesInto ?? null,
                    id: row._id,
                    institution: row.institution,
                    kind: row.kind,
                    last4: row.last4,
                    linkedAt: row.linkedAt,
                    name: row.name,
                    pendingIds: [...pending, ...postedLater].map((entry) => entry.localId),
                    provider: row.provider,
                    pulledAt: row.pulledAt ?? null,
                    status: row.status,
                    transactionsAsOf: row.transactionsAsOf ?? null,
                    transferLegs: transferLegs.legs,
                    transferLegsComplete: transferLegs.complete,
                };
            })
        ),
        { concurrency: "unbounded" }
    );
    return {
        access: yield* accessForUser(ctx, userId, configured),
        accounts,
        balancesOpenAt: DECEMBER_NOTICE_AT_MS,
    };
});

const overview = FunctionImpl.make(
    spec,
    "overview",
    Effect.fn("Banking.overview")(
        function* overview() {
            const ctx = yield* QueryCtx;
            const userId = yield* requireUserId(ctx);
            return yield* overviewFor(ctx, userId);
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const overviewV2 = FunctionImpl.make(
    spec,
    "overviewV2",
    Effect.fn("Banking.overviewV2")(function* overviewV2() {
        const ctx = yield* QueryCtx;
        const userId = yield* optionalUserId(ctx);
        if (userId === null) {
            return null;
        }
        return yield* overviewFor(ctx, userId);
    }, Effect.orDie)
);

const refreshBalances = FunctionImpl.make(
    spec,
    "refreshBalances",
    Effect.fn("Banking.refreshBalances")(
        function* refreshBalances() {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            if (yield* deletingAccount(userId)) {
                return 0;
            }
            const configured = yield* configuredClients();
            if ((yield* accessForUser(ctx, userId, configured)) !== "allowed") {
                return 0;
            }
            const reader = yield* DatabaseReader;
            const writer = yield* DatabaseWriter;
            const scheduler = yield* Scheduler;
            const now = yield* Clock.currentTimeMillis;
            const rows = yield* reader
                .table(bankAccountsTable)
                .index("by_userId", (q) => q.eq("userId", userId))
                .collect();
            let scheduled = 0;
            for (const row of rows) {
                if (row.status !== "active" || row.balances !== true) {
                    continue;
                }
                if (row.balanceRequestedAt !== undefined && now - row.balanceRequestedAt < BALANCE_REFRESH_MS) {
                    continue;
                }
                yield* writer.table(bankAccountsTable).patch(row._id, { balanceRequestedAt: now });
                yield* scheduler.runAfter(Duration.zero, refs.internal.banking.requestBalance, { id: row._id });
                scheduled += 1;
            }
            return scheduled;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const searchInstitutions = FunctionImpl.make(
    spec,
    "searchInstitutions",
    Effect.fn("Banking.searchInstitutions")(
        function* searchInstitutions({ providers, q: query, region }) {
            const ctx = yield* QueryCtx;
            yield* requireUserId(ctx);
            const reader = yield* DatabaseReader;
            const country = region === null ? null : region.trim().toUpperCase();
            const wanted = [...new Set(providers ?? DEFAULT_PROVIDERS)];
            const catchAllPages: (readonly InstitutionDoc[])[] = [];
            for (const provider of wanted) {
                catchAllPages.push(
                    yield* reader
                        .table(bankInstitutionsTable)
                        .index("by_retired_and_catchAll_and_provider", (range) =>
                            range.eq("retired", false).eq("catchAll", true).eq("provider", provider)
                        )
                        .take(CATCH_ALL_LIMIT)
                );
            }
            const catchAllRows = interleave(catchAllPages).slice(0, CATCH_ALL_LIMIT);
            const text = boundSearch(query);
            let rows: readonly InstitutionDoc[] = [];
            if (text !== "") {
                const localPages: (readonly InstitutionDoc[])[] = [];
                if (country !== null) {
                    for (const provider of wanted) {
                        localPages.push(
                            yield* reader
                                .table(bankInstitutionsTable)
                                .search("search_name", (search) =>
                                    search
                                        .search("name", text)
                                        .eq("retired", false)
                                        .eq("catchAll", false)
                                        .eq("provider", provider)
                                        .eq("country", country)
                                )
                                .take(REGION_ROWS)
                        );
                    }
                }
                const local = interleave(localPages).slice(0, REGION_ROWS);
                const globalPages: (readonly InstitutionDoc[])[] = [];
                for (const provider of wanted) {
                    globalPages.push(
                        yield* reader
                            .table(bankInstitutionsTable)
                            .search("search_name", (search) =>
                                search
                                    .search("name", text)
                                    .eq("retired", false)
                                    .eq("catchAll", false)
                                    .eq("provider", provider)
                            )
                            .take(INSTITUTION_SEARCH_LIMIT)
                    );
                }
                const localIds = new Set(local.map((row) => row._id));
                rows = [
                    ...local,
                    ...interleave(globalPages)
                        .filter((row) => !localIds.has(row._id))
                        .slice(0, INSTITUTION_SEARCH_LIMIT),
                ];
            } else if (country !== null) {
                const regionalPages: (readonly InstitutionDoc[])[] = [];
                for (const provider of wanted) {
                    regionalPages.push(
                        yield* (
                            reader
                                .table(bankInstitutionsTable)
                                .index(
                                    "by_retired_and_provider_and_country_and_popularity",
                                    (range) =>
                                        range.eq("retired", false).eq("provider", provider).eq("country", country),
                                    "desc"
                                )
                                // Catch-all rows share the country, so leave room for them before the cut.
                                .take(POPULAR_ROWS + catchAllRows.length)
                        )
                    );
                }
                rows = interleave(regionalPages)
                    .filter((row) => !row.catchAll)
                    .slice(0, POPULAR_ROWS);
            }
            return [...rows.map(institutionView), ...rankInstitutions(catchAllRows, country).map(institutionView)];
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const startLink = FunctionImpl.make(
    spec,
    "startLink",
    Effect.fn("Banking.startLink")(
        function* startLink({ institution: institutionId, language, platform, repair }) {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const user = yield* bankingUser();
            if (user === null) {
                return { kind: "unavailable" as const };
            }
            const institution = yield* runQuery(refs.internal.banking.institutionFor, { id: institutionId });
            if (institution === null || institution.retired) {
                return { kind: "retired" as const };
            }
            const repaired = repair === null ? null : yield* runQuery(refs.internal.banking.pullTarget, { id: repair });
            // A repair can only heal the account it names: another provider's institution would start a fresh link.
            if (
                repair !== null &&
                (repaired === null || repaired.userId !== user.id || repaired.provider !== institution.provider)
            ) {
                return { kind: "failed" as const };
            }
            const configured = yield* configuredClients();
            const match = configured.find(({ name }) => name === institution.provider);
            if (match === undefined) {
                return { kind: "unavailable" as const };
            }
            const access = yield* accessForUser(yield* ActionCtx, user.id, configured);
            if (access !== "allowed") {
                return { kind: access };
            }
            const existing = yield* runQuery(refs.internal.banking.holderFor, {
                provider: match.name,
                userId: user.id,
            });
            if (existing.kind === "deleting") {
                return { kind: "failed" as const };
            }
            let holder: string;
            if (existing.kind === "holder") {
                ({ holder } = existing);
            } else {
                const created = yield* match.client.createHolder({ email: user.email, id: user.id });
                const saved = yield* runMutation(refs.internal.banking.saveHolder, {
                    holder: created,
                    provider: match.name,
                    userId: user.id,
                });
                if (saved.kind === "deleting") {
                    yield* match.client
                        .forgetUser(user.id, [created])
                        .pipe(
                            Effect.catchCause((cause) =>
                                Console.warn("[banking] could not forget a holder created during deletion", cause)
                            )
                        );
                    return { kind: "failed" as const };
                }
                ({ holder } = saved);
            }
            let intent: BankLinkIntent | null = null;
            if (repaired !== null && repaired.provider === match.name) {
                intent = repaired.status === "active" ? "balances" : "access";
            }
            const repairRef =
                repaired !== null && repaired.provider === match.name ? yield* accountRef(repaired) : null;
            const session = yield* match.client.startLink({
                // Balances open with the privacy notice dated this day, which adds them.
                balances: (yield* Clock.currentTimeMillis) >= DECEMBER_NOTICE_AT_MS,
                holder,
                institution: institution.institution,
                language: language ?? "en",
                platform: platform ?? "web",
                repair: repairRef,
            });
            // Decide the intent now: a webhook can reactivate the account before finishLink reads it,
            // which would hide a reconnect.
            if (intent !== null && repair !== null) {
                const saved = yield* runMutation(refs.internal.banking.saveLinkIntent, {
                    intent,
                    provider: match.name,
                    repair,
                    sessionId: session.id,
                    userId: user.id,
                });
                if (!saved) {
                    return { kind: "failed" as const };
                }
            }
            yield* runMutation(refs.internal.banking.countInstitutionUse, { id: institutionId });
            return { ...session, provider: match.name };
        },
        Effect.provide(outboundHttp),
        Effect.catchTags({
            BankingError: (error) =>
                Console.warn("[banking] link start failed", error).pipe(Effect.as({ kind: "failed" as const })),
        }),
        Effect.orDie
    )
);

const finishLink = FunctionImpl.make(
    spec,
    "finishLink",
    Effect.fn("Banking.finishLink")(
        function* finishLink({ completion, provider, repair, sessionId }) {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const user = yield* bankingUser();
            if (user === null) {
                return { kind: "unavailable" as const };
            }
            const configured = yield* configuredClients();
            const access = yield* accessForUser(yield* ActionCtx, user.id, configured);
            if (access !== "allowed") {
                return { kind: access };
            }
            const match = configured.find(({ name }) => name === provider);
            if (match === undefined) {
                return { kind: "unavailable" as const };
            }
            const existing = yield* runQuery(refs.internal.banking.holderFor, { provider, userId: user.id });
            if (existing.kind !== "holder") {
                return { kind: "failed" as const };
            }
            const started =
                repair === null
                    ? null
                    : yield* runQuery(refs.internal.banking.linkIntentFor, {
                          provider,
                          sessionId,
                          userId: user.id,
                      });
            const target = repair === null ? null : yield* runQuery(refs.internal.banking.pullTarget, { id: repair });
            // Refuse before the exchange, or a missing or foreign target would save its accounts as a fresh link.
            if (repair !== null && (target === null || target.userId !== user.id || target.provider !== provider)) {
                return { kind: "failed" as const };
            }
            const repairRef = target === null ? null : yield* accountRef(target);
            const linked = yield* match.client.finishLink({
                completion,
                holder: existing.holder,
                repair: repairRef,
                sessionId,
            });
            const { accounts, grant } = linked;
            const [first] = accounts;
            const saved = yield* runMutation(refs.internal.banking.saveAccounts, {
                accounts,
                grant,
                provider,
                repair: repairRef !== null,
                userId: user.id,
            }).pipe(
                // A billed connection whose rows never saved has no owner left to unlink it from the app.
                Effect.catchCause((cause) =>
                    Effect.suspend(() => {
                        if (grant === null || repairRef !== null || first === undefined) {
                            return Effect.failCause(cause);
                        }
                        return match.client.disconnect({ grant, id: first.id }).pipe(
                            Effect.catchCause((failure) =>
                                Console.warn("[banking] could not release a link whose save failed", failure)
                            ),
                            Effect.andThen(Effect.failCause(cause))
                        );
                    })
                )
            );
            // A refused save means deletion began, so a just-billed Item must not outlive the failed link.
            if (saved.kind === "refused") {
                if (grant !== null && repairRef === null && first !== undefined) {
                    yield* match.client
                        .disconnect({ grant, id: first.id })
                        .pipe(
                            Effect.catchCause((failure) =>
                                Console.warn("[banking] could not release a refused link", failure)
                            )
                        );
                }
                return { kind: "failed" as const };
            }
            const after = repair === null ? null : yield* runQuery(refs.internal.banking.pullTarget, { id: repair });
            // The intent recorded at start decides what repaired means, since saveAccounts refreshes status after it.
            const repaired =
                repair === null ||
                (started !== null &&
                    started.repair === repair &&
                    target !== null &&
                    after !== null &&
                    target.userId === user.id &&
                    target.provider === provider &&
                    after.status === "active" &&
                    (started.intent === "access" || after.balances));
            return { added: saved.added, kind: "linked" as const, repaired };
        },
        Effect.provide(outboundHttp),
        Effect.catchTags({
            BankingError: (error) =>
                Console.warn("[banking] link finish failed", error).pipe(Effect.as({ kind: "failed" as const })),
        }),
        Effect.orDie
    )
);

const unlink = FunctionImpl.make(
    spec,
    "unlink",
    Effect.fn("Banking.unlink")(
        function* unlink({ id }) {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const user = yield* bankingUser();
            if (user === null) {
                return false;
            }
            const target = yield* runQuery(refs.internal.banking.pullTarget, { id });
            if (target === null || target.userId !== user.id) {
                return false;
            }
            const configured = yield* configuredClients();
            const match = configured.find(({ name }) => name === target.provider);
            if (match === undefined) {
                return false;
            }
            // A connection shared with a row that stays linked must not be ended at the provider.
            const last = yield* runMutation(refs.internal.banking.detachAccount, { id });
            if (!last) {
                return true;
            }
            const disconnected = yield* match.client.disconnect(yield* accountRef(target)).pipe(
                Effect.as(true),
                Effect.catchTags({
                    BankingError: (error) =>
                        isAlreadyDisconnected(error)
                            ? Effect.succeed(true)
                            : Console.warn("[banking] disconnect failed", error).pipe(Effect.as(false)),
                })
            );
            if (!disconnected) {
                return false;
            }
            yield* runMutation(refs.internal.banking.removeAccount, { id });
            return true;
        },
        Effect.provide(outboundHttp),
        Effect.orDie
    )
);

const accessFor = FunctionImpl.make(
    spec,
    "accessFor",
    Effect.fn("Banking.accessFor")(function* accessFor({ userId }) {
        const configured = yield* configuredClients();
        return yield* accessForUser(yield* QueryCtx, userId, configured);
    }, Effect.orDie)
);

const holderFor = FunctionImpl.make(
    spec,
    "holderFor",
    Effect.fn("Banking.holderFor")(function* holderFor({ provider, userId }) {
        if (yield* deletingAccount(userId)) {
            return { kind: "deleting" as const };
        }
        const row = yield* getByIndex(
            (yield* DatabaseReader).table(bankHoldersTable).get("by_userId_and_provider", userId, provider)
        );
        return row === null ? { kind: "none" as const } : { holder: row.holder, kind: "holder" as const };
    }, Effect.orDie)
);

const deleting = FunctionImpl.make(
    spec,
    "deleting",
    Effect.fn("Banking.deleting")(function* deleting({ userId }) {
        return yield* deletingAccount(userId);
    }, Effect.orDie)
);

const holdersOf = FunctionImpl.make(
    spec,
    "holdersOf",
    Effect.fn("Banking.holdersOf")(function* holdersOf({ userId }) {
        const rows = yield* (yield* DatabaseReader)
            .table(bankHoldersTable)
            .index("by_userId_and_provider", (q) => q.eq("userId", userId))
            .collect();
        return rows.map(({ holder, provider }) => ({ holder, provider }));
    }, Effect.orDie)
);

const saveHolder = FunctionImpl.make(
    spec,
    "saveHolder",
    Effect.fn("Banking.saveHolder")(function* saveHolder({ holder, provider, userId }) {
        if (yield* deletingAccount(userId)) {
            return { kind: "deleting" as const };
        }
        // A completed deletion clears the job's userId, so only the missing auth record still marks the user gone.
        const ctx = yield* MutationCtx;
        const authUser = yield* Effect.promise(() => authUserById(ctx, userId));
        if (authUser === null) {
            return { kind: "deleting" as const };
        }
        const reader = yield* DatabaseReader;
        const existing = yield* getByIndex(
            reader.table(bankHoldersTable).get("by_userId_and_provider", userId, provider)
        );
        if (existing !== null) {
            return { holder: existing.holder, kind: "saved" as const };
        }
        yield* (yield* DatabaseWriter).table(bankHoldersTable).insert({ holder, provider, userId });
        return { holder, kind: "saved" as const };
    }, Effect.orDie)
);

const saveLinkIntent = FunctionImpl.make(
    spec,
    "saveLinkIntent",
    Effect.fn("Banking.saveLinkIntent")(function* saveLinkIntent({ intent, provider, repair, sessionId, userId }) {
        if (yield* deletingAccount(userId)) {
            return false;
        }
        const row = yield* getByIndex(
            (yield* DatabaseReader).table(bankHoldersTable).get("by_userId_and_provider", userId, provider)
        );
        if (row === null) {
            return false;
        }
        yield* (yield* DatabaseWriter).table(bankHoldersTable).patch(row._id, {
            pendingLink: { intent, repair, sessionId },
        });
        return true;
    }, Effect.orDie)
);

const linkIntentFor = FunctionImpl.make(
    spec,
    "linkIntentFor",
    Effect.fn("Banking.linkIntentFor")(function* linkIntentFor({ provider, sessionId, userId }) {
        const row = yield* getByIndex(
            (yield* DatabaseReader).table(bankHoldersTable).get("by_userId_and_provider", userId, provider)
        );
        const pending = row?.pendingLink ?? null;
        // A second sign-in replaces the first, so only the session that started this link speaks for it.
        if (pending === null || pending.sessionId !== sessionId) {
            return null;
        }
        return { intent: pending.intent, repair: pending.repair };
    }, Effect.orDie)
);

const dropHolders = FunctionImpl.make(
    spec,
    "dropHolders",
    Effect.fn("Banking.dropHolders")(function* dropHolders({ userId }) {
        const reader = yield* DatabaseReader;
        const writer = yield* DatabaseWriter;
        const rows = yield* reader
            .table(bankHoldersTable)
            .index("by_userId_and_provider", (q) => q.eq("userId", userId))
            .collect();
        for (const row of rows) {
            yield* writer.table(bankHoldersTable).delete(row._id);
        }
        return null;
    }, Effect.orDie)
);

// Account deletion keeps these rows until `forgetBankUser` has read their grants, then clears them here.
const dropAccounts = FunctionImpl.make(
    spec,
    "dropAccounts",
    Effect.fn("Banking.dropAccounts")(function* dropAccounts({ userId }) {
        const writer = yield* DatabaseWriter;
        const rows = yield* (yield* DatabaseReader)
            .table(bankAccountsTable)
            .index("by_userId", (q) => q.eq("userId", userId))
            .take(PURGE_BATCH);
        for (const row of rows) {
            yield* writer.table(bankAccountsTable).delete(row._id);
        }
        return rows.length < PURGE_BATCH;
    }, Effect.orDie)
);

const displayNameOf = (account: { institution: string; last4: string | null; name: string }) => {
    const name = account.name.trim();
    const institution = account.institution.trim();
    const prefix = institution === "" || fold(name).includes(fold(institution)) ? "" : `${institution} `;
    const suffix = account.last4 === null ? "" : ` ••${account.last4}`;
    return `${prefix}${name}${suffix}`.trim();
};

// A bank account names the account, never the card network, so only its own name files into a ledger account:
// sharing an issuer is not sharing an account, and an ambiguous match is worse than a new one. A ledger account a
// live feed already files into is left out: a second feed would refile its overlapping history under its own keys.
const matchLedgerAccount = (
    account: BankAccount,
    ledger: readonly AccountsDoc[],
    fed: ReadonlySet<string>
): string | null => {
    const display = displayNameOf(account);
    const suffix = account.last4 === null ? "" : ` ••${account.last4}`;
    const withoutSuffix = suffix === "" ? display : display.slice(0, -suffix.length);
    const keys = new Set([merchantKey(account.name), merchantKey(withoutSuffix), merchantKey(display)]);
    keys.delete("");
    const last4 = account.last4 === null ? "" : merchantKey(account.last4);
    const matches = new Set<string>();
    for (const row of ledger) {
        // Archived accounts are not part of the wallet the phone matches against either.
        if (isPerson(row) || (row.archivedAt ?? null) !== null || fed.has(row.localId)) {
            continue;
        }
        const key = merchantKey(row.name);
        if (keys.has(key) || (last4 !== "" && containsTokens(key, last4))) {
            matches.add(row.localId);
        }
    }
    const [only] = matches;
    return matches.size === 1 && only !== undefined ? only : null;
};

const filesIntoFor = Effect.fn("Banking.filesIntoFor")(function* filesIntoFor(
    userId: string,
    provider: BankingProviderName,
    account: BankAccount,
    ledger: readonly AccountsDoc[],
    fed: ReadonlySet<string>,
    currency: string,
    seq: number,
    sortOrder: number,
    now: number
) {
    const display = displayNameOf(account);
    const matched = matchLedgerAccount(account, ledger, fed);
    if (matched !== null) {
        return { created: false, filesInto: matched };
    }
    const localId = yield* keyedLocalId(userId, `bank-account:${provider}:${account.id}`);
    const known = yield* getByIndex(
        (yield* DatabaseReader).table(accountsTable).get("by_user_and_localId", userId, localId)
    );
    if (known !== null) {
        return { created: false, filesInto: known.deletedAt === null ? localId : null };
    }
    yield* (yield* DatabaseWriter).table(accountsTable).insert({
        currency,
        customColor: null,
        dateCreated: now,
        deletedAt: null,
        deviceId: BANK_DEVICE_ID,
        emoji: null,
        icon: null,
        imageColor: null,
        imageKey: null,
        initialBalance: 0,
        initialBalanceDate: now,
        initialBalanceUsd: 0,
        kind: account.kind === "credit" ? "liability" : "asset",
        localId,
        name: display,
        seq,
        sortOrder,
        updatedAt: now,
        userId,
    });
    return { created: true, filesInto: localId };
});

// Sets the opening balance from the bank, once, and only on the account the server made for it. It waits for a
// history the provider refreshed at or after the snapshot and for a completed backfill, since charges arriving
// later would land outside an opening that already absorbed them.
const anchorOpening = Effect.fn("Banking.anchorOpening")(function* anchorOpening(id: Id<"bankAccounts">) {
    const reader = yield* DatabaseReader;
    const row = yield* getById(reader.table(bankAccountsTable).get(id));
    const balance = row?.balance ?? null;
    const filesInto = row?.filesInto ?? null;
    if (
        row === null ||
        row.anchoredAt !== undefined ||
        row.status !== "active" ||
        row.historyComplete === false ||
        balance === null ||
        row.cursor === undefined ||
        row.transactionsAsOf === undefined ||
        row.transactionsAsOf < balance.asOf ||
        filesInto === null
    ) {
        return null;
    }
    const account = yield* getByIndex(reader.table(accountsTable).get("by_user_and_localId", row.userId, filesInto));
    const created = yield* keyedLocalId(row.userId, `bank-account:${row.provider}:${row.accountId}`);
    // A matched account or one already funded is the user's own, so its opening is theirs; stop looking at it.
    if (account !== null && (account.localId !== created || account.initialBalance !== 0)) {
        yield* (yield* DatabaseWriter)
            .table(bankAccountsTable)
            .patch(id, { anchoredAt: yield* Clock.currentTimeMillis });
        return null;
    }
    // The entries read below are this card's alone, so skip reading them for a balance that can never apply.
    if (account === null || account.deletedAt !== null || account.currency !== balance.currency) {
        return null;
    }
    const entries = yield* reader
        .table(bankEntriesTable)
        .index("by_bankAccountId", (q) => q.eq("bankAccountId", id))
        .collect();
    let history = 0;
    for (const entry of entries) {
        const postedAt = entry.postedAt ?? entry.date;
        if (entry.status !== "posted" || postedAt > balance.asOf) {
            continue;
        }
        const ledger = yield* getByIndex(
            reader.table(transactionsTable).get("by_user_and_localId", row.userId, entry.localId)
        );
        if (ledger === null) {
            continue;
        }
        // The bank counted even a row the user deleted, and its own amount is what the balance covered.
        history += ledger.income ? entry.amount : -entry.amount;
    }
    const opening = openingFromBank({
        balance,
        currency: account.currency,
        history,
    });
    if (opening === null) {
        return null;
    }
    const now = yield* Clock.currentTimeMillis;
    const counter = yield* seqCounter(row.userId);
    const assignedSeq = counter.nextSeq;
    yield* (yield* DatabaseWriter).table(accountsTable).patch(account._id, {
        initialBalance: opening,
        initialBalanceUsd: null,
        seq: assignedSeq,
        // One tick past the row's copy: a device's offline edit is newer, an untouched copy is not.
        updatedAt: account.updatedAt + 1,
    });
    yield* counter.advanceTo(assignedSeq + 1);
    yield* (yield* DatabaseWriter).table(bankAccountsTable).patch(id, { anchoredAt: now, filedSeq: assignedSeq });
    return null;
});

const saveAccounts = FunctionImpl.make(
    spec,
    "saveAccounts",
    Effect.fn("Banking.saveAccounts")(function* saveAccounts({ accounts, grant, provider, repair, userId }) {
        if (yield* deletingAccount(userId)) {
            return { kind: "refused" as const };
        }
        // A completed deletion clears the job's userId, so only the missing auth record still marks the user gone.
        const ctx = yield* MutationCtx;
        const authUser = yield* Effect.promise(() => authUserById(ctx, userId));
        if (authUser === null) {
            return { kind: "refused" as const };
        }
        const reader = yield* DatabaseReader;
        const writer = yield* DatabaseWriter;
        const scheduler = yield* Scheduler;
        const now = yield* Clock.currentTimeMillis;
        const counter = yield* seqCounter(userId);
        const { runMutation } = yield* MutationRunner;
        const sealed = grant === null ? null : yield* runMutation(refs.internal.bankGrants.seal, { grant });
        const ledgerAccounts = (yield* reader
            .table(accountsTable)
            .index("by_user_and_seq", (q) => q.eq("userId", userId))
            .collect()).filter((row) => row.deletedAt === null);
        // A live feed claims its ledger account, so another feed with the same name and mask gets its own.
        const fed = new Set<string>();
        for (const row of yield* reader
            .table(bankAccountsTable)
            .index("by_userId", (q) => q.eq("userId", userId))
            .collect()) {
            if (row.status !== "disconnected" && row.filesInto !== null && row.filesInto !== undefined) {
                fed.add(row.filesInto);
            }
        }
        // No bank account carries a currency, so a created account takes the ledger's, which its entries convert from.
        const currency = (yield* setting(userId, "currency")) ?? "USD";
        const nextSortOrder = ledgerAccounts.reduce((highest, row) => Math.max(highest, row.sortOrder), -1) + 1;
        let created = 0;
        const added: Id<"bankAccounts">[] = [];
        const touched: Id<"bankAccounts">[] = [];
        for (const account of accounts) {
            const existing = yield* getByIndex(
                reader.table(bankAccountsTable).get("by_provider_and_accountId", provider, account.id)
            );
            if (existing !== null && existing.userId !== userId) {
                continue;
            }
            // A repair replays the whole Item, so an account the user unlinked must not be brought back.
            if (repair && existing === null) {
                continue;
            }
            const access = { balances: account.balances, status: account.status };
            const justGranted = account.balances && (existing === null || existing.balances !== true);
            let id = existing?._id;
            let filesInto = existing?.filesInto ?? null;
            let filedSeq: number | null = null;
            if (existing === null) {
                const accountSeq = counter.nextSeq + created;
                const linked = yield* filesIntoFor(
                    userId,
                    provider,
                    account,
                    ledgerAccounts,
                    fed,
                    currency,
                    accountSeq,
                    nextSortOrder + created,
                    now
                );
                const { created: madeAccount, filesInto: linkedInto } = linked;
                if (madeAccount) {
                    created += 1;
                    filedSeq = accountSeq;
                }
                filesInto = linkedInto;
                const fields = {
                    accountId: account.id,
                    balance: nextBalance(null, account.balance, access),
                    balances: account.balances,
                    connection: account.connection,
                    filesInto,
                    institution: account.institution,
                    kind: account.kind,
                    last4: account.last4,
                    linkedAt: now,
                    name: account.name,
                    provider,
                    status: account.status,
                    userId,
                };
                const inserted = yield* writer
                    .table(bankAccountsTable)
                    .insert(sealed === null ? fields : { ...fields, grant: sealed });
                id = inserted;
                added.push(inserted);
                if (filedSeq !== null) {
                    yield* writer.table(bankAccountsTable).patch(inserted, { filedSeq });
                }
            } else {
                const fields = {
                    balance: nextBalance(existing.balance ?? null, account.balance, access),
                    balances: account.balances,
                    connection: account.connection,
                    institution: account.institution,
                    kind: account.kind,
                    last4: account.last4,
                    name: account.name,
                    status: account.status,
                };
                yield* writer
                    .table(bankAccountsTable)
                    .patch(existing._id, sealed === null ? fields : { ...fields, grant: sealed });
            }
            // Claim it now, or a second account of this link matches the same ledger account.
            if (filesInto !== null && account.status !== "disconnected") {
                fed.add(filesInto);
            }
            if (id !== undefined) {
                touched.push(id);
            }
            if (id !== undefined && account.status === "active") {
                yield* scheduler.runAfter(Duration.zero, refs.internal.banking.pull, { id });
            }
            // The link's prefetch already spent today's balance ask, and its webhook can arrive before this row exists.
            if (id !== undefined && justGranted) {
                yield* writer.table(bankAccountsTable).patch(id, { balanceRequestedAt: now });
                yield* scheduler.runAfter(Duration.minutes(5), refs.internal.banking.refreshAccount, { id });
            }
        }
        if (created > 0) {
            yield* counter.advanceTo(counter.nextSeq + created);
        }
        // After the counter settles: anchoring takes the next seq, which must not collide with the accounts just made.
        for (const id of touched) {
            yield* anchorOpening(id);
        }
        return { added, kind: "saved" as const };
    }, Effect.orDie)
);

const setFilesInto = FunctionImpl.make(
    spec,
    "setFilesInto",
    Effect.fn("Banking.setFilesInto")(
        function* setFilesInto({ accountId, id }) {
            const userId = yield* requireUserId(yield* MutationCtx);
            const reader = yield* DatabaseReader;
            const row = yield* getById(reader.table(bankAccountsTable).get(id));
            if (row === null || row.userId !== userId) {
                return false;
            }
            if (accountId !== null) {
                const account = yield* getByIndex(
                    reader.table(accountsTable).get("by_user_and_localId", userId, accountId)
                );
                if (account === null || account.deletedAt !== null) {
                    return false;
                }
            }
            yield* (yield* DatabaseWriter).table(bankAccountsTable).patch(id, { filesInto: accountId });
            return true;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const pullTarget = FunctionImpl.make(
    spec,
    "pullTarget",
    Effect.fn("Banking.pullTarget")(function* pullTarget({ id }) {
        const row = yield* getById((yield* DatabaseReader).table(bankAccountsTable).get(id));
        if (row === null) {
            return null;
        }
        return {
            accountId: row.accountId,
            balances: row.balances ?? false,
            cursor: row.cursor ?? null,
            grant: row.grant ?? null,
            institution: row.institution,
            last4: row.last4,
            provider: row.provider,
            status: row.status,
            userId: row.userId,
        };
    }, Effect.orDie)
);

// Account deletion calls this to end each provider connection with its own credential.
const accountsOf = FunctionImpl.make(
    spec,
    "accountsOf",
    Effect.fn("Banking.accountsOf")(function* accountsOf({ userId }) {
        const rows = yield* (yield* DatabaseReader)
            .table(bankAccountsTable)
            .index("by_userId", (q) => q.eq("userId", userId))
            .collect();
        return rows.map((row) => ({
            accountId: row.accountId,
            connection: row.connection ?? null,
            grant: row.grant ?? null,
            provider: row.provider,
        }));
    }, Effect.orDie)
);

const claimPull = FunctionImpl.make(
    spec,
    "claimPull",
    Effect.fn("Banking.claimPull")(function* claimPull({ id }) {
        const reader = yield* DatabaseReader;
        const row = yield* getById(reader.table(bankAccountsTable).get(id));
        if (row === null || (yield* deletingAccount(row.userId))) {
            return null;
        }
        const writer = yield* DatabaseWriter;
        const now = yield* Clock.currentTimeMillis;
        if (row.pullLease !== undefined && row.pullLease.until > now) {
            yield* writer.table(bankAccountsTable).patch(id, { pullAgain: true });
            return null;
        }
        const token = SecureRandom.uuidV4Unsafe();
        yield* writer.table(bankAccountsTable).patch(id, {
            pullAgain: false,
            pullLease: { token, until: now + PULL_LEASE_MS },
        });
        return token;
    }, Effect.orDie)
);

const newestRowOffset = Effect.fn("Banking.newestRowOffset")(function* newestRowOffset(userId: string) {
    const latest = yield* (yield* DatabaseReader)
        .table(transactionsTable)
        .index("by_user_and_seq", (q) => q.eq("userId", userId), "desc")
        .first();
    return fixedOffset(Option.match(latest, { onNone: () => 0, onSome: (row) => utcOffsetOf(row.day) }));
});

interface Remembered {
    categoryId: string;
    date: number;
}

const categoryMemory = (
    rows: readonly {
        date: number;
        deletedAt: number | null;
        categoryId: string | null;
        income: boolean;
        note: string;
    }[]
) => {
    const remembered = new Map<string, Remembered>();
    for (const row of rows) {
        if (row.deletedAt !== null || row.categoryId === null) {
            continue;
        }
        const key = `${row.income ? "in" : "out"}:${fold(row.note)}`;
        const best = remembered.get(key);
        if (best === undefined || row.date > best.date) {
            remembered.set(key, { categoryId: row.categoryId, date: row.date });
        }
    }
    return remembered;
};

interface FilingCount {
    entries: FiledEntry[];
    flagged: number;
    instants: number[];
    // Rows the server wrote, not just new ones: a patch or a tombstone needs a fresh seq to reach the other devices.
    written: number;
}

interface FilingCategory {
    income: boolean;
    localId: string;
    name: string | null;
    parentId: string | null;
    sortOrder: number;
}

interface Filing {
    bankAccountId: Id<"bankAccounts">;
    categories: FilingCategory[];
    filed: FilingCount;
    filesInto: string | null;
    ledgerCurrency: string;
    linkedIds: Map<string, boolean>;
    lookup: RateLookup;
    now: number;
    offsetAt: OffsetAt;
    remembered: ReadonlyMap<string, Remembered>;
    seq: number;
    userId: string;
}

interface WrittenRow {
    amount: number;
    // Recorded from here on: an older record may omit them, and its comparison skips what it lacks.
    categoryId?: string | null;
    date: number;
    imageKey?: string | null;
    note: string;
    // The row's updatedAt right after this write; its absence is what makes a record fall back to field scores.
    updatedAt?: number;
}

// A relinked row has no record of what the bank wrote, so the current report is the baseline: a field the user
// changed from it stays theirs, and one that matches follows later reports.
const reportBaseline = (entry: BankEntry, row: TransactionsDoc): WrittenRow => ({
    amount: entry.amount,
    categoryId: row.categoryId,
    date: entry.date,
    imageKey: row.imageKey,
    note: entry.note.trim() === "" ? row.note : entry.note.trim(),
    updatedAt: row.updatedAt,
});

const recordMatches = (record: BankEntriesDoc, entry: BankEntry) =>
    record.amount === entry.amount &&
    record.date === entry.date &&
    record.note === entry.note &&
    record.postedAt === entry.postedAt &&
    record.status === entry.status;

// The row's updatedAt moves on every user write and the filer records it, so a mismatch means someone edited the
// row after the last bank write. A record from before the stamp compares the fields the bank tracks instead.
const differsFromFiling = (record: BankEntriesDoc, row: TransactionsDoc) =>
    (record.written.updatedAt !== undefined && row.updatedAt !== record.written.updatedAt) ||
    row.amount !== record.written.amount ||
    row.date !== record.written.date ||
    row.note !== record.written.note ||
    (record.written.categoryId !== undefined && row.categoryId !== record.written.categoryId) ||
    (record.written.imageKey !== undefined && row.imageKey !== record.written.imageKey);

// A custom rate is the user's, so it survives while an official one follows the date the bank moved.
const keptRateType = (row: TransactionsDoc) =>
    row.exchangeRateType === "custom" || row.exchangeRateType === "official" || row.exchangeRateType === "eur_reference"
        ? row.exchangeRateType
        : null;

// `merchantKey` folds the descriptor enough that "ACME*Coffee" still names the row "Coffee" the user logged.
// Whole tokens only: a shared word is not the same merchant ("Pineapple" is not "Apple").
const sameMerchant = (left: string, right: string) => {
    const a = merchantKey(left);
    const b = merchantKey(right);
    return a !== "" && b !== "" && (containsTokens(a, b) || containsTokens(b, a));
};

const writeBankRecord = Effect.fn("Banking.writeBankRecord")(function* writeBankRecord(
    filing: Filing,
    entry: BankEntry,
    localId: string,
    record: BankEntriesDoc | null,
    written: WrittenRow,
    origin: "filed" | "linked" = "filed",
    userEdited = false
) {
    if (record !== null) {
        const patch = {
            amount: entry.amount,
            date: entry.date,
            note: entry.note,
            postedAt: entry.postedAt,
            status: entry.status,
            written,
        };
        yield* (yield* DatabaseWriter)
            .table(bankEntriesTable)
            .patch(record._id, userEdited ? { ...patch, userEdited } : patch);
        return;
    }
    yield* (yield* DatabaseWriter).table(bankEntriesTable).insert({
        amount: entry.amount,
        bankAccountId: filing.bankAccountId,
        date: entry.date,
        key: entry.key,
        localId,
        note: entry.note,
        origin,
        postedAt: entry.postedAt,
        status: entry.status,
        userId: filing.userId,
        written,
    });
});

const rewriteRow = Effect.fn("Banking.rewriteRow")(function* rewriteRow(
    filing: Filing,
    existing: TransactionsDoc,
    next: { amount: number; date: number; note: string },
    attachAccountId?: string
) {
    const category = filing.categories.find((candidate) => candidate.localId === existing.categoryId);
    const rateType = keptRateType(existing);
    const written = yield* entryRow(
        filing.lookup,
        existing.localId,
        {
            accountId: existing.accountId ?? null,
            amount: next.amount,
            categoryId: existing.categoryId,
            currency: existing.currency,
            date: DateTime.toDate(DateTime.makeUnsafe(next.date)),
            details: existing.details,
            exchangeRate: rateType === "custom" ? existing.exchangeRate : undefined,
            exchangeRateType: rateType,
            income: existing.income,
            note: next.note,
        },
        {
            calendar: zoneCalendar(filing.offsetAt),
            categoryName: category?.name ?? null,
            currency: filing.ledgerCurrency,
            now: DateTime.toDate(DateTime.makeUnsafe(filing.now)),
        }
    );
    const seq = filing.seq + filing.filed.written;
    // Two ticks: past a review confirmed on the stale row (one tick), behind the user's next clock-stamped edit.
    const updatedAt = existing.updatedAt + 2;
    // A note-only change keeps the frozen rate and the calendar fields, which have not moved.
    const fields =
        next.amount === existing.amount && next.date === existing.date
            ? { note: written.note, seq, updatedAt }
            : {
                  amount: written.amount,
                  amountUsd: written.amountUsd,
                  date: next.date,
                  day: written.day.getTime(),
                  exchangeRate: written.exchangeRate,
                  exchangeRateType: written.exchangeRateType,
                  month: written.month.getTime(),
                  note: written.note,
                  seq,
                  updatedAt,
              };
    yield* (yield* DatabaseWriter)
        .table(transactionsTable)
        .patch(existing._id, attachAccountId === undefined ? fields : { ...fields, accountId: attachAccountId });
    filing.filed.written += 1;
    if (next.amount !== existing.amount || next.date !== existing.date) {
        filing.filed.instants.push(next.date);
        if (next.date !== existing.date) {
            filing.filed.instants.push(existing.date);
        }
    }
    return { note: written.note, updatedAt };
});

interface LinkTarget {
    kind: "exact" | "repriced";
    row: TransactionsDoc;
}

const linkTarget = Effect.fn("Banking.linkTarget")(function* linkTarget(filing: Filing, entry: BankEntry) {
    const reader = yield* DatabaseReader;
    const rows = yield* reader
        .table(transactionsTable)
        .index("by_user_and_deletedAt_and_date", (q) =>
            q
                .eq("userId", filing.userId)
                .eq("deletedAt", null)
                .gte("date", entry.date - LINK_SPAN_MS)
                .lte("date", entry.date + LINK_SPAN_MS)
        )
        .collect();
    // A split expense's rows hold only my share; the bank charges the whole table. One bounded read per new
    // entry, since each entry has its own window and the filing has no ledger copy to cache.
    const loans = yield* reader
        .table(transfersTable)
        .index("by_user_and_deletedAt_and_date", (q) =>
            q
                .eq("userId", filing.userId)
                .eq("deletedAt", null)
                .gte("date", entry.date - LINK_SPAN_MS)
                .lte("date", entry.date + LINK_SPAN_MS)
        )
        .collect();
    const lentByEntry = new Map<string, number>();
    for (const loan of loans) {
        if (loan.splitForId == null) {
            continue;
        }
        lentByEntry.set(loan.splitForId, (lentByEntry.get(loan.splitForId) ?? 0) + loan.fromAmount);
    }
    const paidAmount = (row: TransactionsDoc) => row.amount + (lentByEntry.get(row.localId) ?? 0);
    const candidates = rows.filter((row) => {
        if (row.income !== entry.income || row.currency !== entry.currency) {
            return false;
        }
        if (row.deviceId === BANK_DEVICE_ID || (row.feeForId ?? null) !== null) {
            return false;
        }
        return row.accountId == null || filing.filesInto === null || row.accountId === filing.filesInto;
    });
    // Rank first, then read each row's link status only until one is free: a linked row must not cost a query per row.
    // The cache spans the whole filing and the budget bounds one entry, so a page cannot exhaust its index reads.
    let reads = 0;
    const unlinked = (row: TransactionsDoc) => {
        const known = filing.linkedIds.get(row.localId);
        if (known !== undefined) {
            return Effect.succeed(!known);
        }
        if (reads >= LINK_READS_PER_ENTRY) {
            return Effect.succeed(false);
        }
        reads += 1;
        return getByIndex(reader.table(bankEntriesTable).get("by_userId_and_localId", filing.userId, row.localId)).pipe(
            Effect.map((linked) => {
                filing.linkedIds.set(row.localId, linked !== null);
                return linked === null;
            })
        );
    };
    const exact = candidates
        .filter((row) => {
            const span = row.onceRecurring ? LINK_SPAN_MS : EXACT_SPAN_MS;
            return (
                Math.abs(paidAmount(row) - entry.amount) <= LINK_AMOUNT_EPSILON &&
                Math.abs(row.date - entry.date) <= span
            );
        })
        .sort(
            (a, b) =>
                Number(sameMerchant(b.note, entry.note)) - Number(sameMerchant(a.note, entry.note)) ||
                Math.abs(a.date - entry.date) - Math.abs(b.date - entry.date)
        );
    for (const row of exact) {
        if (yield* unlinked(row)) {
            return { kind: "exact" as const, row };
        }
    }
    const repriced = candidates
        .filter((row) => {
            if (!row.onceRecurring || !sameMerchant(row.note, entry.note)) {
                return false;
            }
            const ratio = entry.amount / row.amount;
            return ratio >= SUBSCRIPTION_PRICE_BAND.min && ratio <= SUBSCRIPTION_PRICE_BAND.max;
        })
        .sort((a, b) => Math.abs(a.date - entry.date) - Math.abs(b.date - entry.date));
    for (const row of repriced) {
        if (yield* unlinked(row)) {
            return { kind: "repriced" as const, row };
        }
    }
    return null;
});

const linkEntry = Effect.fn("Banking.linkEntry")(function* linkEntry(
    filing: Filing,
    entry: BankEntry,
    target: LinkTarget
) {
    const { row } = target;
    // A later entry on the same page must not read or link this row again.
    filing.linkedIds.set(row.localId, true);
    const attach = (row.accountId ?? null) === null && filing.filesInto !== null ? filing.filesInto : undefined;
    // The report is the baseline, so a field it already disagreed with stays the user's and one it
    // matched follows later reports; a repriced row was just written to these same amount and date.
    const baseline: WrittenRow = { amount: entry.amount, date: entry.date, note: entry.note };
    if (target.kind === "repriced") {
        yield* rewriteRow(filing, row, { amount: entry.amount, date: entry.date, note: row.note }, attach);
        yield* writeBankRecord(filing, entry, row.localId, null, baseline, "linked");
        return;
    }
    if (attach !== undefined) {
        // Two ticks, as in rewriteRow: a confirm made on the unlinked row ties at one and would drop the link.
        yield* (yield* DatabaseWriter).table(transactionsTable).patch(row._id, {
            accountId: attach,
            seq: filing.seq + filing.filed.written,
            updatedAt: row.updatedAt + 2,
        });
        filing.filed.written += 1;
        filing.filed.instants.push(row.date);
    }
    yield* writeBankRecord(filing, entry, row.localId, null, baseline, "linked");
});

const createCategory = Effect.fn("Banking.createCategory")(function* createCategory(filing: Filing, income: boolean) {
    const localId = yield* keyedLocalId(filing.userId, `bank-category:${income ? "income" : "expense"}`);
    const name = income ? "Income" : "Expenses";
    const known = yield* getByIndex(
        (yield* DatabaseReader).table(categoriesTable).get("by_user_and_localId", filing.userId, localId)
    );
    // The id is the row's sync key, so a second row with it would collide; a live one is reused as the user left it.
    if (known !== null && known.deletedAt === null) {
        const category = {
            income: known.income,
            localId,
            name: known.name,
            parentId: known.parentId,
            sortOrder: known.sortOrder,
        };
        filing.categories.push(category);
        return category;
    }
    const sortOrder = filing.categories.reduce((highest, candidate) => Math.max(highest, candidate.sortOrder), -1) + 1;
    const row = {
        color: null,
        dateCreated: null,
        deletedAt: null,
        deviceId: BANK_DEVICE_ID,
        emoji: null,
        icon: null,
        income,
        localId,
        name,
        parentId: null,
        seq: filing.seq + filing.filed.written,
        sortOrder,
        updatedAt: filing.now,
        userId: filing.userId,
    };
    const writer = yield* DatabaseWriter;
    yield* known === null
        ? writer.table(categoriesTable).insert(row)
        : writer.table(categoriesTable).patch(known._id, {
              deletedAt: null,
              deviceId: BANK_DEVICE_ID,
              income,
              name,
              parentId: null,
              restoredAt: filing.now,
              seq: row.seq,
              sortOrder,
              updatedAt: filing.now,
          });
    filing.filed.written += 1;
    const category = { income, localId, name, parentId: null, sortOrder };
    filing.categories.push(category);
    return category;
});

const fileNewEntry = Effect.fn("Banking.fileNewEntry")(function* fileNewEntry(
    filing: Filing,
    entry: BankEntry,
    localId: string,
    record: BankEntriesDoc | null
) {
    // Only a transaction the bank reports for the first time can claim a row the user already logged.
    if (record === null) {
        const target = yield* linkTarget(filing, entry);
        if (target !== null) {
            yield* linkEntry(filing, entry, target);
            return;
        }
    }
    const rememberedId = filing.remembered.get(`${entry.income ? "in" : "out"}:${fold(entry.note)}`)?.categoryId;
    const categoryId =
        rememberedId ??
        filing.categories.find((candidate) => candidate.income === entry.income && candidate.parentId === null)
            ?.localId ??
        null;
    // A direction with no category at all gets one, so the entry is filed instead of skipped past for good.
    const category =
        filing.categories.find((candidate) => candidate.localId === categoryId) ??
        (yield* createCategory(filing, entry.income));
    const written = yield* entryRow(
        filing.lookup,
        localId,
        {
            accountId: filing.filesInto,
            amount: entry.amount,
            categoryId: category.localId,
            currency: entry.currency,
            date: DateTime.toDate(DateTime.makeUnsafe(entry.date)),
            details: null,
            income: entry.income,
            note: entry.note,
        },
        {
            calendar: zoneCalendar(filing.offsetAt),
            categoryName: category.name,
            currency: entry.currency,
            now: DateTime.toDate(DateTime.makeUnsafe(filing.now)),
        }
    );
    const unreviewed = needsReview(entry.date, filing.now);
    yield* (yield* DatabaseWriter).table(transactionsTable).insert({
        accountId: written.accountId,
        amount: written.amount,
        amountUsd: written.amountUsd,
        categoryId: written.categoryId,
        createdBy: null,
        currency: written.currency,
        customColor: written.customColor,
        date: entry.date,
        day: written.day.getTime(),
        deletedAt: null,
        details: written.details,
        deviceId: BANK_DEVICE_ID,
        emoji: written.emoji,
        exchangeRate: written.exchangeRate,
        exchangeRateType: written.exchangeRateType,
        feeForId: null,
        feeRate: null,
        icon: written.icon,
        imageColor: written.imageColor,
        imageKey: null,
        income: written.income,
        installmentId: null,
        localId,
        month: written.month.getTime(),
        note: written.note,
        onceRecurring: written.onceRecurring,
        paidVia: null,
        receipt: null,
        recurringAnchorDay: written.recurringAnchorDay,
        recurringCoefficient: written.recurringCoefficient,
        recurringEndDate: null,
        recurringType: written.recurringType,
        seq: filing.seq + filing.filed.written,
        transferId: null,
        unreviewed,
        updatedAt: filing.now,
        userId: filing.userId,
    });
    filing.filed.written += 1;
    if (unreviewed) {
        filing.filed.flagged += 1;
    }
    filing.filed.instants.push(entry.date);
    filing.filed.entries.push({
        accountId: written.accountId,
        amount: written.amount,
        categoryId: written.categoryId,
        currency: written.currency,
        date: entry.date,
        income: written.income,
        localId,
        note: written.note,
        updatedAt: filing.now,
    });
    yield* writeBankRecord(filing, entry, localId, record, {
        amount: written.amount,
        categoryId: written.categoryId,
        date: entry.date,
        imageKey: null,
        note: written.note,
        updatedAt: filing.now,
    });
});

const rewriteEntry = Effect.fn("Banking.rewriteEntry")(function* rewriteEntry(
    filing: Filing,
    entry: BankEntry,
    existing: TransactionsDoc,
    record: BankEntriesDoc | null
) {
    // The record is missing after an unlink; the row is already the one this key names, so its edits stay.
    if (record === null) {
        yield* writeBankRecord(filing, entry, existing.localId, record, reportBaseline(entry, existing));
        return;
    }
    const amountOwned = existing.amount !== record.written.amount;
    const dateOwned = existing.date !== record.written.date;
    const noteOwned = existing.note !== record.written.note;
    const amount = amountOwned ? existing.amount : entry.amount;
    const date = dateOwned ? existing.date : entry.date;
    const note = noteOwned ? existing.note : entry.note;
    const rewrote = amount !== existing.amount || date !== existing.date || note !== existing.note;
    const rewritten = rewrote ? yield* rewriteRow(filing, existing, { amount, date, note }) : null;
    // The record is rewritten with this write's stamp, so this is the last moment a user edit can be told apart. A
    // legacy record has no stamp to prove the row is still the bank's, so it stays ineligible from here on.
    const stamped = record.written.updatedAt;
    const userEdited = record.userEdited === true || stamped === undefined || differsFromFiling(record, existing);
    yield* writeBankRecord(
        filing,
        entry,
        existing.localId,
        record,
        {
            amount: amountOwned ? record.written.amount : amount,
            categoryId: existing.categoryId,
            date: dateOwned ? record.written.date : date,
            imageKey: existing.imageKey,
            note: noteOwned ? record.written.note : (rewritten?.note ?? existing.note),
            updatedAt: rewritten?.updatedAt ?? stamped,
        },
        "filed",
        userEdited
    );
});

// A bank void or correction can reach rows a confirmed payment already tombstoned. While nobody has edited the
// transfer since, undoing it is safe: both rows come back, the transfer goes, and the normal filing then applies the
// correction. A transfer the user edited is theirs, so only the record moves.
const undoCardPayment = Effect.fn("Banking.undoCardPayment")(function* undoCardPayment(
    filing: Filing,
    record: BankEntriesDoc
) {
    const { transferId } = record;
    if (transferId === undefined || record.pairedAt === undefined) {
        return null;
    }
    const reader = yield* DatabaseReader;
    const transfer = yield* getByIndex(
        reader.table(transfersTable).get("by_user_and_localId", filing.userId, transferId)
    );
    if (transfer === null || transfer.deletedAt !== null || transfer.updatedAt !== record.pairedAt) {
        return null;
    }
    const records = yield* reader
        .table(bankEntriesTable)
        .index("by_userId_and_transferId", (q) => q.eq("userId", filing.userId).eq("transferId", transferId))
        .take(3);
    if (records.length !== 2) {
        return null;
    }
    const rows = yield* Effect.all(
        records.map((entry) =>
            getByIndex(reader.table(transactionsTable).get("by_user_and_localId", filing.userId, entry.localId))
        ),
        { concurrency: "unbounded" }
    );
    const restored: TransactionsDoc[] = [];
    for (const row of rows) {
        if (row === null || row.deletedAt === null || row.transferId !== transferId) {
            return null;
        }
        restored.push(row);
    }
    const writer = yield* DatabaseWriter;
    const nextSeq = () => filing.seq + filing.filed.written;
    for (const row of restored) {
        yield* writer.table(transactionsTable).patch(row._id, {
            deletedAt: null,
            restoredAt: restoreStamp(row, filing.now),
            seq: nextSeq(),
            transferId: null,
            updatedAt: row.updatedAt + 2,
        });
        filing.filed.written += 1;
        filing.filed.instants.push(row.date);
    }
    yield* writer.table(transfersTable).patch(transfer._id, {
        deletedAt: filing.now,
        seq: nextSeq(),
        updatedAt: transfer.updatedAt + 2,
    });
    filing.filed.written += 1;
    filing.filed.instants.push(transfer.date);
    const stamps = new Map(restored.map((row) => [row.localId, row.updatedAt + 2]));
    for (const entry of records) {
        // The undo bumped each row itself, so the record must move its stamp too or the next report would read the
        // server's own write as a user edit.
        const stamp = stamps.get(entry.localId);
        yield* writer.table(bankEntriesTable).patch(entry._id, {
            pairedAt: undefined,
            pairedDate: undefined,
            transferId: undefined,
            written: stamp === undefined ? entry.written : { ...entry.written, updatedAt: stamp },
        });
        // The rows are the user's again, so the push guard must stop answering for them.
        const converted = yield* getByIndex(
            reader.table(convertedPaymentsTable).get("by_userId_and_localId", filing.userId, entry.localId)
        );
        if (converted !== null) {
            yield* writer.table(convertedPaymentsTable).delete(converted._id);
        }
    }
    return { bankAccountIds: [...new Set(records.map((entry) => entry.bankAccountId))] };
});

// The alertedAt stamp is the throttle and the race guard: a concurrent chunk sees it and schedules nothing.
const alertReviewQueue = Effect.fn("Banking.alertReviewQueue")(function* alertReviewQueue(
    userId: string,
    count: number,
    now: number
) {
    const reader = yield* DatabaseReader;
    // A Convex query reads once, so each pass opens its own.
    const targets = () =>
        reader
            .table(reviewPushTargetsTable)
            .index("by_user_and_device", (q) => q.eq("userId", userId))
            .stream();
    const writer = yield* DatabaseWriter;
    // A switched-off row only holds the throttle, so once its day is up it goes.
    yield* targets().pipe(
        Stream.filter((target) => target.token === undefined && needsReviewAlert(target.alertedAt, now)),
        Stream.take(REVIEW_TARGET_PAGE),
        Stream.runForEach((target) => writer.table(reviewPushTargetsTable).delete(target._id))
    );
    // Filtered while reading so switched-off rows still inside their day can't crowd a live phone off the page.
    const due = yield* targets().pipe(
        Stream.filter((target) => target.token !== undefined && needsReviewAlert(target.alertedAt, now)),
        Stream.take(REVIEW_TARGET_PAGE),
        Stream.runCollect
    );
    if (due.length === 0) {
        return;
    }
    for (const target of due) {
        yield* writer.table(reviewPushTargetsTable).patch(target._id, { alertedAt: now });
    }
    const language = (yield* stateOf(userId))?.language ?? "en";
    yield* (yield* Scheduler).runAfter(Duration.zero, refs.internal.reviewPush.deliver, {
        count,
        ids: due.map((target) => target._id),
        language,
    });
});

interface CardPaymentSide {
    account: AccountsDoc;
    accountId: string;
    amount: number;
    amountUsd: number | null;
    bankAccountId: Id<"bankAccounts">;
    currency: string;
    date: number;
    entry: BankEntriesDoc;
    income: boolean;
    row: TransactionsDoc;
}

interface SurveyReads {
    exhausted: boolean;
    reads: number;
}

const surveyRead = (reads: SurveyReads) => {
    reads.reads += 1;
    if (reads.reads > CARD_PAYMENT_READS) {
        reads.exhausted = true;
    }
    return !reads.exhausted;
};

// Splits, tags, attachments, photos and installment plans never bump the parent's updatedAt, so a row can carry
// one while its stamp still matches. A child fee transaction is the same story from the other side.
const editedLocally = Effect.fn("Banking.editedLocally")(function* editedLocally(
    userId: string,
    row: TransactionsDoc,
    reads: SurveyReads
) {
    if (row.imageKey !== null) {
        return true;
    }
    const reader = yield* DatabaseReader;
    const found = (rows: readonly { deletedAt: number | null }[]) =>
        rows.length >= DEPENDENT_ROWS || rows.some((candidate) => candidate.deletedAt === null);
    if (
        !surveyRead(reads) ||
        found(
            yield* reader
                .table(transactionSplitsTable)
                .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", row.localId))
                .take(DEPENDENT_ROWS)
        )
    ) {
        return true;
    }
    if (
        !surveyRead(reads) ||
        found(
            yield* reader
                .table(transactionTagsTable)
                .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", row.localId))
                .take(DEPENDENT_ROWS)
        )
    ) {
        return true;
    }
    if (
        !surveyRead(reads) ||
        found(
            yield* reader
                .table(transactionAttachmentsTable)
                .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", row.localId))
                .take(DEPENDENT_ROWS)
        )
    ) {
        return true;
    }
    if (
        !surveyRead(reads) ||
        found(
            yield* reader
                .table(transactionPhotosTable)
                .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", row.localId))
                .take(DEPENDENT_ROWS)
        )
    ) {
        return true;
    }
    if (
        !surveyRead(reads) ||
        found(
            yield* reader
                .table(installmentPlansTable)
                .index("by_user_and_transactionId", (q) => q.eq("userId", userId).eq("transactionId", row.localId))
                .take(DEPENDENT_ROWS)
        )
    ) {
        return true;
    }
    return (
        !surveyRead(reads) ||
        found(
            yield* reader
                .table(transactionsTable)
                .index("by_user_and_feeForId", (q) => q.eq("userId", userId).eq("feeForId", row.localId))
                .take(DEPENDENT_ROWS)
        )
    );
});

// The row still says what the bank wrote. A record stamped with the row's updatedAt compares exactly; one without
// the stamp predates it and is ineligible, because its fields cannot prove the user left everything else alone.
const uneditedSinceFiling = Effect.fn("Banking.uneditedSinceFiling")(function* uneditedSinceFiling(
    record: BankEntriesDoc,
    row: TransactionsDoc,
    userId: string,
    reads: SurveyReads
) {
    if (record.userEdited === true) {
        return false;
    }
    const stamp = record.written.updatedAt;
    if (stamp === undefined || row.updatedAt !== stamp) {
        return false;
    }
    return !(yield* editedLocally(userId, row, reads));
});

// The card takes the money in and the funding account pays it out. A debit on the card is a purchase, not a payment.
const samePayment = (outflow: CardPaymentSide, inflow: CardPaymentSide) =>
    outflow.accountId !== inflow.accountId &&
    outflow.currency === inflow.currency &&
    outflow.amount === inflow.amount &&
    Math.abs(outflow.date - inflow.date) <= CARD_PAYMENT_SPAN_MS &&
    toAccountKind(inflow.account.kind) === "liability" &&
    toAccountKind(outflow.account.kind) !== "liability";

// One side of a suggested payment, or null when either the bank record or its ledger row no longer supports it.
const cardPaymentSide = Effect.fn("Banking.cardPaymentSide")(function* cardPaymentSide({
    account,
    bank,
    entry,
    reads,
    row,
    userId,
}: {
    account: AccountsDoc | null;
    bank: BankAccountsDoc | null;
    entry: BankEntriesDoc;
    reads: SurveyReads;
    row: TransactionsDoc | null;
    userId: string;
}) {
    if (account === null || bank === null || row === null) {
        return null;
    }
    const accountId = bank.filesInto ?? null;
    if (account.deletedAt !== null || bank.status !== "active" || accountId === null) {
        return null;
    }
    if (row.accountId !== accountId || row.currency === null || row.deletedAt !== null) {
        return null;
    }
    if (entry.origin !== "filed" || entry.status !== "posted") {
        return null;
    }
    if (!(yield* uneditedSinceFiling(entry, row, userId, reads))) {
        return null;
    }
    return {
        account,
        accountId,
        amount: row.amount,
        amountUsd: row.amountUsd,
        bankAccountId: bank._id,
        currency: row.currency,
        date: row.date,
        entry,
        income: row.income,
        row,
    };
});

interface CardPaymentPair {
    inflow: CardPaymentSide;
    outflow: CardPaymentSide;
}

// The era a restore opens: past the tombstone it lifts, even when this clock is behind the one that deleted it.
const restoreStamp = (row: { deletedAt: number | null; restoredAt?: number | null }, now: number) =>
    Math.max(now, Math.max(row.deletedAt ?? 0, row.restoredAt ?? 0) + 1);

// Reads the entries a payment could pair, then a row only for entries with an equal amount on the other side.
// Any page that fills, or a survey too big to read whole, may hide a twin, so nothing is suggested at all.
const surveyCardPayments = Effect.fn("Banking.surveyCardPayments")(function* surveyCardPayments(
    userId: string,
    now: number
) {
    const reader = yield* DatabaseReader;
    const reads: SurveyReads = { exhausted: false, reads: 0 };
    const bankRows = yield* reader
        .table(bankAccountsTable)
        .index("by_userId", (q) => q.eq("userId", userId))
        .take(CARD_PAYMENT_BANKS);
    // The account page filled: a link it left out could change any pair, so no suggestion is safe.
    if (bankRows.length >= CARD_PAYMENT_BANKS) {
        return [];
    }
    const accountRows = yield* reader
        .table(accountsTable)
        .index("by_user_and_seq", (q) => q.eq("userId", userId))
        .collect();
    const accounts = new Map(
        accountRows.filter((account) => account.deletedAt === null).map((account) => [account.localId, account])
    );
    const since = now - CARD_PAYMENT_WINDOW_MS;
    const until = now + DAY_MS;
    const anchors: { bank: BankAccountsDoc; entry: BankEntriesDoc }[] = [];
    for (const bank of bankRows) {
        if (bank.status !== "active" || (bank.filesInto ?? null) === null) {
            continue;
        }
        const entries = yield* reader
            .table(bankEntriesTable)
            .index("by_bankAccountId_and_date", (q) => q.eq("bankAccountId", bank._id).gte("date", since), "desc")
            .take(CARD_PAYMENT_ROWS);
        // A filled page may hide the twin that made or broke any pair, so no suggestion is safe for any account.
        if (entries.length >= CARD_PAYMENT_ROWS) {
            return [];
        }
        for (const entry of entries) {
            if (
                entry.date > until ||
                entry.origin !== "filed" ||
                entry.status !== "posted" ||
                entry.transferId !== undefined ||
                entry.dismissedAt !== undefined
            ) {
                continue;
            }
            anchors.push({ bank, entry });
        }
    }
    // Direction and currency live on the ledger row, not the record, so the only read-free filter is a shared amount.
    // An amount no other entry reports cannot pair, so its row is never read.
    const amounts = new Map<number, number>();
    for (const { entry } of anchors) {
        amounts.set(entry.amount, (amounts.get(entry.amount) ?? 0) + 1);
    }
    const wanted = anchors.filter(({ entry }) => (amounts.get(entry.amount) ?? 0) > 1);
    const sides = (yield* Effect.all(
        wanted.map(({ bank, entry }) =>
            Effect.gen(function* paymentSide() {
                if (!surveyRead(reads)) {
                    return null;
                }
                const row = yield* getByIndex(
                    reader.table(transactionsTable).get("by_user_and_localId", userId, entry.localId)
                );
                return yield* cardPaymentSide({
                    account: accounts.get(bank.filesInto ?? "") ?? null,
                    bank,
                    entry,
                    reads,
                    row,
                    userId,
                });
            })
        ),
        { concurrency: 16 }
    )).filter((side) => side !== null);
    // A survey that ran out of reads did not see every row it needed, so it cannot vouch for any pair.
    return reads.exhausted ? [] : sides;
});

// A pair is offered only when each side names exactly one counterpart: a second equal credit means the bank moved
// two payments and the app cannot tell which is which.
const cardPaymentPairs = (sides: readonly CardPaymentSide[]): CardPaymentPair[] => {
    const ordered = [...sides].sort((left, right) => left.date - right.date);
    const matches = new Map<string, CardPaymentSide[]>();
    const match = (outflow: CardPaymentSide, inflow: CardPaymentSide) => {
        for (const [side, other] of [
            [outflow, inflow],
            [inflow, outflow],
        ] as const) {
            const known = matches.get(side.entry._id) ?? [];
            known.push(other);
            matches.set(side.entry._id, known);
        }
    };
    for (let index = 0; index < ordered.length; index += 1) {
        const outflow = ordered[index];
        if (outflow === undefined || outflow.income) {
            continue;
        }
        for (let right = index + 1; right < ordered.length; right += 1) {
            const inflow = ordered[right];
            if (inflow === undefined || inflow.date - outflow.date > CARD_PAYMENT_SPAN_MS) {
                break;
            }
            if (inflow.income && samePayment(outflow, inflow)) {
                match(outflow, inflow);
            }
        }
        for (let left = index - 1; left >= 0; left -= 1) {
            const inflow = ordered[left];
            if (inflow === undefined || outflow.date - inflow.date > CARD_PAYMENT_SPAN_MS) {
                break;
            }
            if (inflow.income && samePayment(outflow, inflow)) {
                match(outflow, inflow);
            }
        }
    }
    const pairs: CardPaymentPair[] = [];
    for (const outflow of sides) {
        const [inflow, ...others] = matches.get(outflow.entry._id) ?? [];
        if (outflow.income || inflow === undefined || others.length > 0) {
            continue;
        }
        if ((matches.get(inflow.entry._id) ?? []).length !== 1) {
            continue;
        }
        pairs.push({ inflow, outflow });
    }
    return pairs;
};

// The pair the user confirmed becomes one transfer in place of both rows. Both rows and both bank records keep
// the transfer id, so a later pull leaves the tombstones alone, Recently Deleted hides them, and neither is
// suggested again.
const convertCardPayment = Effect.fn("Banking.convertCardPayment")(function* convertCardPayment({
    inflow,
    now,
    offsetAt,
    outflow,
    seq,
    userId,
}: {
    inflow: CardPaymentSide;
    now: number;
    offsetAt: OffsetAt;
    outflow: CardPaymentSide;
    seq: number;
    userId: string;
}) {
    const writer = yield* DatabaseWriter;
    const localId = yield* keyedLocalId(userId, `bank-transfer:${outflow.entry.key}:${inflow.entry.key}`);
    const note = outflow.row.note.trim() === "" ? inflow.row.note : outflow.row.note;
    const legs = legColumns(
        {
            date: DateTime.toDate(DateTime.makeUnsafe(outflow.date)),
            exchangeRate: 1,
            exchangeRateType: null,
            fromAccountId: outflow.accountId,
            fromAmount: outflow.amount,
            fromCurrency: outflow.currency,
            note,
            toAccountId: inflow.accountId,
            toAmount: inflow.amount,
            toCurrency: inflow.currency,
        },
        outflow.amountUsd,
        inflow.amountUsd,
        { calendar: zoneCalendar(offsetAt), now: DateTime.toDate(DateTime.makeUnsafe(now)) }
    );
    let written = 0;
    for (const side of [outflow, inflow]) {
        yield* writer.table(transactionsTable).patch(side.row._id, {
            deletedAt: now,
            seq: seq + written,
            transferId: localId,
            updatedAt: side.row.updatedAt + 2,
        });
        // Backend-only, so a disconnect that deletes the bank entry cannot take the conversion with it.
        const converted = yield* getByIndex(
            (yield* DatabaseReader).table(convertedPaymentsTable).get("by_userId_and_localId", userId, side.row.localId)
        );
        yield* converted === null
            ? writer.table(convertedPaymentsTable).insert({
                  localId: side.row.localId,
                  transferId: localId,
                  userId,
              })
            : writer.table(convertedPaymentsTable).patch(converted._id, { transferId: localId });
        written += 1;
    }
    const transfer = {
        ...legs,
        createdBy: null,
        date: legs.date.getTime(),
        dateCreated: now,
        day: legs.day.getTime(),
        deletedAt: null,
        deviceId: BANK_DEVICE_ID,
        localId,
        month: legs.month.getTime(),
        seq: seq + written,
        updatedAt: now,
        userId,
    };
    // An undone conversion leaves its transfer tombstoned under the same key, so a second confirm revives it.
    const known = yield* getByIndex(
        (yield* DatabaseReader).table(transfersTable).get("by_user_and_localId", userId, localId)
    );
    const fields =
        known === null || known.deletedAt === null ? transfer : { ...transfer, restoredAt: restoreStamp(known, now) };
    yield* known === null
        ? writer.table(transfersTable).insert(transfer)
        : writer.table(transfersTable).patch(known._id, fields);
    written += 1;
    const paired = { pairedAt: now, pairedDate: legs.date.getTime(), transferId: localId };
    yield* writer.table(bankEntriesTable).patch(outflow.entry._id, paired);
    yield* writer.table(bankEntriesTable).patch(inflow.entry._id, paired);
    return { highestSeq: seq + written - 1, instants: [outflow.date, inflow.date], written };
});

const cardPayments = FunctionImpl.make(
    spec,
    "cardPayments",
    Effect.fn("Banking.cardPayments")(
        function* cardPayments({ now }) {
            const ctx = yield* QueryCtx;
            const userId = yield* requireUserId(ctx);
            const suggestions = cardPaymentPairs(yield* surveyCardPayments(userId, now)).map(({ inflow, outflow }) => ({
                currency: outflow.currency,
                inflow: {
                    accountId: inflow.accountId,
                    amount: inflow.amount,
                    date: inflow.date,
                    localId: inflow.row.localId,
                },
                outflow: {
                    accountId: outflow.accountId,
                    amount: outflow.amount,
                    date: outflow.date,
                    localId: outflow.row.localId,
                },
            }));
            return suggestions
                .sort((left, right) => right.outflow.date - left.outflow.date)
                .slice(0, CARD_PAYMENT_LIMIT);
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const confirmCardPayment = FunctionImpl.make(
    spec,
    "confirmCardPayment",
    Effect.fn("Banking.confirmCardPayment")(
        function* confirmCardPayment({ inflowAmount, inflowDate, inflowId, outflowAmount, outflowDate, outflowId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            if ((yield* deletingAccount(userId)) || inflowId === outflowId) {
                return { kind: "changed" as const };
            }
            // Revalidate against the same survey the query reads: dismissal, the server's 45-day window, direction,
            // the tolerated clock skew and uniqueness all have to still say this is the one pair.
            const now = yield* Clock.currentTimeMillis;
            const pair = cardPaymentPairs(yield* surveyCardPayments(userId, now)).find(
                (candidate) => candidate.outflow.row.localId === outflowId && candidate.inflow.row.localId === inflowId
            );
            if (pair === undefined) {
                return { kind: "changed" as const };
            }
            // The sheet froze what it showed; a leg the bank or a device corrected since is not the one it confirmed.
            if (
                pair.outflow.amount !== outflowAmount ||
                pair.outflow.date !== outflowDate ||
                pair.inflow.amount !== inflowAmount ||
                pair.inflow.date !== inflowDate
            ) {
                return { kind: "changed" as const };
            }
            const counter = yield* seqCounter(userId);
            const converted = yield* convertCardPayment({
                inflow: pair.inflow,
                now,
                offsetAt: (yield* storedZone(userId)) ?? (yield* newestRowOffset(userId)),
                outflow: pair.outflow,
                seq: counter.nextSeq,
                userId,
            });
            yield* counter.advanceTo(counter.nextSeq + converted.written);
            const writer = yield* DatabaseWriter;
            for (const bankAccountId of new Set([pair.outflow.bankAccountId, pair.inflow.bankAccountId])) {
                yield* writer.table(bankAccountsTable).patch(bankAccountId, { filedSeq: converted.highestSeq });
            }
            yield* scheduleCellRefresh(userId, counter.cells, converted.instants);
            yield* scheduleBudgetAlertCheck(userId);
            return { kind: "done" as const };
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

const dismissCardPayment = FunctionImpl.make(
    spec,
    "dismissCardPayment",
    Effect.fn("Banking.dismissCardPayment")(
        function* dismissCardPayment({ inflowId, outflowId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            if ((yield* deletingAccount(userId)) || inflowId === outflowId) {
                return false;
            }
            const reader = yield* DatabaseReader;
            const records: BankEntriesDoc[] = [];
            for (const localId of [outflowId, inflowId]) {
                const record = yield* getByIndex(
                    reader.table(bankEntriesTable).get("by_userId_and_localId", userId, localId)
                );
                if (record === null || record.origin !== "filed" || record.transferId !== undefined) {
                    return false;
                }
                records.push(record);
            }
            const now = yield* Clock.currentTimeMillis;
            const writer = yield* DatabaseWriter;
            for (const record of records) {
                yield* writer.table(bankEntriesTable).patch(record._id, { dismissedAt: now });
            }
            return true;
        },
        Effect.catchTags({ Unauthenticated: dieAsConvexError }),
        Effect.orDie
    )
);

// The pairing window is a rule about the two bank dates, so a correction that moves a leg past it invalidates the
// conversion just as a void or an amount change does.
const pairedLegOutOfSpan = Effect.fn("Banking.pairedLegOutOfSpan")(function* pairedLegOutOfSpan(
    filing: Filing,
    record: BankEntriesDoc,
    entry: BankEntry
) {
    if (record.transferId === undefined) {
        return false;
    }
    const sibling = (yield* (yield* DatabaseReader)
        .table(bankEntriesTable)
        .index("by_userId_and_transferId", (q) => q.eq("userId", filing.userId).eq("transferId", record.transferId))
        .take(3)).find((candidate) => candidate.localId !== record.localId);
    return sibling !== undefined && Math.abs(entry.date - sibling.date) > CARD_PAYMENT_SPAN_MS;
});

// A report the conversion no longer matches. "none" leaves the record alone, "kept" means the transfer is the
// user's so only the record moves, and "reopened" hands back the restored row and cleared record.
const reopenIfInvalidated = Effect.fn("Banking.reopenIfInvalidated")(function* reopenIfInvalidated(
    filing: Filing,
    record: BankEntriesDoc | null,
    entry: BankEntry,
    localId: string
) {
    if (record === null || record.transferId === undefined) {
        return { kind: "none" as const };
    }
    const invalidated =
        entry.status === "void" || entry.amount !== record.amount || (yield* pairedLegOutOfSpan(filing, record, entry));
    if (!invalidated) {
        return { kind: "none" as const };
    }
    const undone = yield* undoCardPayment(filing, record);
    if (undone === null) {
        return { kind: "kept" as const, written: record.written };
    }
    const reader = yield* DatabaseReader;
    return {
        bankAccountIds: undone.bankAccountIds,
        existing: yield* getByIndex(reader.table(transactionsTable).get("by_user_and_localId", filing.userId, localId)),
        kind: "reopened" as const,
        record: { ...record, pairedAt: undefined, pairedDate: undefined, transferId: undefined },
    };
});

// The counter, the bank accounts a page touched and the rows it wrote: one tail shared by every filing pass.
const finishFiling = Effect.fn("Banking.finishFiling")(function* finishFiling(
    filing: Filing,
    counter: Effect.Success<ReturnType<typeof seqCounter>>,
    affected: ReadonlySet<Id<"bankAccounts">>
) {
    if (filing.filed.written > 0) {
        yield* counter.advanceTo(counter.nextSeq + filing.filed.written);
        for (const bankAccountId of affected) {
            yield* (yield* DatabaseWriter)
                .table(bankAccountsTable)
                .patch(bankAccountId, { filedSeq: filing.seq + filing.filed.written - 1 });
        }
        yield* scheduleCellRefresh(filing.userId, counter.cells, filing.filed.instants);
        yield* emitEntriesFiled(filing.userId, filing.filed.entries, filing.now);
        yield* scheduleBudgetAlertCheck(filing.userId);
    }
    if (filing.filed.flagged > 0) {
        yield* alertReviewQueue(filing.userId, filing.filed.flagged, filing.now);
    }
});

const fileTransactions = FunctionImpl.make(
    spec,
    "fileTransactions",
    Effect.fn("Banking.fileTransactions")(function* fileTransactions({ id, lease, txs }) {
        const ctx = yield* MutationCtx;
        const reader = yield* DatabaseReader;
        const row = yield* getById(reader.table(bankAccountsTable).get(id));
        if (row === null || row.pullLease?.token !== lease || (yield* deletingAccount(row.userId))) {
            return false;
        }
        // No synced ledger means no categories or accounts to file into; the cursor stays so a link finishes later.
        const state = yield* getByIndex(reader.table(syncStateTable).get("by_user", row.userId));
        if (state === null) {
            return false;
        }
        const [categoryRows, accountRows] = yield* Effect.all(
            [
                reader
                    .table(categoriesTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", row.userId))
                    .collect(),
                reader
                    .table(accountsTable)
                    .index("by_user_and_seq", (q) => q.eq("userId", row.userId))
                    .collect(),
            ],
            { concurrency: "unbounded" }
        );
        const categories = categoryRows.filter((category) => category.deletedAt === null);
        // Filing now would drop every entry and the cursor would move past them for good.
        if (categories.length === 0) {
            return false;
        }
        const remembered = categoryMemory(
            (yield* reader
                .table(transactionsTable)
                .index("by_user_and_seq", (q) => q.eq("userId", row.userId), "desc")
                .take(MEMORY_WINDOW)).filter(
                (entry) =>
                    entry.categoryId !== null && categories.some((category) => category.localId === entry.categoryId)
            )
        );
        const filesInto = row.filesInto ?? null;
        const into =
            filesInto === null
                ? null
                : (accountRows.find((account) => account.localId === filesInto && account.deletedAt === null) ?? null);
        const counter = yield* seqCounter(row.userId);
        const filing: Filing = {
            bankAccountId: id,
            categories,
            filed: { entries: [], flagged: 0, instants: [], written: 0 },
            filesInto: into?.localId ?? null,
            ledgerCurrency: (yield* setting(row.userId, "currency")) ?? "USD",
            linkedIds: new Map<string, boolean>(),
            lookup: (quote, rateType, day) =>
                Effect.promise(() =>
                    ctx.db
                        .query("exchangeRates")
                        .withIndex("by_quote_and_rateType_and_date", (q) =>
                            q.eq("quote", quote).eq("rateType", rateType).lte("date", day)
                        )
                        .order("desc")
                        .first()
                ),
            now: yield* Clock.currentTimeMillis,
            offsetAt: (yield* storedZone(row.userId)) ?? (yield* newestRowOffset(row.userId)),
            remembered,
            seq: counter.nextSeq,
            userId: row.userId,
        };

        const affected = new Set<Id<"bankAccounts">>([id]);
        for (const tx of txs) {
            const entry = toBankEntry(row.provider, tx);
            if (entry === null) {
                continue;
            }
            let record = yield* getByIndex(reader.table(bankEntriesTable).get("by_userId", row.userId, entry.key));
            if (record !== null && recordMatches(record, entry)) {
                continue;
            }
            // A linked record names the user's own row; only a row the server filed lives under the key's id.
            const localId = record === null ? yield* keyedLocalId(row.userId, entry.key) : record.localId;
            let existing = yield* getByIndex(
                reader.table(transactionsTable).get("by_user_and_localId", row.userId, localId)
            );
            const reopened = yield* reopenIfInvalidated(filing, record, entry, localId);
            if (reopened.kind === "kept") {
                yield* writeBankRecord(filing, entry, localId, record, reopened.written);
                continue;
            }
            if (reopened.kind === "reopened") {
                const { bankAccountIds, existing: restored, record: nextRecord } = reopened;
                record = nextRecord;
                existing = restored;
                for (const bankAccountId of bankAccountIds) {
                    affected.add(bankAccountId);
                }
            }
            if (entry.status === "void") {
                const tombstone = record === null || record.origin !== "linked";
                if (tombstone && existing !== null && existing.deletedAt === null) {
                    yield* (yield* DatabaseWriter).table(transactionsTable).patch(existing._id, {
                        deletedAt: filing.now,
                        seq: filing.seq + filing.filed.written,
                    });
                    filing.filed.written += 1;
                    filing.filed.instants.push(existing.date);
                }
                if (record !== null) {
                    yield* writeBankRecord(filing, entry, localId, record, record.written);
                } else if (existing !== null) {
                    yield* writeBankRecord(filing, entry, localId, record, reportBaseline(entry, existing));
                }
                continue;
            }
            // A row the user deleted stays deleted; only the record moves so a later bank edit is judged against it.
            if (existing !== null && existing.deletedAt !== null) {
                yield* writeBankRecord(
                    filing,
                    entry,
                    localId,
                    record,
                    record?.written ?? reportBaseline(entry, existing)
                );
                continue;
            }
            yield* existing === null
                ? fileNewEntry(filing, entry, localId, record)
                : rewriteEntry(filing, entry, existing, record);
        }

        yield* finishFiling(filing, counter, affected);
        return true;
    }, Effect.orDie)
);

const releasePull = FunctionImpl.make(
    spec,
    "releasePull",
    Effect.fn("Banking.releasePull")(function* releasePull({ id, lease }) {
        const reader = yield* DatabaseReader;
        const row = yield* getById(reader.table(bankAccountsTable).get(id));
        if (row === null || row.pullLease?.token !== lease) {
            return null;
        }
        const again = row.pullAgain === true;
        yield* (yield* DatabaseWriter).table(bankAccountsTable).patch(id, {
            pullAgain: undefined,
            pullLease: undefined,
        });
        if (again) {
            yield* (yield* Scheduler).runAfter(Duration.zero, refs.internal.banking.pull, { id });
        }
        return null;
    }, Effect.orDie)
);

const advanceCursor = FunctionImpl.make(
    spec,
    "advanceCursor",
    Effect.fn("Banking.advanceCursor")(function* advanceCursor({ from, historyComplete, id, lease, refreshedAt, to }) {
        const reader = yield* DatabaseReader;
        const row = yield* getById(reader.table(bankAccountsTable).get(id));
        if (row === null || row.pullLease?.token !== lease || (row.cursor ?? null) !== from) {
            return false;
        }
        const again = row.pullAgain === true;
        let patch: PatchValue<Document.Document<typeof databaseSchema, "bankAccounts">> = {
            cursor: to ?? undefined,
            historyComplete,
            pullAgain: undefined,
            pullLease: undefined,
            pulledAt: yield* Clock.currentTimeMillis,
        };
        if (refreshedAt !== null) {
            patch = { ...patch, transactionsAsOf: refreshedAt };
        }
        yield* (yield* DatabaseWriter).table(bankAccountsTable).patch(id, patch);
        yield* anchorOpening(id);
        if (again) {
            yield* (yield* Scheduler).runAfter(Duration.zero, refs.internal.banking.pull, { id });
        }
        return true;
    }, Effect.orDie)
);

const setStatus = FunctionImpl.make(
    spec,
    "setStatus",
    Effect.fn("Banking.setStatus")(function* setStatus({ id, status }) {
        const row = yield* getById((yield* DatabaseReader).table(bankAccountsTable).get(id));
        if (row !== null) {
            yield* (yield* DatabaseWriter).table(bankAccountsTable).patch(id, { status });
        }
        return null;
    }, Effect.orDie)
);

const saveAccountState = FunctionImpl.make(
    spec,
    "saveAccountState",
    Effect.fn("Banking.saveAccountState")(function* saveAccountState({ balance, balances, id, status }) {
        const row = yield* getById((yield* DatabaseReader).table(bankAccountsTable).get(id));
        if (row !== null) {
            yield* (yield* DatabaseWriter).table(bankAccountsTable).patch(id, {
                balance: nextBalance(row.balance ?? null, balance, { balances, status }),
                balances,
                status,
            });
            yield* anchorOpening(id);
        }
        return null;
    }, Effect.orDie)
);

const dropBankEntriesBatch = Effect.fn("Banking.dropBankEntriesBatch")(function* dropBankEntriesBatch(
    bankAccountId: Id<"bankAccounts">
) {
    const reader = yield* DatabaseReader;
    const writer = yield* DatabaseWriter;
    const queued = yield* reader
        .table(bankEntriesTable)
        .index("by_bankAccountId", (q) => q.eq("bankAccountId", bankAccountId))
        .take(PURGE_BATCH);
    for (const entry of queued) {
        yield* writer.table(bankEntriesTable).delete(entry._id);
    }
    if (queued.length >= PURGE_BATCH) {
        yield* (yield* Scheduler).runAfter(Duration.zero, refs.internal.banking.dropBankEntries, {
            bankAccountId,
        });
    }
});

const dropBankEntries = FunctionImpl.make(
    spec,
    "dropBankEntries",
    Effect.fn("Banking.dropBankEntries")(function* dropBankEntries({ bankAccountId }) {
        yield* dropBankEntriesBatch(bankAccountId);
        return null;
    }, Effect.orDie)
);

const removeAccount = FunctionImpl.make(
    spec,
    "removeAccount",
    Effect.fn("Banking.removeAccount")(function* removeAccount({ id }) {
        const row = yield* getById((yield* DatabaseReader).table(bankAccountsTable).get(id));
        if (row !== null) {
            yield* (yield* DatabaseWriter).table(bankAccountsTable).delete(id);
        }
        yield* dropBankEntriesBatch(id);
        return null;
    }, Effect.orDie)
);

// Check and removal commit together: a racing unlink of the last sibling sees this row gone and calls the provider.
// Worst case is an extra call if a link lands between check and call, never a missed one.
const detachAccount = FunctionImpl.make(
    spec,
    "detachAccount",
    Effect.fn("Banking.detachAccount")(function* detachAccount({ id }) {
        const reader = yield* DatabaseReader;
        const row = yield* getById(reader.table(bankAccountsTable).get(id));
        if (row === null || row.connection === undefined) {
            return true;
        }
        const siblings = yield* reader
            .table(bankAccountsTable)
            .index("by_provider_and_connection", (q) =>
                q.eq("provider", row.provider).eq("connection", row.connection ?? "")
            )
            .take(CONNECTION_ROWS);
        // A disconnected sibling no longer holds the provider connection open.
        if (!siblings.some((sibling) => sibling._id !== id && sibling.status !== "disconnected")) {
            return true;
        }
        yield* (yield* DatabaseWriter).table(bankAccountsTable).delete(id);
        yield* dropBankEntriesBatch(id);
        return false;
    }, Effect.orDie)
);

const onEvent = FunctionImpl.make(
    spec,
    "onEvent",
    Effect.fn("Banking.onEvent")(function* onEvent({ accountId, connection, kind, provider }) {
        const reader = yield* DatabaseReader;
        let rows: readonly (BankAccountsDoc | null)[] = [];
        if (accountId !== undefined) {
            rows = [
                yield* getByIndex(
                    reader.table(bankAccountsTable).get("by_provider_and_accountId", provider, accountId)
                ),
            ];
        } else if (connection !== undefined) {
            rows = yield* reader
                .table(bankAccountsTable)
                .index("by_provider_and_connection", (q) => q.eq("provider", provider).eq("connection", connection))
                .take(CONNECTION_ROWS);
        }
        const scheduler = yield* Scheduler;
        for (const row of rows) {
            if (row === null || (yield* deletingAccount(row.userId))) {
                continue;
            }
            yield* kind === "transactions"
                ? scheduler.runAfter(Duration.zero, refs.internal.banking.pull, { id: row._id })
                : scheduler.runAfter(Duration.zero, refs.internal.banking.refreshAccount, { id: row._id });
        }
        return null;
    }, Effect.orDie)
);

const pull = FunctionImpl.make(
    spec,
    "pull",
    Effect.fn("Banking.pull")(
        function* pull({ id }) {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const target = yield* runQuery(refs.internal.banking.pullTarget, { id });
            if (target === null || target.status !== "active") {
                return null;
            }
            const access = yield* runQuery(refs.internal.banking.accessFor, { userId: target.userId });
            if (access !== "allowed") {
                return null;
            }
            const configured = yield* configuredClients();
            const match = configured.find(({ name }) => name === target.provider);
            if (match === undefined) {
                return null;
            }
            const lease = yield* runMutation(refs.internal.banking.claimPull, { id });
            if (lease === null) {
                return null;
            }
            // Read the cursor under the lease: another pull may have moved it since the first read.
            const cursor = (yield* runQuery(refs.internal.banking.pullTarget, { id }))?.cursor ?? null;
            let advanced = false;
            return yield* Effect.gen(function* pullClaimed() {
                const outcome = yield* match.client
                    .transactions(yield* accountRef(target), Option.fromNullishOr(cursor))
                    .pipe(
                        Effect.map((page) => ({ kind: "page" as const, page })),
                        Effect.catchTags({
                            BankingError: (error) => {
                                if (error.reason === "relink" || error.reason === "disconnected") {
                                    return runMutation(refs.internal.banking.setStatus, {
                                        id,
                                        status: error.reason,
                                    }).pipe(Effect.as({ kind: "stopped" as const }));
                                }
                                return Console.warn("[banking] transaction pull failed", error).pipe(
                                    Effect.as({ kind: "stopped" as const })
                                );
                            },
                        })
                    );
                if (outcome.kind !== "page") {
                    return null;
                }
                // File before moving the cursor: a crash between the two replays the page instead of losing it.
                for (let start = 0; start < outcome.page.transactions.length; start += WRITE_CHUNK) {
                    const filed = yield* runMutation(refs.internal.banking.fileTransactions, {
                        id,
                        lease,
                        txs: outcome.page.transactions.slice(start, start + WRITE_CHUNK),
                    });
                    if (!filed) {
                        return null;
                    }
                }
                advanced = yield* runMutation(refs.internal.banking.advanceCursor, {
                    from: cursor,
                    historyComplete: outcome.page.historyComplete,
                    id,
                    lease,
                    refreshedAt: Option.getOrNull(outcome.page.refreshedAt),
                    to: Option.getOrNull(outcome.page.cursor),
                });
                return null;
            }).pipe(
                // A defect after the claim must not keep the account leased for ten minutes.
                Effect.ensuring(
                    Effect.suspend(() =>
                        advanced
                            ? Effect.void
                            : runMutation(refs.internal.banking.releasePull, { id, lease }).pipe(Effect.orDie)
                    )
                )
            );
        },
        Effect.provide(outboundHttp),
        Effect.orDie
    )
);

const refreshAccount = FunctionImpl.make(
    spec,
    "refreshAccount",
    Effect.fn("Banking.refreshAccount")(
        function* refreshAccount({ id }) {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const target = yield* runQuery(refs.internal.banking.pullTarget, { id });
            if (target === null || (yield* runQuery(refs.internal.banking.deleting, { userId: target.userId }))) {
                return null;
            }
            const configured = yield* configuredClients();
            const match = configured.find(({ name }) => name === target.provider);
            if (match === undefined) {
                return null;
            }
            const account = yield* match.client.account(yield* accountRef(target)).pipe(
                Effect.catchTags({
                    BankingError: (error) => {
                        if (error.reason === "relink" || error.reason === "disconnected") {
                            return runMutation(refs.internal.banking.setStatus, { id, status: error.reason }).pipe(
                                Effect.as(null)
                            );
                        }
                        return Console.warn("[banking] account refresh failed", error).pipe(Effect.as(null));
                    },
                })
            );
            if (account === null) {
                return null;
            }
            yield* runMutation(refs.internal.banking.saveAccountState, {
                balance: account.balance,
                balances: account.balances,
                id,
                status: account.status,
            });
            if (target.status !== "active" && account.status === "active") {
                const scheduler = yield* Scheduler;
                yield* scheduler.runAfter(Duration.zero, refs.internal.banking.pull, { id });
            }
            return null;
        },
        Effect.provide(outboundHttp),
        Effect.orDie
    )
);

const encodeSubscriber = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

// False when RevenueCat is set up but did not answer, so the mirror may predate `banking`.
const refreshMirror = Effect.fn("Banking.refreshMirror")(function* refreshMirror(userId: string) {
    if (Option.isNone(yield* revenueCatSecretKey)) {
        return true;
    }
    const subscriber = yield* storeSubscriber(userId);
    if (subscriber === null) {
        yield* Console.error(`[banking] ${userId} was not re-mirrored`);
        return false;
    }
    const { runMutation } = yield* MutationRunner;
    yield* runMutation(refs.internal.revenuecat.mirrorSubscriber, {
        appUserId: userId,
        subscriber: encodeSubscriber(subscriber),
    });
    return true;
});

const requestBalance = FunctionImpl.make(
    spec,
    "requestBalance",
    Effect.fn("Banking.requestBalance")(
        function* requestBalance({ id }) {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const target = yield* runQuery(refs.internal.banking.pullTarget, { id });
            if (
                target === null ||
                target.status !== "active" ||
                (yield* runQuery(refs.internal.banking.deleting, { userId: target.userId }))
            ) {
                return null;
            }
            const configured = yield* configuredClients();
            const match = configured.find(({ name }) => name === target.provider);
            if (match === undefined) {
                return null;
            }
            const refreshed = yield* match.client.refreshBalance(yield* accountRef(target)).pipe(
                Effect.catchTags({
                    BankingError: (error) => {
                        if (error.reason === "relink" || error.reason === "disconnected") {
                            return runMutation(refs.internal.banking.setStatus, { id, status: error.reason }).pipe(
                                Effect.as(Option.none<BankAccount>())
                            );
                        }
                        // `rejected` means the provider has no refresh to give yet, which is not a failure to report.
                        return error.reason === "rejected"
                            ? Effect.succeed(Option.none<BankAccount>())
                            : Console.warn("[banking] balance refresh failed", error).pipe(
                                  Effect.as(Option.none<BankAccount>())
                              );
                    },
                })
            );
            // A provider whose balance rides the account read returns the snapshot here, so it lands like an event.
            if (Option.isSome(refreshed)) {
                const account = refreshed.value;
                yield* runMutation(refs.internal.banking.saveAccountState, {
                    balance: account.balance,
                    balances: account.balances,
                    id,
                    status: account.status,
                });
            }
            return null;
        },
        Effect.provide(outboundHttp),
        Effect.orDie
    )
);

const lapsed = FunctionImpl.make(
    spec,
    "lapsed",
    Effect.fn("Banking.lapsed")(function* lapsed({ cursor }) {
        const ctx = yield* QueryCtx;
        const page = yield* (yield* DatabaseReader)
            .table(bankAccountsTable)
            .index("by_creation_time")
            .paginate({ cursor, numItems: LAPSED_SCAN });
        const configured = yield* configuredClients();
        const allowedByUser = new Map<string, boolean>();
        const ids = [];
        for (const row of page.page) {
            if (row.status === "disconnected") {
                continue;
            }
            const known = allowedByUser.get(row.userId);
            const allowed = known ?? (yield* accessForUser(ctx, row.userId, configured)) === "allowed";
            allowedByUser.set(row.userId, allowed);
            if (!allowed) {
                ids.push(row._id);
            }
        }
        return { cursor: page.isDone ? null : page.continueCursor, ids };
    }, Effect.orDie)
);

const sweep = FunctionImpl.make(
    spec,
    "sweep",
    Effect.fn("Banking.sweep")(
        function* sweep({ cursor }) {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const { cursor: next, ids } = yield* runQuery(refs.internal.banking.lapsed, { cursor });
            // Queue the next page before any disconnect: a page that fails halfway must not strand the rest.
            if (next !== null) {
                yield* (yield* Scheduler).runAfter(Duration.zero, refs.internal.banking.sweep, { cursor: next });
            }
            const configured = yield* configuredClients();
            const refreshed = new Map<string, boolean>();
            for (const id of ids) {
                const target = yield* runQuery(refs.internal.banking.pullTarget, { id });
                if (target === null) {
                    continue;
                }
                // A renewal between lapsed and sweep, or a mirror that predates `banking`, must not cost a link.
                const fresh = refreshed.get(target.userId) ?? (yield* refreshMirror(target.userId));
                refreshed.set(target.userId, fresh);
                if (!fresh) {
                    continue;
                }
                if ((yield* runQuery(refs.internal.banking.accessFor, { userId: target.userId })) === "allowed") {
                    continue;
                }
                const match = configured.find(({ name }) => name === target.provider);
                if (match === undefined) {
                    yield* Console.warn(`[banking] cannot disconnect ${target.provider}: not configured`);
                    continue;
                }
                // A connection shared with a row that stays linked must not be ended at the provider.
                const last = yield* runMutation(refs.internal.banking.detachAccount, { id });
                if (!last) {
                    continue;
                }
                const disconnected = yield* match.client.disconnect(yield* accountRef(target)).pipe(
                    Effect.as(true),
                    Effect.catchTags({
                        BankingError: (error) =>
                            isAlreadyDisconnected(error)
                                ? Effect.succeed(true)
                                : Console.warn("[banking] disconnect failed", error).pipe(Effect.as(false)),
                    })
                );
                if (disconnected) {
                    yield* runMutation(refs.internal.banking.removeAccount, { id });
                }
            }
            return null;
        },
        Effect.provide(outboundHttp),
        Effect.orDie
    )
);

const linkedUsers = FunctionImpl.make(
    spec,
    "linkedUsers",
    Effect.fn("Banking.linkedUsers")(function* linkedUsers({ cursor }) {
        const page = yield* (yield* DatabaseReader)
            .table(bankAccountsTable)
            .index("by_creation_time")
            .paginate({ cursor, numItems: LAPSED_SCAN });
        const linked = page.page.filter((row) => row.status !== "disconnected").map((row) => row.userId);
        return { cursor: page.isDone ? null : page.continueCursor, userIds: [...new Set(linked)] };
    }, Effect.orDie)
);

// Run once RevenueCat grants `banking`, before BANKING_ENTITLEMENT is set, so bank access is right in the app
// from the flip. The sweep reads RevenueCat again itself before it cuts any link.
const remirrorLinked = FunctionImpl.make(
    spec,
    "remirrorLinked",
    Effect.fn("Banking.remirrorLinked")(
        function* remirrorLinked({ cursor }) {
            const { runQuery } = yield* QueryRunner;
            const { cursor: next, userIds } = yield* runQuery(refs.internal.banking.linkedUsers, { cursor });
            if (next !== null) {
                yield* (yield* Scheduler).runAfter(Duration.zero, refs.internal.banking.remirrorLinked, {
                    cursor: next,
                });
            }
            for (const userId of userIds) {
                yield* refreshMirror(userId);
            }
            return null;
        },
        Effect.provide(outboundHttp),
        Effect.orDie
    )
);

const institutionFor = FunctionImpl.make(
    spec,
    "institutionFor",
    Effect.fn("Banking.institutionFor")(function* institutionFor({ id }) {
        const row = yield* getById((yield* DatabaseReader).table(bankInstitutionsTable).get(id));
        if (row === null) {
            return null;
        }
        return {
            institution: {
                catchAll: row.catchAll,
                country: row.country,
                id: row.externalId,
                logo: row.logo,
                name: row.name,
            },
            provider: row.provider,
            retired: row.retired,
        };
    }, Effect.orDie)
);

const countInstitutionUse = FunctionImpl.make(
    spec,
    "countInstitutionUse",
    Effect.fn("Banking.countInstitutionUse")(function* countInstitutionUse({ id }) {
        const row = yield* getById((yield* DatabaseReader).table(bankInstitutionsTable).get(id));
        if (row !== null) {
            yield* (yield* DatabaseWriter).table(bankInstitutionsTable).patch(id, { popularity: row.popularity + 1 });
        }
        return null;
    }, Effect.orDie)
);

const beginInstitutionSync = FunctionImpl.make(
    spec,
    "beginInstitutionSync",
    Effect.fn("Banking.beginInstitutionSync")(function* beginInstitutionSync({ provider, seenAt }) {
        const reader = yield* DatabaseReader;
        const existing = yield* getByIndex(reader.table(bankInstitutionSyncsTable).get("by_provider", provider));
        if (existing !== null && existing.seenAt >= seenAt) {
            return false;
        }
        const writer = yield* DatabaseWriter;
        yield* existing === null
            ? writer.table(bankInstitutionSyncsTable).insert({ provider, seenAt })
            : writer.table(bankInstitutionSyncsTable).patch(existing._id, { seenAt });
        return true;
    }, Effect.orDie)
);

const saveInstitutions = FunctionImpl.make(
    spec,
    "saveInstitutions",
    Effect.fn("Banking.saveInstitutions")(function* saveInstitutions({ institutions, provider, seenAt }) {
        const reader = yield* DatabaseReader;
        const generation = yield* getByIndex(reader.table(bankInstitutionSyncsTable).get("by_provider", provider));
        if (generation !== null && generation.seenAt > seenAt) {
            return false;
        }
        const writer = yield* DatabaseWriter;
        for (const institution of institutions) {
            const existing = yield* getByIndex(
                reader
                    .table(bankInstitutionsTable)
                    .get("by_provider_and_externalId_and_country", provider, institution.id, institution.country)
            );
            if (existing === null) {
                yield* writer.table(bankInstitutionsTable).insert({
                    catchAll: institution.catchAll,
                    country: institution.country,
                    externalId: institution.id,
                    logo: institution.logo,
                    name: institution.name,
                    popularity: 0,
                    provider,
                    retired: false,
                    seenAt,
                });
                continue;
            }
            // An older run must not overwrite or revive what a newer run already wrote.
            if (existing.seenAt > seenAt) {
                continue;
            }
            yield* writer.table(bankInstitutionsTable).patch(existing._id, {
                catchAll: institution.catchAll,
                country: institution.country,
                logo: institution.logo,
                name: institution.name,
                retired: false,
                seenAt,
            });
        }
        return true;
    }, Effect.orDie)
);

const retireInstitutions = FunctionImpl.make(
    spec,
    "retireInstitutions",
    Effect.fn("Banking.retireInstitutions")(function* retireInstitutions({ cursor, provider, seenAt }) {
        const reader = yield* DatabaseReader;
        const generation = yield* getByIndex(reader.table(bankInstitutionSyncsTable).get("by_provider", provider));
        if (generation !== null && generation.seenAt > seenAt) {
            return null;
        }
        const writer = yield* DatabaseWriter;
        const page = yield* reader
            .table(bankInstitutionsTable)
            .index("by_provider_and_retired_and_seenAt", (q) =>
                q.eq("provider", provider).eq("retired", false).lt("seenAt", seenAt)
            )
            .paginate({ cursor, numItems: INSTITUTION_PAGE });
        for (const row of page.page) {
            yield* writer.table(bankInstitutionsTable).patch(row._id, { retired: true });
        }
        return page.isDone ? null : page.continueCursor;
    }, Effect.orDie)
);

const institutionLogo = FunctionImpl.make(
    spec,
    "institutionLogo",
    Effect.fn("Banking.institutionLogo")(function* institutionLogo({ externalId, provider }) {
        const row = yield* getByIndex(
            (yield* DatabaseReader)
                .table(bankInstitutionLogosTable)
                .get("by_provider_and_externalId", provider, externalId)
        );
        return row === null ? null : { contentType: row.contentType, data: row.data };
    }, Effect.orDie)
);

const institutionLogoHashes = FunctionImpl.make(
    spec,
    "institutionLogoHashes",
    Effect.fn("Banking.institutionLogoHashes")(function* institutionLogoHashes({ externalIds, provider }) {
        const reader = yield* DatabaseReader;
        const stored: { externalId: string; hash: string }[] = [];
        for (const externalId of externalIds) {
            const row = yield* getByIndex(
                reader.table(bankInstitutionLogosTable).get("by_provider_and_externalId", provider, externalId)
            );
            if (row !== null) {
                stored.push({ externalId, hash: row.hash });
            }
        }
        return stored;
    }, Effect.orDie)
);

const saveInstitutionLogos = FunctionImpl.make(
    spec,
    "saveInstitutionLogos",
    Effect.fn("Banking.saveInstitutionLogos")(function* saveInstitutionLogos({ logos, provider, seenAt }) {
        const reader = yield* DatabaseReader;
        const generation = yield* getByIndex(reader.table(bankInstitutionSyncsTable).get("by_provider", provider));
        if (generation !== null && generation.seenAt > seenAt) {
            return false;
        }
        const writer = yield* DatabaseWriter;
        for (const logo of logos) {
            const existing = yield* getByIndex(
                reader.table(bankInstitutionLogosTable).get("by_provider_and_externalId", provider, logo.externalId)
            );
            if (existing === null) {
                yield* writer.table(bankInstitutionLogosTable).insert({ ...logo, provider });
                continue;
            }
            if (existing.hash === logo.hash) {
                continue;
            }
            yield* writer.table(bankInstitutionLogosTable).patch(existing._id, logo);
        }
        return true;
    }, Effect.orDie)
);

const syncInstitutions = FunctionImpl.make(
    spec,
    "syncInstitutions",
    Effect.fn("Banking.syncInstitutions")(
        function* syncInstitutions() {
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const configured = yield* configuredClients();
            const seenAt = yield* Clock.currentTimeMillis;
            const siteUrl = Option.match(yield* convexSiteUrl, {
                onNone: () => null,
                onSome: (url) => url.replace(/\/+$/, "") || null,
            });
            for (const { client, name } of configured) {
                const listed = yield* client.institutions().pipe(
                    Effect.map((rows) => Option.some(rows)),
                    Effect.catchTags({
                        BankingError: (error) =>
                            Console.warn(`[banking] could not list ${name} institutions`, error).pipe(
                                Effect.as(Option.none<readonly Institution[]>())
                            ),
                    })
                );
                // A provider outage must not retire its banks: only a successful list proves what is gone.
                if (Option.isNone(listed)) {
                    continue;
                }
                if (!(yield* runMutation(refs.internal.banking.beginInstitutionSync, { provider: name, seenAt }))) {
                    continue;
                }
                const byCountryAndId = new Map<string, Institution>();
                for (const institution of listed.value) {
                    byCountryAndId.set(`${institution.country}:${institution.id}`, institution);
                }
                const unique = [...byCountryAndId.values()];
                let saved = true;
                for (let start = 0; start < unique.length && saved; start += INSTITUTION_PAGE) {
                    const page = unique.slice(start, start + INSTITUTION_PAGE);
                    const planned = planLogos(page, name, siteUrl);
                    // Logo rows carry base64 images, so a page-sized read can pass the query time limit.
                    const stored: { externalId: string; hash: string }[] = [];
                    for (let logoStart = 0; logoStart < planned.logos.length; logoStart += LOGO_BATCH) {
                        stored.push(
                            ...(yield* runQuery(refs.internal.banking.institutionLogoHashes, {
                                externalIds: planned.logos
                                    .slice(logoStart, logoStart + LOGO_BATCH)
                                    .map((logo) => logo.externalId),
                                provider: name,
                            }))
                        );
                    }
                    const changed = changedLogos(planned.logos, stored);
                    for (let logoStart = 0; logoStart < changed.length && saved; logoStart += LOGO_BATCH) {
                        saved = yield* runMutation(refs.internal.banking.saveInstitutionLogos, {
                            logos: changed.slice(logoStart, logoStart + LOGO_BATCH),
                            provider: name,
                            seenAt,
                        });
                    }
                    if (saved) {
                        saved = yield* runMutation(refs.internal.banking.saveInstitutions, {
                            institutions: planned.institutions,
                            provider: name,
                            seenAt,
                        });
                    }
                }
                // A newer run took over mid-loop, so its own retire decides what is gone.
                if (!saved) {
                    continue;
                }
                let cursor: string | null = null;
                do {
                    cursor = yield* runMutation(refs.internal.banking.retireInstitutions, {
                        cursor,
                        provider: name,
                        seenAt,
                    });
                } while (cursor !== null);
            }
            return null;
        },
        Effect.provide(outboundHttp),
        Effect.orDie
    )
);

// One slot keeps a deploy's sync and the nightly one from overlapping; retries ride out a busy database.
const bankSyncPool = new Workpool(components.bankSyncPool, {
    defaultRetryBehavior: { base: 2, initialBackoffMs: 60_000, maxAttempts: 3 },
    maxParallelism: 1,
    retryActionsByDefault: true,
});

// Deploys queue the sync so the CLI does not hold a request open past the proxy's timeout.
const queueInstitutionSync = FunctionImpl.make(
    spec,
    "queueInstitutionSync",
    Effect.fn("Banking.queueInstitutionSync")(function* queueInstitutionSync() {
        const ctx = yield* MutationCtx;
        yield* Effect.promise(() =>
            bankSyncPool.enqueueAction(ctx, Ref.getFunctionReference(refs.internal.banking.syncInstitutions), {})
        );
        return null;
    }, Effect.orDie)
);

export default GroupImpl.make(spec).pipe(
    Layer.provide(
        Layer.mergeAll(overview, overviewV2, refreshBalances, cardPayments, confirmCardPayment, dismissCardPayment)
    ),
    Layer.provide(startLink),
    Layer.provide(finishLink),
    Layer.provide(unlink),
    Layer.provide(setFilesInto),
    Layer.provide(Layer.mergeAll(accessFor, deleting)),
    Layer.provide(holderFor),
    Layer.provide(Layer.mergeAll(saveHolder, saveLinkIntent, linkIntentFor)),
    Layer.provide(Layer.mergeAll(holdersOf, accountsOf, dropHolders, dropAccounts)),
    Layer.provide(saveAccounts),
    Layer.provide(pullTarget),
    Layer.provide(Layer.mergeAll(claimPull, fileTransactions, releasePull)),
    Layer.provide(advanceCursor),
    Layer.provide(Layer.mergeAll(removeAccount, detachAccount, dropBankEntries)),
    Layer.provide(Layer.mergeAll(setStatus, saveAccountState, onEvent)),
    Layer.provide(pull),
    Layer.provide(Layer.mergeAll(refreshAccount, requestBalance)),
    Layer.provide(lapsed),
    Layer.provide(
        Layer.mergeAll(
            sweep,
            linkedUsers,
            remirrorLinked,
            searchInstitutions,
            syncInstitutions,
            queueInstitutionSync,
            institutionFor,
            countInstitutionUse,
            beginInstitutionSync,
            saveInstitutions,
            retireInstitutions,
            institutionLogo,
            institutionLogoHashes,
            saveInstitutionLogos
        )
    ),
    GroupImpl.finalize
);
