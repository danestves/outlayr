import { FunctionImpl, GroupImpl } from "@confect/server";
import {
    applyReport,
    assetAccount,
    balancesFrom,
    decodeApiRestrictions,
    decodeBinanceAccount,
    decodeDeposits,
    decodeErrorBody,
    decodeFiatPayments,
    decodeFundingAssets,
    decodeP2PResponse,
    decodePayResponse,
    decodeWithdrawals,
    depositTransactions,
    fiatTransactions,
    hasBackfill,
    initialSources,
    INITIAL_RECV_WINDOW_MS,
    MAX_RECV_WINDOW_MS,
    p2pTransactions,
    pageFull,
    payTransactions,
    planFor,
    requestOf,
    signQuery,
    SYNC_INTERVAL_MS,
    verifyRequests,
    withdrawalTransactions,
} from "@outlayr/banking/binance";
import type {
    AppliedReport,
    BinanceAccount,
    Deposit,
    FiatPayment,
    FundingAsset,
    P2POrder,
    PayTransaction,
    PlannedRequest,
    ResponseOutcome,
    Round,
    Sources,
    Withdrawal,
} from "@outlayr/banking/binance";
import type { BankBalance, BankTransaction } from "@outlayr/banking/provider";
import { isUsdPegged } from "@outlayr/money/currency";
import type { UsdPeggedCode } from "@outlayr/money/currency";
import * as Clock from "effect/Clock";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type { Json } from "effect/Schema";

import type { Id } from "./_generated/id";
import refs from "./_generated/refs";
import databaseSchema from "./_generated/schema";
import {
    ActionCtx,
    DatabaseReader,
    DatabaseWriter,
    MutationCtx,
    MutationRunner,
    QueryCtx,
    QueryRunner,
} from "./_generated/services";
import {
    accountDeletingRefusal,
    API_CREDENTIAL,
    BinanceLinkError,
    binanceLinkRefusal,
    parseStoredKey,
    proRefusal,
    unauthenticatedRefusal,
} from "./binanceLink";
import spec from "./binanceLink.spec";
import { optionalUserId, requireUserId } from "./lib/auth";
import type { openGrant } from "./lib/bankGrant";
import { sealGrant, tryOpenGrant } from "./lib/bankGrant";
import { refuseWhileDeleting } from "./lib/syncGuards";
import { isPro, requirePro } from "./revenuecat";

const BASE_URL = "https://api.binance.com";
const LINK_LEASE_MS = 2 * 60_000;
const MAX_BODY_BYTES = 1_000_000;
const WRITE_CHUNK = 100;
const DEFAULT_BACKOFF_SECONDS = 60;
const INVALID_KEY_CODES = new Set([-2014, -2015, -2008]);
const CLOCK_SKEW_CODE = -1021;
// Every permission that would let the key move money or trade; enableFixReadOnly may be either way.
const TRADING_FLAGS = [
    "enableFixApiTrade",
    "enableFutures",
    "enableInternalTransfer",
    "enableMargin",
    "enablePortfolioMarginTrading",
    "enableSpotAndMarginTrading",
    "enableVanillaOptions",
    "enableWithdrawals",
    "permitsUniversalTransfer",
] as const;

interface ReportResponse {
    readonly body: string;
    readonly id: string;
    readonly retryAfter: number | null;
    readonly status: number;
}

interface Inspected {
    readonly body: Json;
    readonly errorCode: number | null;
    readonly ok: boolean;
    readonly status: number;
}

interface StoredLinkRow {
    readonly backoffUntil?: number;
    readonly lease?: { readonly token: string; readonly until: number };
    readonly recvWindowMs?: number;
    readonly round?: Round;
    readonly sources?: Sources;
    readonly status: "verifying" | "active" | "relink" | "rejected" | "disconnected";
    readonly syncedAt?: number;
    readonly uid?: string;
    readonly userId: string;
}

type Decoded =
    | { readonly account: BinanceAccount; readonly kind: "spot" }
    | { readonly kind: "funding"; readonly rows: readonly FundingAsset[] }
    | { readonly kind: "deposits"; readonly rows: readonly Deposit[] }
    | {
          readonly code?: string | number;
          readonly kind: "fiat";
          readonly rows: readonly FiatPayment[];
          readonly success?: boolean;
      }
    | {
          readonly code?: string | number;
          readonly kind: "p2p";
          readonly rows: readonly P2POrder[];
          readonly success?: boolean;
      }
    | {
          readonly code?: string | number;
          readonly kind: "pay";
          readonly rows: readonly PayTransaction[];
          readonly success?: boolean;
      }
    | { readonly kind: "withdrawals"; readonly rows: readonly Withdrawal[] };

const parseJson = (value: string): Json => {
    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
};

const inspect = (response: ReportResponse): Inspected => {
    const tooLarge = new TextEncoder().encode(response.body).byteLength > MAX_BODY_BYTES;
    const body: Json = tooLarge ? null : parseJson(response.body);
    const error = body === null ? Option.none() : decodeErrorBody(body);
    return {
        body,
        errorCode: Option.isSome(error) ? error.value.code : null,
        ok: !tooLarge && response.status >= 200 && response.status < 300,
        status: response.status,
    };
};

const storedKeyFor = Effect.fn("BinanceLink.storedKey")(function* storedKeyFor(
    ctx: Parameters<typeof openGrant>[0],
    sealed: string | undefined
) {
    if (sealed === undefined) {
        return null;
    }
    const opened = yield* tryOpenGrant(ctx, sealed);
    if (Option.isNone(opened)) {
        return null;
    }
    return Option.getOrNull(parseStoredKey(opened.value));
});

const linkById = Effect.fn("BinanceLink.linkById")(function* linkById(linkId: Id<"binanceLinks">) {
    return yield* (yield* DatabaseReader).table("binanceLinks").get(linkId);
});

const firstLinkFor = Effect.fn("BinanceLink.firstLinkFor")(function* firstLinkFor(userId: string) {
    const row = yield* (yield* DatabaseReader)
        .table("binanceLinks")
        .index("by_userId", (q) => q.eq("userId", userId))
        .first();
    return Option.getOrNull(row);
});

const link = FunctionImpl.make(
    databaseSchema,
    spec,
    "link",
    Effect.fn("BinanceLink.link")(
        function* link({ apiKey, secret }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            yield* refuseWhileDeleting(userId);
            yield* requirePro(ctx, userId);
            const key = apiKey.trim();
            const value = secret.trim();
            if (!API_CREDENTIAL.test(key) || !API_CREDENTIAL.test(value)) {
                return yield* new BinanceLinkError({ reason: "invalidKey" });
            }
            const writer = yield* DatabaseWriter;
            const now = yield* Clock.currentTimeMillis;
            const sealed = yield* sealGrant(ctx, JSON.stringify({ apiKey: key, secret: value }));
            const round = { requests: verifyRequests() };
            const lease = { token: SecureRandom.uuidV4Unsafe(), until: now + LINK_LEASE_MS };
            const existing = yield* firstLinkFor(userId);
            if (existing === null) {
                const linkId = yield* writer.table("binanceLinks").insert({
                    grant: sealed,
                    lease,
                    linkedAt: now,
                    status: "verifying",
                    userId,
                    venue: "com",
                });
                return { linkId, round };
            }
            // One live row per user: a second key replaces the first and starts verification again.
            yield* writer.table("binanceLinks").patch(existing._id, {
                grant: sealed,
                lease,
                linkedAt: now,
                problem: undefined,
                recvWindowMs: undefined,
                round: undefined,
                sources: undefined,
                status: "verifying",
                syncedAt: undefined,
                uid: undefined,
            });
            return { linkId: existing._id, round };
        },
        Effect.catchTags({
            AccountDeleting: () => accountDeletingRefusal(),
            BinanceLinkError: (error: BinanceLinkError) => binanceLinkRefusal(error),
            ProRequired: () => proRefusal(),
            Unauthenticated: () => unauthenticatedRefusal(),
        }),
        Effect.orDie
    )
);

const nextRound = FunctionImpl.make(
    databaseSchema,
    spec,
    "nextRound",
    Effect.fn("BinanceLink.nextRound")(
        function* nextRound({ force, linkId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            yield* requirePro(ctx, userId);
            const row = yield* linkById(linkId);
            if (row === null || row.userId !== userId) {
                return yield* new BinanceLinkError({ reason: "notFound" });
            }
            if (row.status !== "active" && row.status !== "verifying") {
                return null;
            }
            const now = yield* Clock.currentTimeMillis;
            const leased = row.lease !== undefined && row.lease.until > now;
            // The link call holds a lease while the phone opens the row, but it stored no round, so verification runs.
            if (leased && (row.status === "active" || row.round !== undefined)) {
                return null;
            }
            if (row.backoffUntil !== undefined && row.backoffUntil > now) {
                return null;
            }
            const pending = row.round?.requests ?? [];
            if (
                row.status === "active" &&
                force !== true &&
                pending.length === 0 &&
                !hasBackfill(row.sources) &&
                row.syncedAt !== undefined &&
                now - row.syncedAt < SYNC_INTERVAL_MS
            ) {
                return null;
            }
            const requests = planFor(row, now);
            if (requests.length === 0) {
                return null;
            }
            const key = yield* storedKeyFor(ctx, row.grant);
            if (key === null) {
                return null;
            }
            const recvWindowMs = row.recvWindowMs ?? INITIAL_RECV_WINDOW_MS;
            const signed: { apiKey: string; id: string; method: "GET" | "POST"; url: string }[] = [];
            for (const request of requests) {
                const http = requestOf(request, recvWindowMs, now);
                const query = yield* Effect.promise(() => signQuery(key.secret, http.params));
                signed.push({
                    apiKey: key.apiKey,
                    id: request.id,
                    method: http.method,
                    url: `${BASE_URL}${http.path}?${query}`,
                });
            }
            const lease = { token: SecureRandom.uuidV4Unsafe(), until: now + LINK_LEASE_MS };
            yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, { lease, round: { requests } });
            return { lease: lease.token, requests: signed };
        },
        Effect.catchTags({
            BinanceLinkError: (error: BinanceLinkError) => binanceLinkRefusal(error),
            ProRequired: () => proRefusal(),
            Unauthenticated: () => unauthenticatedRefusal(),
        }),
        Effect.orDie
    )
);

const state = FunctionImpl.make(
    databaseSchema,
    spec,
    "state",
    Effect.fn("BinanceLink.state")(function* state() {
        const ctx = yield* QueryCtx;
        const userId = yield* optionalUserId(ctx);
        if (userId === null) {
            return null;
        }
        const row = yield* firstLinkFor(userId);
        const allowed = yield* isPro(ctx, userId);
        if (row === null) {
            return { allowed, link: null };
        }
        return {
            allowed,
            link: {
                id: row._id,
                problem: row.problem ?? null,
                status: row.status,
                syncedAt: row.syncedAt ?? null,
                venue: row.venue,
            },
        };
    }, Effect.orDie)
);

const relinkAccounts = Effect.fn("BinanceLink.relinkAccounts")(function* relinkAccounts(linkId: Id<"binanceLinks">) {
    const { runMutation } = yield* MutationRunner;
    const { runQuery } = yield* QueryRunner;
    const accounts = yield* runQuery(refs.internal.binanceLink.assetAccounts, { linkId });
    for (const account of accounts) {
        yield* runMutation(refs.internal.banking.setStatus, { id: account.id, status: "relink" });
    }
});

// The lease check happens inside the mutation: a key linked since this round started must not be marked broken.
const invalidKey = Effect.fn("BinanceLink.invalidKey")(function* invalidKey(linkId: Id<"binanceLinks">, lease: string) {
    const { runMutation } = yield* MutationRunner;
    if (yield* runMutation(refs.internal.binanceLink.markRelink, { lease, linkId, problem: "invalidKey" })) {
        yield* relinkAccounts(linkId);
    }
});

const rejectAccount = Effect.fn("BinanceLink.rejectAccount")(function* rejectAccount(
    linkId: Id<"binanceLinks">,
    lease: string,
    problem: "ipRestricted" | "notReadOnly"
) {
    const { runMutation } = yield* MutationRunner;
    if (yield* runMutation(refs.internal.binanceLink.reject, { lease, linkId, problem })) {
        yield* relinkAccounts(linkId);
    }
});

const decodedFor = (request: PlannedRequest, body: Json): Option.Option<Decoded> => {
    switch (request.source) {
        case "balances": {
            return request.id === "balances:funding"
                ? decodeFundingAssets(body).pipe(Option.map((rows) => ({ kind: "funding" as const, rows })))
                : decodeBinanceAccount(body).pipe(Option.map((account) => ({ account, kind: "spot" as const })));
        }
        case "deposits": {
            return decodeDeposits(body).pipe(Option.map((rows) => ({ kind: "deposits" as const, rows })));
        }
        case "fiatBuys": {
            return decodeFiatPayments(body).pipe(
                Option.map((payload) => ({
                    code: payload.code,
                    kind: "fiat" as const,
                    rows: payload.data ?? [],
                    success: payload.success,
                }))
            );
        }
        case "p2p": {
            return decodeP2PResponse(body).pipe(
                Option.map((payload) => ({
                    code: payload.code,
                    kind: "p2p" as const,
                    rows: payload.data,
                    success: payload.success,
                }))
            );
        }
        case "pay": {
            return decodePayResponse(body).pipe(
                Option.map((payload) => ({
                    code: payload.code,
                    kind: "pay" as const,
                    rows: payload.data,
                    success: payload.success,
                }))
            );
        }
        case "withdrawals": {
            return decodeWithdrawals(body).pipe(Option.map((rows) => ({ kind: "withdrawals" as const, rows })));
        }
        case "verify": {
            return Option.none();
        }
        default: {
            return Option.none();
        }
    }
};

const envelopeFailed = (payload: { readonly code?: string | number; readonly success?: boolean }): boolean =>
    payload.success === false || (payload.code !== undefined && payload.code !== "000000" && payload.code !== 0);

const pageOf = (request: PlannedRequest, body: Json, owner: string) => {
    const decoded = decodedFor(request, body);
    if (Option.isNone(decoded)) {
        return null;
    }
    const payload = decoded.value;
    switch (payload.kind) {
        case "deposits": {
            return {
                full: pageFull("deposits", payload.rows.length),
                oldestAt: undefined,
                rows: depositTransactions(payload.rows, owner),
            };
        }
        case "fiat": {
            if (envelopeFailed(payload)) {
                return null;
            }
            return {
                full: pageFull("fiatBuys", payload.rows.length),
                oldestAt: undefined,
                rows: fiatTransactions(payload.rows, owner),
            };
        }
        case "p2p": {
            if (envelopeFailed(payload)) {
                return null;
            }
            const oldestAt = payload.rows.reduce(
                (oldest, row) => Math.min(oldest, row.createTime),
                Number.POSITIVE_INFINITY
            );
            return {
                full: pageFull("p2p", payload.rows.length),
                oldestAt: Number.isFinite(oldestAt) ? oldestAt : undefined,
                rows: p2pTransactions(payload.rows, owner),
            };
        }
        case "pay": {
            if (envelopeFailed(payload)) {
                return null;
            }
            const oldestAt = payload.rows.reduce(
                (oldest, row) => Math.min(oldest, row.transactionTime),
                Number.POSITIVE_INFINITY
            );
            return {
                full: pageFull("pay", payload.rows.length),
                oldestAt: Number.isFinite(oldestAt) ? oldestAt : undefined,
                rows: payTransactions(payload.rows, owner),
            };
        }
        case "withdrawals": {
            return {
                full: pageFull("withdrawals", payload.rows.length),
                oldestAt: undefined,
                rows: withdrawalTransactions(payload.rows, owner),
            };
        }
        default: {
            return null;
        }
    }
};

interface RoundRead {
    readonly applied: AppliedReport;
    readonly balances: Map<UsdPeggedCode, BankBalance>;
    readonly snapshotComplete: boolean;
    readonly txs: BankTransaction[];
    readonly wanted: Set<UsdPeggedCode>;
}

interface AssetAccountRow {
    readonly accountId: string;
    readonly currency: string | null;
    readonly id: Id<"bankAccounts">;
}

const readRound = (row: StoredLinkRow, responses: readonly ReportResponse[], owner: string, now: number): RoundRead => {
    const byId = new Map(responses.map((response) => [response.id, response]));
    const outcomes: ResponseOutcome[] = [];
    const balances = new Map<UsdPeggedCode, BankBalance>();
    const txs: BankTransaction[] = [];
    const wanted = new Set<UsdPeggedCode>();
    let spot: BinanceAccount | null = null;
    let fundingOk = false;
    const funding: FundingAsset[] = [];
    for (const request of row.round?.requests ?? []) {
        const response = byId.get(request.id);
        if (response === undefined) {
            continue;
        }
        const inspected = inspect(response);
        if (!inspected.ok) {
            outcomes.push({ full: false, id: request.id, ok: false });
            continue;
        }
        if (request.source === "balances") {
            const decoded = decodedFor(request, inspected.body);
            if (Option.isNone(decoded)) {
                outcomes.push({ full: false, id: request.id, ok: false });
                continue;
            }
            if (decoded.value.kind === "spot") {
                spot = decoded.value.account;
            } else if (decoded.value.kind === "funding") {
                fundingOk = true;
                funding.push(...decoded.value.rows);
            }
            outcomes.push({ full: false, id: request.id, ok: true });
            continue;
        }
        const page = pageOf(request, inspected.body, owner);
        if (page === null) {
            outcomes.push({ full: false, id: request.id, ok: false });
            continue;
        }
        txs.push(...page.rows);
        outcomes.push({ full: page.full, id: request.id, oldestAt: page.oldestAt, ok: true });
    }
    const snapshotComplete = spot !== null && fundingOk;
    for (const balance of balancesFrom(spot, funding, now)) {
        if (isUsdPegged(balance.currency)) {
            balances.set(balance.currency, balance);
        }
    }
    for (const tx of txs) {
        if (isUsdPegged(tx.currency)) {
            wanted.add(tx.currency);
        }
    }
    for (const asset of balances.keys()) {
        wanted.add(asset);
    }
    // A complete snapshot omits zero balances, so an asset with activity but no entry is zero, not unchanged.
    if (snapshotComplete) {
        for (const asset of wanted) {
            if (!balances.has(asset)) {
                balances.set(asset, { asOf: now, currency: asset, currentMinor: 0 });
            }
        }
    }
    return {
        applied: applyReport(row, now, outcomes),
        balances,
        snapshotComplete,
        txs,
        wanted,
    };
};

const ensureAccounts = Effect.fn("BinanceLink.ensureAccounts")(function* ensureAccounts(
    linkId: Id<"binanceLinks">,
    lease: string,
    uid: string,
    read: RoundRead,
    now: number
) {
    const { runMutation } = yield* MutationRunner;
    const { runQuery } = yield* QueryRunner;
    const owner = `${linkId}:${uid}`;
    // A link relinked with another Binance account keeps the old uid's rows; they must not take this uid's filings.
    const ofOwner = (rows: readonly AssetAccountRow[]) =>
        rows.filter((account) => account.accountId.startsWith(`${owner}:`));
    let accounts = ofOwner(yield* runQuery(refs.internal.binanceLink.assetAccounts, { linkId }));
    // A complete snapshot omits zero balances, so every known asset absent from it is zero, not unchanged.
    if (read.snapshotComplete) {
        for (const account of accounts) {
            const asset = account.accountId.slice(account.accountId.lastIndexOf(":") + 1);
            if (isUsdPegged(asset) && !read.balances.has(asset)) {
                read.balances.set(asset, { asOf: now, currency: asset, currentMinor: 0 });
                read.wanted.add(asset);
            }
        }
    }
    const known = new Map(accounts.map((account) => [account.accountId, account]));
    const missing = [...read.wanted]
        .filter((asset) => !known.has(`${owner}:${asset}`))
        .map((asset) =>
            assetAccount({
                asset,
                balance: read.snapshotComplete ? (read.balances.get(asset) ?? null) : null,
                connection: String(linkId),
                owner,
                status: "active",
            })
        );
    if (missing.length === 0) {
        return accounts;
    }
    // The lease is re-checked in the mutation so an unlink that landed mid-report cannot recreate its accounts.
    const saved: { added: readonly Id<"bankAccounts">[]; kind: "saved" } | { kind: "refused" | "stale" } =
        yield* runMutation(refs.internal.binanceLink.saveAssetAccounts, {
            accounts: missing,
            lease,
            linkId,
        });
    if (saved.kind !== "saved") {
        return null;
    }
    accounts = ofOwner(yield* runQuery(refs.internal.binanceLink.assetAccounts, { linkId }));
    return accounts;
});

const fileAsset = Effect.fn("BinanceLink.fileAsset")(function* fileAsset({
    account,
    asset,
    historyComplete,
    lease,
    linkId,
    read,
    row,
    uid,
    now,
}: {
    readonly account: AssetAccountRow;
    readonly asset: UsdPeggedCode;
    readonly historyComplete: boolean;
    readonly lease: string;
    readonly linkId: Id<"binanceLinks">;
    readonly read: RoundRead;
    readonly row: StoredLinkRow;
    readonly uid: string;
    readonly now: number;
}) {
    const { runMutation } = yield* MutationRunner;
    const { runQuery } = yield* QueryRunner;
    const owner = `${linkId}:${uid}`;
    const assetTxs = read.txs.filter((tx) => tx.accountId === `${owner}:${asset}`);
    const pull: string | null = yield* runMutation(refs.internal.banking.claimPull, { id: account.id });
    if (pull === null) {
        // Another pull holds the account: leave the cursors alone so the rows are asked for again.
        yield* runMutation(refs.internal.binanceLink.finishRound, {
            lease,
            linkId,
            pending: row.round?.requests ?? [],
            sources: row.sources ?? initialSources(now),
            syncedAt: row.syncedAt ?? now,
        });
        return false;
    }
    let filedEveryChunk = true;
    for (let start = 0; start < assetTxs.length; start += WRITE_CHUNK) {
        filedEveryChunk = yield* runMutation(refs.internal.banking.fileTransactions, {
            id: account.id,
            lease: pull,
            txs: assetTxs.slice(start, start + WRITE_CHUNK),
        });
        if (!filedEveryChunk) {
            break;
        }
    }
    if (!filedEveryChunk) {
        yield* runMutation(refs.internal.banking.releasePull, { id: account.id, lease: pull });
        // Filing waits for a synced ledger; the cursors must not move past rows that were never written.
        yield* runMutation(refs.internal.binanceLink.finishRound, {
            lease,
            linkId,
            pending: row.round?.requests ?? [],
            sources: row.sources ?? initialSources(now),
            syncedAt: row.syncedAt ?? now,
        });
        return false;
    }
    // A one-sided snapshot can understate the balance, so only a complete one replaces what is stored.
    yield* runMutation(refs.internal.banking.saveAccountState, {
        balance: read.snapshotComplete ? (read.balances.get(asset) ?? null) : null,
        balances: true,
        id: account.id,
        status: "active",
    });
    // The cursor has to move so anchoring can tell this history is as fresh as the stored balance.
    const target: { readonly cursor: string | null } | null = yield* runQuery(refs.internal.banking.pullTarget, {
        id: account.id,
    });
    if (target !== null) {
        yield* runMutation(refs.internal.banking.advanceCursor, {
            from: target.cursor,
            historyComplete,
            id: account.id,
            lease: pull,
            refreshedAt: now,
            to: String(now),
        });
    }
    return true;
});

const processDataRound = Effect.fn("BinanceLink.processDataRound")(function* processDataRound(
    linkId: Id<"binanceLinks">,
    lease: string,
    row: StoredLinkRow,
    responses: readonly ReportResponse[],
    now: number
) {
    const { runMutation } = yield* MutationRunner;
    const { uid } = row;
    if (uid === undefined) {
        return { more: false };
    }
    const owner = `${linkId}:${uid}`;
    const read = readRound(row, responses, owner, now);
    const accounts = yield* ensureAccounts(linkId, lease, uid, read, now);
    if (accounts === null) {
        return { more: false };
    }
    const accountByAsset = new Map(
        accounts.flatMap((account) => {
            const asset = account.accountId.slice(account.accountId.lastIndexOf(":") + 1);
            return isUsdPegged(asset) ? [[asset, account] as const] : [];
        })
    );
    const historyComplete = !hasBackfill(read.applied.sources);
    // Every known asset advances its cursor each round, even with no rows, so a finished backfill reaches the account.
    for (const [asset, account] of accountByAsset) {
        const filed = yield* fileAsset({
            account,
            asset,
            historyComplete,
            lease,
            linkId,
            now,
            read,
            row,
            uid,
        });
        if (!filed) {
            return { more: true };
        }
    }
    yield* runMutation(refs.internal.binanceLink.finishRound, {
        lease,
        linkId,
        pending: read.applied.pending,
        sources: read.applied.sources,
        syncedAt: read.applied.syncedAt ?? now,
    });
    return { more: read.applied.more };
});

const verifyRound = Effect.fn("BinanceLink.verifyRound")(function* verifyRound(
    linkId: Id<"binanceLinks">,
    lease: string,
    responses: readonly ReportResponse[],
    now: number
) {
    const { runMutation } = yield* MutationRunner;
    const byId = new Map(responses.map((response) => [response.id, response]));
    const inspected = (id: string): Inspected | null => {
        const response = byId.get(id);
        return response === undefined ? null : inspect(response);
    };
    const restrictions = inspected("verify:restrictions");
    if (restrictions === null || !restrictions.ok) {
        yield* runMutation(refs.internal.binanceLink.clearRound, { lease, linkId });
        return { more: true };
    }
    const decodedRestrictions = decodeApiRestrictions(restrictions.body);
    if (Option.isNone(decodedRestrictions)) {
        yield* runMutation(refs.internal.binanceLink.clearRound, { lease, linkId });
        return { more: true };
    }
    const flags = decodedRestrictions.value;
    if (flags.ipRestrict) {
        yield* rejectAccount(linkId, lease, "ipRestricted");
        return { more: false };
    }
    if (!flags.enableReading || TRADING_FLAGS.some((flag) => flags[flag])) {
        yield* rejectAccount(linkId, lease, "notReadOnly");
        return { more: false };
    }
    const accountResponse = inspected("verify:account");
    if (accountResponse === null || !accountResponse.ok) {
        yield* runMutation(refs.internal.binanceLink.clearRound, { lease, linkId });
        return { more: true };
    }
    const account = decodeBinanceAccount(accountResponse.body);
    if (Option.isNone(account)) {
        yield* runMutation(refs.internal.binanceLink.clearRound, { lease, linkId });
        return { more: true };
    }
    const fundingResponse = inspected("verify:funding");
    const uid = String(account.value.uid);
    const owner = `${linkId}:${uid}`;
    const fundingDecoded =
        fundingResponse === null || !fundingResponse.ok ? Option.none() : decodeFundingAssets(fundingResponse.body);
    const fundingComplete = Option.isSome(fundingDecoded);
    const funding = Option.getOrNull(fundingDecoded) ?? [];
    const balances = balancesFrom(account.value, funding, now);
    const usdt = fundingComplete
        ? (balances.find((balance) => balance.currency === "USDT") ?? {
              asOf: now,
              currency: "USDT" as const,
              currentMinor: 0,
          })
        : null;
    const usdc = fundingComplete ? balances.find((balance) => balance.currency === "USDC") : undefined;
    const accounts = [
        assetAccount({ asset: "USDT", balance: usdt, connection: String(linkId), owner, status: "active" }),
    ];
    if (usdc !== undefined && usdc.currentMinor !== 0) {
        accounts.push(
            assetAccount({ asset: "USDC", balance: usdc, connection: String(linkId), owner, status: "active" })
        );
    }
    const result = yield* runMutation(refs.internal.binanceLink.finishVerify, {
        accounts,
        lease,
        linkId,
        sources: initialSources(now),
        uid,
    });
    return { more: result.kind === "verified" };
});

const report = FunctionImpl.make(
    databaseSchema,
    spec,
    "report",
    Effect.fn("BinanceLink.report")(
        function* report({ lease, linkId, responses }) {
            const ctx = yield* ActionCtx;
            const userId = yield* optionalUserId(ctx);
            if (userId === null) {
                return yield* new BinanceLinkError({ reason: "notFound" });
            }
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const row = yield* runQuery(refs.internal.binanceLink.linkFor, { linkId });
            if (row === null || row.userId !== userId) {
                return yield* new BinanceLinkError({ reason: "notFound" });
            }
            const now = yield* Clock.currentTimeMillis;
            if (row.lease?.token !== lease || row.lease.until <= now) {
                return yield* new BinanceLinkError({ reason: "leaseExpired" });
            }
            const known = new Set((row.round?.requests ?? []).map((request) => request.id));
            const knownResponses = responses.filter((response) => known.has(response.id));
            const inspected = knownResponses.map((response) => ({ inspected: inspect(response), response }));
            const invalid = inspected.some(
                ({ inspected: result }) =>
                    result.status === 401 || (result.errorCode !== null && INVALID_KEY_CODES.has(result.errorCode))
            );
            if (invalid) {
                yield* invalidKey(linkId, lease);
                return { more: false };
            }
            const limited = inspected.filter(({ inspected: result }) => result.status === 429 || result.status === 418);
            if (limited.length > 0) {
                const seconds = limited.reduce(
                    (longest, { response }) => Math.max(longest, response.retryAfter ?? DEFAULT_BACKOFF_SECONDS),
                    DEFAULT_BACKOFF_SECONDS
                );
                yield* runMutation(refs.internal.binanceLink.setBackoff, {
                    lease,
                    linkId,
                    until: now + Math.max(1, seconds) * 1000,
                });
                return { more: false };
            }
            if (inspected.some(({ inspected: result }) => result.errorCode === CLOCK_SKEW_CODE)) {
                const recvWindowMs = Math.min(MAX_RECV_WINDOW_MS, (row.recvWindowMs ?? INITIAL_RECV_WINDOW_MS) * 2);
                yield* runMutation(refs.internal.binanceLink.growRecvWindow, {
                    lease,
                    linkId,
                    recvWindowMs,
                });
                return { more: false };
            }
            if (row.status === "verifying") {
                return yield* verifyRound(linkId, lease, knownResponses, now);
            }
            if (row.status !== "active") {
                return { more: false };
            }
            return yield* processDataRound(linkId, lease, row, knownResponses, now);
        },
        Effect.catchTags({
            BinanceLinkError: (error: BinanceLinkError) => binanceLinkRefusal(error),
        }),
        Effect.orDie
    )
);

const unlink = FunctionImpl.make(
    databaseSchema,
    spec,
    "unlink",
    Effect.fn("BinanceLink.unlink")(
        function* unlink({ linkId }) {
            const ctx = yield* MutationCtx;
            const userId = yield* requireUserId(ctx);
            const row = yield* linkById(linkId);
            if (row === null || row.userId !== userId) {
                return false;
            }
            const { runMutation } = yield* MutationRunner;
            const { runQuery } = yield* QueryRunner;
            const accounts = yield* runQuery(refs.internal.binanceLink.assetAccounts, { linkId });
            for (const account of accounts) {
                yield* runMutation(refs.internal.banking.removeAccount, { id: account.id });
            }
            yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, {
                grant: undefined,
                lease: undefined,
                round: undefined,
                status: "disconnected",
            });
            return true;
        },
        Effect.catchTags({
            Unauthenticated: () => unauthenticatedRefusal(),
        }),
        Effect.orDie
    )
);

const linkFor = FunctionImpl.make(
    databaseSchema,
    spec,
    "linkFor",
    Effect.fn("BinanceLink.linkFor")(function* linkFor({ linkId }) {
        const row = yield* linkById(linkId);
        if (row === null) {
            return null;
        }
        return {
            backoffUntil: row.backoffUntil,
            grant: row.grant,
            lease: row.lease,
            recvWindowMs: row.recvWindowMs,
            round: row.round,
            sources: row.sources,
            status: row.status,
            syncedAt: row.syncedAt,
            uid: row.uid,
            userId: row.userId,
            venue: row.venue,
        };
    }, Effect.orDie)
);

const assetAccounts = FunctionImpl.make(
    databaseSchema,
    spec,
    "assetAccounts",
    Effect.fn("BinanceLink.assetAccounts")(function* assetAccounts({ linkId }) {
        const rows = yield* (yield* DatabaseReader)
            .table("bankAccounts")
            .index("by_provider_and_connection", (q) => q.eq("provider", "binance").eq("connection", String(linkId)))
            .collect();
        return rows.map((row) => ({
            accountId: row.accountId,
            currency: row.currency ?? null,
            id: row._id,
        }));
    }, Effect.orDie)
);

const finishVerify = FunctionImpl.make(
    databaseSchema,
    spec,
    "finishVerify",
    Effect.fn("BinanceLink.finishVerify")(function* finishVerify({ accounts, lease, linkId, sources, uid }) {
        const reader = yield* DatabaseReader;
        const writer = yield* DatabaseWriter;
        const { runMutation } = yield* MutationRunner;
        const row = yield* linkById(linkId);
        if (row === null || row.status !== "verifying" || row.lease?.token !== lease) {
            return { kind: "stale" as const };
        }
        const saved: { added: readonly Id<"bankAccounts">[]; kind: "saved" } | { kind: "refused" } = yield* runMutation(
            refs.internal.banking.saveAccounts,
            { accounts, grant: null, provider: "binance", repair: false, userId: row.userId }
        );
        if (saved.kind === "refused") {
            yield* writer.table("binanceLinks").patch(linkId, { lease: undefined });
            return { kind: "stale" as const };
        }
        const owner = `${linkId}:${uid}`;
        const previous = yield* reader
            .table("bankAccounts")
            .index("by_provider_and_connection", (q) => q.eq("provider", "binance").eq("connection", String(linkId)))
            .collect();
        for (const account of previous) {
            if (!account.accountId.startsWith(`${owner}:`) && account.status !== "disconnected") {
                yield* writer.table("bankAccounts").patch(account._id, { status: "disconnected" });
            }
        }
        const now = yield* Clock.currentTimeMillis;
        yield* writer.table("binanceLinks").patch(linkId, {
            lease: undefined,
            linkedAt: now,
            problem: undefined,
            round: undefined,
            sources,
            status: "active",
            syncedAt: now,
            uid,
        });
        return { kind: "verified" as const };
    }, Effect.orDie)
);

const saveAssetAccounts = FunctionImpl.make(
    databaseSchema,
    spec,
    "saveAssetAccounts",
    Effect.fn("BinanceLink.saveAssetAccounts")(function* saveAssetAccounts({ accounts, lease, linkId }) {
        const row = yield* linkById(linkId);
        if (row === null || row.status !== "active" || row.lease?.token !== lease) {
            return { kind: "stale" as const };
        }
        const { runMutation } = yield* MutationRunner;
        return yield* runMutation(refs.internal.banking.saveAccounts, {
            accounts,
            grant: null,
            provider: "binance",
            repair: false,
            userId: row.userId,
        });
    }, Effect.orDie)
);

const markRelink = FunctionImpl.make(
    databaseSchema,
    spec,
    "markRelink",
    Effect.fn("BinanceLink.markRelink")(function* markRelink({ lease, linkId, problem }) {
        const row = yield* linkById(linkId);
        if (row === null || row.lease?.token !== lease) {
            return false;
        }
        yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, {
            backoffUntil: undefined,
            grant: undefined,
            lease: undefined,
            problem,
            round: undefined,
            status: "relink",
        });
        return true;
    }, Effect.orDie)
);

const reject = FunctionImpl.make(
    databaseSchema,
    spec,
    "reject",
    Effect.fn("BinanceLink.reject")(function* reject({ lease, linkId, problem }) {
        const row = yield* linkById(linkId);
        if (row === null || row.lease?.token !== lease) {
            return false;
        }
        yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, {
            grant: undefined,
            lease: undefined,
            problem: problem ?? undefined,
            round: undefined,
            status: "rejected",
        });
        return true;
    }, Effect.orDie)
);

const setBackoff = FunctionImpl.make(
    databaseSchema,
    spec,
    "setBackoff",
    Effect.fn("BinanceLink.setBackoff")(function* setBackoff({ lease, linkId, until }) {
        const row = yield* linkById(linkId);
        if (row === null || row.lease?.token !== lease) {
            return false;
        }
        yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, {
            backoffUntil: until,
            lease: undefined,
        });
        return true;
    }, Effect.orDie)
);

const clearRound = FunctionImpl.make(
    databaseSchema,
    spec,
    "clearRound",
    Effect.fn("BinanceLink.clearRound")(function* clearRound({ lease, linkId }) {
        const row = yield* linkById(linkId);
        if (row === null || row.lease?.token !== lease) {
            return null;
        }
        yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, {
            lease: undefined,
            round: undefined,
        });
        return null;
    }, Effect.orDie)
);

const growRecvWindow = FunctionImpl.make(
    databaseSchema,
    spec,
    "growRecvWindow",
    Effect.fn("BinanceLink.growRecvWindow")(function* growRecvWindow({ lease, linkId, recvWindowMs }) {
        const row = yield* linkById(linkId);
        if (row === null || row.lease?.token !== lease) {
            return false;
        }
        yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, {
            lease: undefined,
            recvWindowMs,
        });
        return true;
    }, Effect.orDie)
);

const finishRound = FunctionImpl.make(
    databaseSchema,
    spec,
    "finishRound",
    Effect.fn("BinanceLink.finishRound")(function* finishRound({ lease, linkId, pending, sources, syncedAt }) {
        const row = yield* linkById(linkId);
        if (row === null || row.lease?.token !== lease) {
            return { more: false };
        }
        yield* (yield* DatabaseWriter).table("binanceLinks").patch(linkId, {
            backoffUntil: undefined,
            lease: undefined,
            round: pending.length === 0 ? undefined : { requests: [...pending] },
            sources,
            syncedAt,
        });
        return { more: pending.length > 0 || hasBackfill(sources) };
    }, Effect.orDie)
);

export default GroupImpl.make(databaseSchema, spec).pipe(
    Layer.provide(
        Layer.mergeAll(
            link,
            nextRound,
            state,
            report,
            unlink,
            linkFor,
            assetAccounts,
            finishVerify,
            saveAssetAccounts,
            reject,
            markRelink,
            setBackoff,
            clearRound,
            growRecvWindow,
            finishRound
        )
    ),
    GroupImpl.finalize
);
