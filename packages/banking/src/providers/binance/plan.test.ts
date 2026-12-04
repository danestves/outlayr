import { describe, expect, it } from "vite-plus/test";

import {
    applyReport,
    DAILY_INTERVAL_MS,
    DAY_MS,
    DEPOSIT_WINDOW_MS,
    FIAT_WINDOW_MS,
    initialSources,
    PAY_INTERVAL_MS,
    PAY_WINDOW_MS,
    P2P_HISTORY_MS,
    P2P_WINDOW_MS,
    pageFull,
    planFor,
    planRound,
    requestOf,
    ROUND_LIMIT,
    WITHDRAWAL_WINDOW_MS,
} from "./plan";
import type { PlanLink, PlannedRequest, SourceState, Sources } from "./plan";

const NOW = Date.UTC(2026, 11, 4, 12);

const active = (overrides: Partial<PlanLink> = {}): PlanLink => ({
    sources: initialSources(NOW),
    status: "active",
    ...overrides,
});

// A source whose backfill is finished; `nextAt` still decides when its incremental read is due.
const done = (through = NOW, nextAt = 0): SourceState => ({ backfilled: true, nextAt, oldest: through, through });

const onlyDue = (source: keyof Sources, state: SourceState): Sources => {
    const later = done(NOW, NOW + 365 * DAY_MS);
    return {
        balances: later,
        deposits: later,
        fiatBuys: later,
        p2p: later,
        pay: later,
        withdrawals: later,
        [source]: state,
    };
};

describe("planRound", () => {
    it("plans the three verify reads for a fresh link", () => {
        expect(planRound({ status: "verifying" }, NOW).map((request) => request.id)).toStrictEqual([
            "verify:restrictions",
            "verify:account",
            "verify:funding",
        ]);
    });

    it("moves to backfill windows once verified", () => {
        const requests = planRound(active(), NOW);
        const firstBackfill = requests.find((request) => request.source === "p2p" && request.id.includes(":backfill:"));

        expect(firstBackfill?.window?.start).toBe(NOW - P2P_HISTORY_MS);
        expect(requests).toHaveLength(ROUND_LIMIT);
    });

    it("starts an incremental window one day before the last covered instant", () => {
        const through = NOW - 3_600_000;
        const sources: Sources = { ...initialSources(NOW), p2p: done(through) };
        const requests = planRound({ sources, status: "active" }, NOW);
        const buy = requests.find((request) => request.id === "p2p:incremental:BUY");

        expect(buy?.window).toStrictEqual({ end: NOW, start: through - DAY_MS });
    });

    it("keeps every incremental window inside its source's limit after a long gap", () => {
        const through = NOW - 200 * DAY_MS;
        const cases = [
            ["p2p", P2P_WINDOW_MS, DAY_MS],
            ["pay", PAY_WINDOW_MS, DAY_MS],
            ["deposits", DEPOSIT_WINDOW_MS, 7 * DAY_MS],
            ["withdrawals", WITHDRAWAL_WINDOW_MS, 7 * DAY_MS],
            ["fiatBuys", FIAT_WINDOW_MS, DAY_MS],
        ] as const;

        for (const [source, span, overlap] of cases) {
            const requests = planRound({ sources: onlyDue(source, done(through)), status: "active" }, NOW).filter(
                (request) => request.source === source && request.window !== undefined
            );

            expect(requests.length).toBeGreaterThan(0);
            for (const request of requests) {
                const { window } = request;
                if (window === undefined) {
                    throw new TypeError("expected an incremental window");
                }
                expect(window.end - window.start).toBe(span);
                expect(window.start).toBe(through - overlap);
            }
        }
    });

    it("gates Pay hourly and withdrawals and card buys daily", () => {
        const base = initialSources(NOW);
        const sources: Sources = {
            ...base,
            fiatBuys: done(NOW, NOW + DAILY_INTERVAL_MS),
            pay: done(NOW, NOW + PAY_INTERVAL_MS),
            withdrawals: done(NOW, NOW + DAILY_INTERVAL_MS),
        };

        expect(planRound({ sources, status: "active" }, NOW).some((request) => request.source === "pay")).toBeFalsy();
        expect(
            planRound({ sources, status: "active" }, NOW + PAY_INTERVAL_MS).some(
                (request) => request.source === "withdrawals"
            )
        ).toBeFalsy();
        expect(
            planRound({ sources, status: "active" }, NOW + DAILY_INTERVAL_MS).some(
                (request) => request.source === "fiatBuys"
            )
        ).toBeTruthy();
    });

    it("asks for at most one withdrawal and one card buy per round", () => {
        const requests = planRound(active(), NOW);

        expect(requests.filter((request) => request.source === "withdrawals")).toHaveLength(1);
        expect(requests.filter((request) => request.source === "fiatBuys")).toHaveLength(1);
    });

    it("keeps one withdrawal request even when a backfill window is also due", () => {
        const sources: Sources = {
            ...initialSources(NOW),
            balances: done(NOW, NOW + 1),
            deposits: done(NOW, NOW + 1),
            fiatBuys: done(NOW, NOW + 1),
            p2p: done(NOW, NOW + 1),
            pay: done(NOW, NOW + 1),
            withdrawals: { backfilled: false, nextAt: 0, oldest: NOW - 365 * DAY_MS, through: NOW },
        };
        const requests = planRound({ sources, status: "active" }, NOW);
        const withdrawals = requests.filter((request) => request.source === "withdrawals");

        expect(withdrawals).toHaveLength(1);
        expect(withdrawals[0]?.id).toBe("wd:incremental");
    });
});

describe("planFor", () => {
    it("keeps a pending request first and fills the rest of the round from other sources", () => {
        const pending: PlannedRequest = {
            attempts: 2,
            id: "dep:incremental",
            source: "deposits",
            window: { end: NOW, start: NOW - DEPOSIT_WINDOW_MS },
        };
        const planned = planFor(
            { round: { requests: [pending] }, sources: initialSources(NOW), status: "active" },
            NOW
        );

        expect(planned[0]).toStrictEqual(pending);
        expect(planned.some((request) => request.source === "p2p")).toBeTruthy();
        expect(planned).toHaveLength(ROUND_LIMIT);
    });
});

describe("applyReport", () => {
    it("pages P2P by number and Pay by its own page end", () => {
        const payWindow = { end: NOW, start: NOW - 90 * DAY_MS };
        const applied = applyReport(
            {
                round: {
                    requests: [
                        {
                            id: "p2p:incremental:BUY",
                            side: "BUY",
                            source: "p2p",
                            window: { end: NOW, start: NOW - DAY_MS },
                        },
                        {
                            id: "p2p:incremental:SELL",
                            side: "SELL",
                            source: "p2p",
                            window: { end: NOW, start: NOW - DAY_MS },
                        },
                        {
                            id: "pay:incremental",
                            source: "pay",
                            window: payWindow,
                        },
                    ],
                },
                sources: initialSources(NOW),
                status: "active",
            },
            NOW,
            [
                { full: true, id: "p2p:incremental:BUY", ok: true },
                { full: true, id: "p2p:incremental:SELL", ok: true },
                { full: true, id: "pay:incremental", ok: true, oldestAt: NOW - 1000 },
            ]
        );

        expect(applied.pending.map((request) => [request.id, request.page])).toStrictEqual([
            ["p2p:incremental:BUY", 2],
            ["p2p:incremental:SELL", 2],
            ["pay:incremental", 2],
        ]);
        const pay = applied.pending.find((request) => request.source === "pay");
        expect(pay?.window).toStrictEqual(payWindow);
        expect(pay?.pageEnd).toBe(NOW - 1000);
        expect(applied.more).toBeTruthy();
    });

    it("covers the original Pay window, never the last page boundary", () => {
        const through = NOW - 100 * DAY_MS;
        const sources: Sources = { ...initialSources(NOW), pay: done(through) };
        const request = planRound({ sources, status: "active" }, NOW).find((row) => row.source === "pay");
        if (request?.window === undefined) {
            throw new TypeError("expected a Pay window");
        }
        const { window } = request;
        const oldestAt = window.end - 5 * DAY_MS;

        const first = applyReport({ round: { requests: [request] }, sources, status: "active" }, NOW, [
            { full: true, id: request.id, ok: true, oldestAt },
        ]);
        const page: PlannedRequest | undefined = first.pending.find((row) => row.source === "pay");
        expect(page?.window).toStrictEqual(window);
        expect(page?.pageEnd).toBe(oldestAt);
        if (page === undefined) {
            throw new TypeError("expected a Pay page");
        }
        expect(requestOf(page, 15_000, NOW).params).toContainEqual(["endTime", oldestAt]);

        const last = applyReport(
            { round: { requests: first.pending }, sources: first.sources, status: "active" },
            NOW,
            [{ full: false, id: request.id, ok: true }]
        );
        expect(last.sources.pay?.through).toBe(window.end);
        expect(last.pending).toStrictEqual([]);
    });

    it("pages deposits with an offset past the first thousand rows", () => {
        const window = { end: NOW, start: NOW - DEPOSIT_WINDOW_MS };
        const request: PlannedRequest = { id: "dep:incremental", page: 2, source: "deposits", window };

        expect(requestOf(request, 15_000, NOW).params).toContainEqual(["offset", 1000]);
        expect(pageFull("deposits", 1000)).toBeTruthy();
        expect(pageFull("deposits", 999)).toBeFalsy();

        const applied = applyReport(
            {
                round: { requests: [request] },
                sources: { ...initialSources(NOW), deposits: done(NOW) },
                status: "active",
            },
            NOW,
            [{ full: true, id: "dep:incremental", ok: true }]
        );
        expect(applied.pending[0]?.page).toBe(3);
    });

    it("drops a request after three failed reports and rests its source for a day", () => {
        const pending: PlannedRequest = {
            attempts: 2,
            id: "dep:incremental",
            source: "deposits",
            window: { end: NOW, start: NOW - DEPOSIT_WINDOW_MS },
        };
        const sources: Sources = { ...initialSources(NOW), deposits: done() };
        const applied = applyReport({ round: { requests: [pending] }, sources, status: "active" }, NOW, [
            { full: false, id: "dep:incremental", ok: false },
        ]);

        expect(applied.pending).toStrictEqual([]);
        expect(applied.sources.deposits?.nextAt).toBe(NOW + DAY_MS);

        const next = planFor({ round: { requests: applied.pending }, sources: applied.sources, status: "active" }, NOW);
        expect(next.some((request) => request.source === "deposits" && request.id === "dep:incremental")).toBeFalsy();
        expect(next.some((request) => request.source === "p2p")).toBeTruthy();
    });

    it("marks a failed backfill window covered so the backfill can end", () => {
        const window = { end: NOW - 150 * DAY_MS, start: NOW - 180 * DAY_MS };
        const pending: PlannedRequest = {
            attempts: 2,
            id: `p2p:backfill:${window.start}:${window.end}:BUY`,
            side: "BUY",
            source: "p2p",
            window,
        };
        const sources: Sources = {
            ...initialSources(NOW),
            p2p: { backfilled: false, nextAt: 0, oldest: window.start, through: NOW },
        };
        const applied = applyReport({ round: { requests: [pending] }, sources, status: "active" }, NOW, [
            { full: false, id: pending.id, ok: false },
        ]);

        expect(applied.pending).toStrictEqual([]);
        expect(applied.sources.p2p?.oldest).toBe(window.end);
    });

    it("reports no more work once backfills are done and nothing is due", () => {
        const sources: Sources = {
            balances: done(NOW, NOW + 1),
            deposits: done(NOW, NOW + 1),
            fiatBuys: done(NOW, NOW + 1),
            p2p: done(NOW, NOW + 1),
            pay: done(NOW, NOW + 1),
            withdrawals: done(NOW, NOW + 1),
        };

        expect(applyReport({ sources, status: "active" }, NOW, []).more).toBeFalsy();
    });
});
