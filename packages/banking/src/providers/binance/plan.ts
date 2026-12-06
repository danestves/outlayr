import * as Schema from "effect/Schema";

import type { QueryParam } from "./sign";

export const DAY_MS = 86_400_000;
export const P2P_WINDOW_MS = 30 * DAY_MS;
export const PAY_WINDOW_MS = 90 * DAY_MS;
// Binance refuses a deposit or withdrawal window of 90 days or more.
export const DEPOSIT_WINDOW_MS = 89 * DAY_MS;
export const WITHDRAWAL_WINDOW_MS = 89 * DAY_MS;
export const FIAT_WINDOW_MS = 30 * DAY_MS;
export const P2P_HISTORY_MS = 180 * DAY_MS;
export const PAY_HISTORY_MS = 18 * 30 * DAY_MS;
export const DEPOSIT_HISTORY_MS = 365 * DAY_MS;
export const WITHDRAWAL_HISTORY_MS = 365 * DAY_MS;
export const SYNC_INTERVAL_MS = 10 * 60_000;
export const BALANCE_INTERVAL_MS = 15 * 60_000;
export const PAY_INTERVAL_MS = 60 * 60_000;
export const DAILY_INTERVAL_MS = 24 * 60 * 60_000;
export const ROUND_LIMIT = 12;
export const INITIAL_RECV_WINDOW_MS = 15_000;
export const MAX_RECV_WINDOW_MS = 60_000;

export const LinkStatus = Schema.Literals(["verifying", "active", "relink", "rejected", "disconnected"]);
export type LinkStatus = typeof LinkStatus.Type;

export const LinkProblem = Schema.Literals(["invalidKey", "notReadOnly", "ipRestricted"]);
export type LinkProblem = typeof LinkProblem.Type;

export const RequestSource = Schema.Literals([
    "verify",
    "balances",
    "p2p",
    "pay",
    "deposits",
    "withdrawals",
    "fiatBuys",
]);
export type RequestSource = typeof RequestSource.Type;

export const SyncSource = Schema.Literals(["balances", "p2p", "pay", "deposits", "withdrawals", "fiatBuys"]);
export type SyncSource = typeof SyncSource.Type;

export const TradeSide = Schema.Literals(["BUY", "SELL"]);
export type TradeSide = typeof TradeSide.Type;

export const Window = Schema.Struct({ end: Schema.Int, start: Schema.Int });
export type Window = typeof Window.Type;

export const SourceState = Schema.Struct({
    backfilled: Schema.Boolean,
    // The earliest instant this source may be asked again; 0 means the next round.
    nextAt: Schema.Number,
    // The oldest instant not yet covered by backfill.
    oldest: Schema.Number,
    // The newest instant covered by a completed request.
    through: Schema.Number,
});
export type SourceState = typeof SourceState.Type;

export const Sources = Schema.Struct({
    balances: Schema.optional(SourceState),
    deposits: Schema.optional(SourceState),
    fiatBuys: Schema.optional(SourceState),
    p2p: Schema.optional(SourceState),
    pay: Schema.optional(SourceState),
    withdrawals: Schema.optional(SourceState),
});
export type Sources = typeof Sources.Type;

export const PlannedRequest = Schema.Struct({
    // Failed reports of this exact request; three in a row drop it so it cannot hold the round hostage.
    attempts: Schema.optional(Schema.Int),
    id: Schema.String,
    page: Schema.optional(Schema.Int),
    // Pay pages backwards with its own end, keeping the original window for coverage.
    pageEnd: Schema.optional(Schema.Int),
    side: Schema.optional(TradeSide),
    source: RequestSource,
    window: Schema.optional(Window),
});
export type PlannedRequest = typeof PlannedRequest.Type;

export const Round = Schema.Struct({ requests: Schema.Array(PlannedRequest) });
export type Round = typeof Round.Type;

// How many rows Binance returns for a full page of each source.
export const PAGE_ROWS: Partial<Record<SyncSource, number>> = {
    deposits: 1000,
    fiatBuys: 100,
    p2p: 100,
    pay: 100,
    withdrawals: 1000,
};

export const pageFull = (source: SyncSource, rows: number): boolean => {
    const limit = PAGE_ROWS[source];
    return limit !== undefined && rows >= limit;
};

export interface PlanLink {
    readonly backoffUntil?: number;
    readonly lease?: { readonly token: string; readonly until: number };
    readonly recvWindowMs?: number;
    readonly round?: Round;
    readonly sources?: Sources;
    readonly status: LinkStatus;
    readonly syncedAt?: number;
}

export interface HttpRequest {
    readonly method: "GET" | "POST";
    readonly params: readonly QueryParam[];
    readonly path: string;
}

export const verifyRequests = (): PlannedRequest[] => [
    { id: "verify:restrictions", source: "verify" },
    { id: "verify:account", source: "verify" },
    { id: "verify:funding", source: "verify" },
];

export const initialSources = (now: number): Sources => ({
    balances: { backfilled: true, nextAt: 0, oldest: now, through: now },
    deposits: { backfilled: false, nextAt: 0, oldest: now - DEPOSIT_HISTORY_MS, through: now },
    fiatBuys: { backfilled: true, nextAt: 0, oldest: 0, through: now },
    p2p: { backfilled: false, nextAt: 0, oldest: now - P2P_HISTORY_MS, through: now },
    pay: { backfilled: false, nextAt: 0, oldest: now - PAY_HISTORY_MS, through: now },
    withdrawals: { backfilled: false, nextAt: 0, oldest: now - WITHDRAWAL_HISTORY_MS, through: now },
});

export const hasBackfill = (sources: Sources | undefined): boolean => {
    if (sources === undefined) {
        return true;
    }
    return Object.values(sources).some((source) => source !== undefined && !source.backfilled);
};

export const hasDueWork = (sources: Sources | undefined, pending: readonly PlannedRequest[], now: number): boolean => {
    if (pending.length > 0) {
        return true;
    }
    if (sources === undefined) {
        return true;
    }
    return Object.values(sources).some(
        (source) => source !== undefined && (!source.backfilled || source.nextAt <= now)
    );
};

const DAY_OVERLAP_MS = DAY_MS;
const SETTLEMENT_OVERLAP_MS = 7 * DAY_MS;
const FAILURE_LIMIT = 3;

const catchUpWindow = (state: SourceState, span: number, overlap: number, now: number): Window | null => {
    const start = Math.max(0, state.through - overlap);
    const end = Math.min(now, start + span);
    return end <= start ? null : { end, start };
};

const backfillWindow = (state: SourceState, span: number): Window | null => {
    if (state.backfilled || state.oldest >= state.through) {
        return null;
    }
    const end = Math.min(state.through, state.oldest + span);
    return end <= state.oldest ? null : { end, start: state.oldest };
};

const incrementalRequests = (source: SyncSource, state: SourceState, now: number): PlannedRequest[] => {
    if (state.nextAt > now) {
        return [];
    }
    switch (source) {
        case "balances": {
            return [
                { id: "balances:spot", source },
                { id: "balances:funding", source },
            ];
        }
        case "p2p": {
            const window = catchUpWindow(state, P2P_WINDOW_MS, DAY_OVERLAP_MS, now);
            if (window === null) {
                return [];
            }
            return (["BUY", "SELL"] as const).map((side) => ({
                id: `p2p:incremental:${side}`,
                side,
                source,
                window,
            }));
        }
        case "fiatBuys": {
            if (state.oldest === 0) {
                return [{ id: "fiat:first", source }];
            }
            const window = catchUpWindow(state, FIAT_WINDOW_MS, DAY_OVERLAP_MS, now);
            return window === null ? [] : [{ id: "fiat:incremental", source, window }];
        }
        case "pay": {
            const window = catchUpWindow(state, PAY_WINDOW_MS, DAY_OVERLAP_MS, now);
            return window === null ? [] : [{ id: "pay:incremental", source, window }];
        }
        case "deposits": {
            const window = catchUpWindow(state, DEPOSIT_WINDOW_MS, SETTLEMENT_OVERLAP_MS, now);
            return window === null ? [] : [{ id: "dep:incremental", source, window }];
        }
        case "withdrawals": {
            const window = catchUpWindow(state, WITHDRAWAL_WINDOW_MS, SETTLEMENT_OVERLAP_MS, now);
            return window === null ? [] : [{ id: "wd:incremental", source, window }];
        }
        default: {
            return [];
        }
    }
};

const backfillRequests = (source: SyncSource, state: SourceState): PlannedRequest[] => {
    switch (source) {
        case "balances":
        case "fiatBuys": {
            return [];
        }
        case "p2p": {
            const window = backfillWindow(state, P2P_WINDOW_MS);
            if (window === null) {
                return [];
            }
            return (["BUY", "SELL"] as const).map((side) => ({
                id: `p2p:backfill:${window.start}:${window.end}:${side}`,
                side,
                source,
                window,
            }));
        }
        case "pay": {
            const window = backfillWindow(state, PAY_WINDOW_MS);
            return window === null ? [] : [{ id: `pay:backfill:${window.start}:${window.end}`, source, window }];
        }
        case "deposits": {
            const window = backfillWindow(state, DEPOSIT_WINDOW_MS);
            return window === null ? [] : [{ id: `dep:backfill:${window.start}:${window.end}`, source, window }];
        }
        case "withdrawals": {
            const window = backfillWindow(state, WITHDRAWAL_WINDOW_MS);
            return window === null ? [] : [{ id: `wd:backfill:${window.start}:${window.end}`, source, window }];
        }
        default: {
            return [];
        }
    }
};

const INCREMENTAL_ORDER: readonly SyncSource[] = ["balances", "p2p", "pay", "deposits", "withdrawals", "fiatBuys"];
const BACKFILL_ORDER: readonly SyncSource[] = ["p2p", "pay", "deposits", "withdrawals"];

export const planRound = (link: PlanLink, now: number): PlannedRequest[] => {
    if (link.status === "verifying") {
        return verifyRequests();
    }
    if (link.status !== "active") {
        return [];
    }
    if (link.backoffUntil !== undefined && link.backoffUntil > now) {
        return [];
    }
    if (link.lease !== undefined && link.lease.until > now) {
        return [];
    }
    const sources = link.sources ?? initialSources(now);
    const requests: PlannedRequest[] = [];
    const add = (batch: readonly PlannedRequest[]) => {
        if (requests.length + batch.length <= ROUND_LIMIT) {
            requests.push(...batch);
        }
    };
    for (const source of INCREMENTAL_ORDER) {
        const state = sources[source];
        if (state !== undefined) {
            add(incrementalRequests(source, state, now));
        }
    }
    for (const source of BACKFILL_ORDER) {
        const state = sources[source];
        if (state !== undefined && !state.backfilled) {
            add(backfillRequests(source, state));
        }
    }
    // Withdrawals are weight 18000 on a per-second bucket, so one request per round however much is due.
    const withdrawal = requests.findIndex((request) => request.source === "withdrawals");
    if (withdrawal !== -1) {
        for (let index = requests.length - 1; index > withdrawal; index -= 1) {
            if (requests[index]?.source === "withdrawals") {
                requests.splice(index, 1);
            }
        }
    }
    return requests;
};

const baseParams = (request: PlannedRequest, recvWindowMs: number, timestamp: number): QueryParam[] => {
    const params: QueryParam[] = [];
    const { window } = request;
    switch (request.source) {
        case "verify": {
            if (request.id === "verify:account") {
                params.push(["omitZeroBalances", "true"]);
            }
            break;
        }
        case "balances": {
            if (request.id === "balances:spot") {
                params.push(["omitZeroBalances", "true"]);
            }
            break;
        }
        case "p2p": {
            params.push(
                ["tradeType", request.side ?? "BUY"],
                ["startTimestamp", window?.start ?? 0],
                ["endTimestamp", window?.end ?? 0],
                ["page", request.page ?? 1],
                ["rows", 100]
            );
            break;
        }
        case "pay": {
            params.push(
                ["startTime", window?.start ?? 0],
                ["endTime", request.pageEnd ?? window?.end ?? 0],
                ["limit", 100]
            );
            break;
        }
        case "deposits":
        case "withdrawals": {
            params.push(
                ["startTime", window?.start ?? 0],
                ["endTime", window?.end ?? 0],
                ["limit", 1000],
                ["offset", ((request.page ?? 1) - 1) * 1000]
            );
            break;
        }
        case "fiatBuys": {
            params.push(["transactionType", 0]);
            if (window !== undefined) {
                params.push(["beginTime", window.start], ["endTime", window.end]);
            }
            params.push(["rows", 100], ["page", request.page ?? 1]);
            break;
        }
        default: {
            break;
        }
    }
    params.push(["recvWindow", recvWindowMs], ["timestamp", timestamp]);
    return params;
};

export const requestOf = (request: PlannedRequest, recvWindowMs: number, timestamp: number): HttpRequest => {
    const params = baseParams(request, recvWindowMs, timestamp);
    switch (request.source) {
        case "verify": {
            if (request.id === "verify:restrictions") {
                return { method: "GET", params, path: "/sapi/v1/account/apiRestrictions" };
            }
            if (request.id === "verify:account") {
                return { method: "GET", params, path: "/api/v3/account" };
            }
            return { method: "POST", params, path: "/sapi/v1/asset/get-funding-asset" };
        }
        case "balances": {
            return request.id === "balances:spot"
                ? { method: "GET", params, path: "/api/v3/account" }
                : { method: "POST", params, path: "/sapi/v1/asset/get-funding-asset" };
        }
        case "p2p": {
            return { method: "GET", params, path: "/sapi/v1/c2c/orderMatch/listUserOrderHistory" };
        }
        case "pay": {
            return { method: "GET", params, path: "/sapi/v1/pay/transactions" };
        }
        case "deposits": {
            return { method: "GET", params, path: "/sapi/v1/capital/deposit/hisrec" };
        }
        case "withdrawals": {
            return { method: "GET", params, path: "/sapi/v1/capital/withdraw/history" };
        }
        case "fiatBuys": {
            return { method: "GET", params, path: "/sapi/v1/fiat/payments" };
        }
        default: {
            throw new TypeError("Unknown Binance request source");
        }
    }
};

export interface ResponseOutcome {
    // A page that came back with every row the request asked for.
    readonly full: boolean;
    readonly id: string;
    // The oldest transaction time on the page; Pay pages backwards from it.
    readonly oldestAt?: number;
    readonly ok: boolean;
}

export interface AppliedReport {
    readonly more: boolean;
    readonly pending: readonly PlannedRequest[];
    readonly sources: Sources;
    readonly syncedAt?: number;
}

type MutableSources = { [K in SyncSource]?: SourceState };

const groupKey = (request: PlannedRequest) =>
    `${request.source}:${request.window?.start ?? "-"}:${request.window?.end ?? "-"}`;

const isIncremental = (request: PlannedRequest) => request.id.includes(":incremental") || request.id.endsWith(":first");

const nextPage = (request: PlannedRequest, outcome: ResponseOutcome): PlannedRequest | null => {
    if (!outcome.full) {
        return request;
    }
    const page = (request.page ?? 1) + 1;
    if (request.source !== "pay") {
        return { ...request, attempts: undefined, page };
    }
    const { window } = request;
    if (window === undefined || outcome.oldestAt === undefined) {
        return null;
    }
    const previousEnd = request.pageEnd ?? window.end;
    // Binance's endTime is inclusive, so the oldest row is read again and its id drops the duplicate.
    let end = Math.min(previousEnd, outcome.oldestAt);
    if (end === previousEnd) {
        end -= 1;
    }
    if (end <= window.start) {
        return null;
    }
    return { ...request, attempts: undefined, page, pageEnd: end };
};

export const applyReport = (link: PlanLink, now: number, outcomes: readonly ResponseOutcome[]): AppliedReport => {
    const sources: MutableSources = { ...(link.sources ?? initialSources(now)) };
    const outcomesById = new Map(outcomes.map((outcome) => [outcome.id, outcome]));
    const pending: PlannedRequest[] = [];
    const groups = new Map<string, PlannedRequest[]>();
    for (const request of link.round?.requests ?? []) {
        const key = groupKey(request);
        const group = groups.get(key) ?? [];
        group.push(request);
        groups.set(key, group);
    }
    let synced = false;
    for (const group of groups.values()) {
        const complete = group.every((request) => {
            const outcome = outcomesById.get(request.id);
            return outcome !== undefined && outcome.ok && !outcome.full;
        });
        const [first] = group;
        if (first === undefined) {
            continue;
        }
        if (complete) {
            synced = true;
            if (first.source === "verify") {
                continue;
            }
            const { source } = first;
            const state = sources[source];
            if (state === undefined) {
                continue;
            }
            if (source === "balances") {
                sources.balances = { backfilled: true, nextAt: now + BALANCE_INTERVAL_MS, oldest: now, through: now };
                continue;
            }
            const { window } = first;
            if (isIncremental(first)) {
                const through = window === undefined ? now : Math.max(state.through, window.end);
                let nextAt = now + SYNC_INTERVAL_MS;
                if (source === "pay") {
                    nextAt = now + PAY_INTERVAL_MS;
                } else if (source === "withdrawals" || source === "fiatBuys") {
                    nextAt = now + DAILY_INTERVAL_MS;
                }
                sources[source] = { ...state, nextAt, oldest: source === "fiatBuys" ? through : state.oldest, through };
            } else if (window !== undefined) {
                const oldest = Math.max(state.oldest, window.end);
                sources[source] = { ...state, backfilled: oldest >= state.through, oldest };
            }
            continue;
        }
        let groupOk = false;
        for (const request of group) {
            const outcome = outcomesById.get(request.id);
            if (outcome === undefined || !outcome.ok) {
                const attempts = (request.attempts ?? 0) + 1;
                if (attempts >= FAILURE_LIMIT) {
                    // One source must not stall the rest: forget the request and let its window move on.
                    const { source } = request;
                    if (source === "verify") {
                        continue;
                    }
                    const state = sources[source];
                    if (state !== undefined) {
                        if (isIncremental(request)) {
                            sources[source] = { ...state, nextAt: now + DAY_MS };
                        } else if (request.window !== undefined) {
                            const oldest = Math.max(state.oldest, request.window.end);
                            sources[source] = { ...state, backfilled: oldest >= state.through, oldest };
                        }
                    }
                    continue;
                }
                pending.push({ ...request, attempts });
                continue;
            }
            groupOk = true;
            const next = nextPage(request, outcome);
            if (next !== null) {
                pending.push(next);
            }
        }
        if (groupOk) {
            synced = true;
        }
    }
    return {
        more: hasDueWork(sources, pending, now),
        pending,
        sources,
        syncedAt: synced ? now : link.syncedAt,
    };
};

// Pending requests keep their place, but a failing one no longer starves the sources that are also due.
export const planFor = (link: PlanLink, now: number): PlannedRequest[] => {
    if (link.status === "verifying") {
        return verifyRequests();
    }
    const pending = link.round?.requests ?? [];
    if (link.status !== "active") {
        return [...pending];
    }
    const pendingIds = new Set(pending.map((request) => request.id));
    const due = planRound(link, now).filter((request) => !pendingIds.has(request.id));
    return [...pending, ...due].slice(0, ROUND_LIMIT);
};
