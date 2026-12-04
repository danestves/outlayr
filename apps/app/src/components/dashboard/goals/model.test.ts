import { ledgerGlance } from "@outlayr/money/ledger-view";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerBooks } from "@/lib/ledger-books";

import { prepareLedger } from "../../../lib/dashboard-series-ledger";
import { accountRows } from "../accounts/model";
import {
    activeTotals,
    addedByMonth,
    afterDeposit,
    contributions,
    createdGoal,
    demand,
    draftProblems,
    editedGoal,
    editedTarget,
    goalsSummary,
    goalChart,
    goalViews,
    monthlyAdded,
    monthsLate,
    neededPerMonth,
    nudgePlan,
    pacePlan,
    projectedFinish,
    riskOrder,
    standingAt,
    standingOf,
} from "./model";
import type { Goal } from "./model";

const DAY_MS = 86_400_000;
const NOW = Date.parse("2026-11-08T15:00:00Z");

const envelope = (localId: string) => ({
    deletedAt: null,
    deviceId: "device",
    localId,
    seq: 1,
    updatedAt: 0,
    userId: "owner",
});

const goal = (localId: string, fields: Partial<Goal> = {}) =>
    ({
        ...envelope(localId),
        accountId: "savings",
        currency: "USD",
        dateCreated: Date.parse("2026-01-01T12:00:00Z"),
        exchangeRate: null,
        name: localId,
        sortOrder: 0,
        startAmount: 1000,
        startAmountUsd: 1000,
        targetAmount: 10_000,
        targetAmountUsd: 10_000,
        targetDate: Date.parse("2027-01-01T12:00:00Z"),
        ...fields,
    }) as Goal;

const deposit = (localId: string, date: string, amount: number, income = true) => ({
    ...envelope(localId),
    accountId: "savings",
    amount,
    amountUsd: amount,
    categoryId: null,
    currency: "USD",
    date: Date.parse(date),
    day: 0,
    exchangeRate: null,
    income,
    note: localId,
    onceRecurring: false,
    recurringCoefficient: 1,
    recurringEndDate: null,
    recurringType: 0,
});

const transfer = (localId: string, date: string, amount: number, from: string, to: string) => ({
    ...envelope(localId),
    date: Date.parse(date),
    dateCreated: Date.parse("2026-01-01T12:00:00Z"),
    day: 0,
    exchangeRate: null,
    exchangeRateType: null,
    fromAccountId: from,
    fromAmount: amount,
    fromAmountUsd: amount,
    fromCurrency: "USD",
    month: 0,
    note: localId,
    toAccountId: to,
    toAmount: amount,
    toAmountUsd: amount,
    toCurrency: "USD",
});

function views(
    savingsGoals: Goal[],
    transactions: ReturnType<typeof deposit>[] = [],
    account: { currency: string; initialBalance: number } = { currency: "USD", initialBalance: 1000 },
    now = NOW,
    extra: {
        accounts?: readonly unknown[];
        currency?: string;
        rates?: readonly unknown[];
        transfers?: readonly unknown[];
    } = {}
) {
    const books = {
        accounts: [
            {
                ...envelope("savings"),
                ...account,
                initialBalanceDate: Date.parse("2025-12-01T12:00:00Z"),
                initialBalanceUsd: 1000,
                name: "Savings",
            },
            ...(extra.accounts ?? []),
        ],
        appMeta: [
            { key: "timeZone", value: "UTC" },
            ...(extra.currency === undefined ? [] : [{ key: "currency", value: extra.currency }]),
        ],
        budgetPlans: [],
        budgets: [],
        categories: [],
        exchangeRates: extra.rates ?? [],
        installmentAllocations: [],
        installmentPlans: [],
        installments: [],
        mainBudget: [],
        outsideMoves: [],
        outsidePayments: [],
        savingsGoals,
        transactions,
        transfers: extra.transfers ?? [],
    } as unknown as LedgerBooks;
    const ledger = prepareLedger(books, now);
    return { ledger, views: goalViews(ledger, accountRows(ledger, ledgerGlance(books, now))) };
}

describe("goal views", () => {
    it("leaves out deleted goals and payoff plans, which store a zero target", () => {
        const found = views([
            goal("trip"),
            goal("gone", { deletedAt: NOW - DAY_MS }),
            goal("payoff", { targetAmount: 0, targetAmountUsd: 0 }),
        ]).views;
        expect(found.map((view) => view.id)).toStrictEqual(["trip"]);
    });

    it("does not call a goal reached by comparing a balance with no rate against a target in another currency", () => {
        const [view] = views([goal("trip")], [], { currency: "JPY", initialBalance: 500_000 }).views;
        expect(view?.progress).toMatchObject({ fraction: 0, reached: false });
    });

    it("reads a goal that saved slower than the line from its start as behind", () => {
        const [view] = views([goal("trip")], [deposit("pay", "2026-03-01T12:00:00Z", 500)]).views;
        expect(view && standingOf(view)).toMatchObject({ kind: "behind" });
    });

    it("reads a goal past the line as ahead", () => {
        const [view] = views([goal("trip")], [deposit("pay", "2026-03-01T12:00:00Z", 8000)]).views;
        expect(view && standingOf(view)).toMatchObject({ kind: "ahead" });
    });

    it("reads where more saved money would leave the goal", () => {
        const { ledger, views: found } = views([goal("trip")], [deposit("pay", "2026-03-01T12:00:00Z", 500)]);
        const [view] = found;
        expect(view && standingAt(ledger, view, view.saved)).toMatchObject({ kind: "behind" });
        expect(view && standingAt(ledger, view, view.saved + 8000)).toMatchObject({ kind: "ahead" });
    });
});

describe("contributions", () => {
    it("lists money in since the goal began, newest first, with the balance right after each", () => {
        const { ledger, views: found } = views(
            [goal("trip")],
            [
                deposit("before", "2025-12-15T12:00:00Z", 400),
                deposit("first", "2026-02-01T12:00:00Z", 200),
                deposit("rent", "2026-03-01T12:00:00Z", 50, false),
                deposit("second", "2026-04-01T12:00:00Z", 300),
            ]
        );
        const [view] = found;
        expect(
            view && contributions(ledger, view).map(({ added, balance, day }) => ({ added, balance, day }))
        ).toStrictEqual([
            { added: 300, balance: 1850, day: "2026-04-01" },
            { added: 200, balance: 1600, day: "2026-02-01" },
        ]);
    });
});

describe("monthly added", () => {
    it("leaves out money that came in earlier in the month the goal began", () => {
        const { ledger, views: found } = views(
            [goal("trip", { dateCreated: Date.parse("2026-10-20T12:00:00Z") })],
            [deposit("before", "2026-10-05T12:00:00Z", 400), deposit("after", "2026-10-25T12:00:00Z", 150)]
        );
        const [view] = found;
        expect(view && monthlyAdded(ledger, view)[0]).toMatchObject({ added: 150, month: "2026-10" });
    });
});

describe("added by month", () => {
    it("counts one account's deposits once across its goals, from its earliest goal", () => {
        const shared = views(
            [
                goal("early", { dateCreated: Date.parse("2026-01-01T12:00:00Z") }),
                goal("late", { dateCreated: Date.parse("2026-03-01T12:00:00Z") }),
            ],
            [deposit("jan", "2026-01-15T12:00:00Z", 500), deposit("mar", "2026-03-15T12:00:00Z", 300)]
        );
        const { months } = addedByMonth(shared.ledger, shared.views);
        expect(months.find((month) => month.month === "2026-01")?.added).toBe(500);
        expect(months.find((month) => month.month === "2026-03")?.added).toBe(300);
        expect(months.reduce((sum, month) => sum + month.added, 0)).toBe(800);
    });

    it("does not count a transfer between goal accounts as added money", () => {
        const parked = views(
            [goal("first"), goal("second", { accountId: "second" })],
            [],
            { currency: "USD", initialBalance: 0 },
            NOW,
            {
                accounts: [
                    {
                        ...envelope("second"),
                        currency: "USD",
                        initialBalance: 0,
                        initialBalanceDate: Date.parse("2025-12-01T12:00:00Z"),
                        initialBalanceUsd: 0,
                        name: "Second",
                    },
                ],
                transfers: [transfer("move", "2026-10-15T12:00:00Z", 200, "savings", "second")],
            }
        );
        const first = parked.views.find((view) => view.id === "first");
        const second = parked.views.find((view) => view.id === "second");
        expect(first && monthlyAdded(parked.ledger, first).find((month) => month.month === "2026-10")).toMatchObject({
            added: 0,
            net: -200,
        });
        expect(second && monthlyAdded(parked.ledger, second).find((month) => month.month === "2026-10")).toMatchObject({
            added: 200,
            net: 200,
        });
        expect(
            addedByMonth(parked.ledger, parked.views).months.find((month) => month.month === "2026-10")
        ).toMatchObject({ added: 0 });
    });
});

const booked = views(
    [goal("trip", { targetAmount: 12_000, targetAmountUsd: 12_000, targetDate: Date.parse("2027-11-01T12:00:00Z") })],
    [
        "2026-02-01",
        "2026-03-01",
        "2026-04-01",
        "2026-05-01",
        "2026-06-01",
        "2026-07-01",
        "2026-08-01",
        "2026-09-01",
        "2026-10-01",
    ].map((day, index) => deposit(`pay-${index}`, `${day}T12:00:00Z`, 500))
);

describe("projection", () => {
    it("counts months late across a year boundary", () => {
        expect(monthsLate("2026-12-20", "2027-01-20")).toBe(1);
        expect(monthsLate("2026-12-20", "2027-03-20")).toBe(3);
        expect(monthsLate("2027-03-20", "2027-01-20")).toBe(0);
        expect(monthsLate(null, "2027-01-20")).toBe(0);
        expect(monthsLate("2027-01-20", null)).toBe(0);
    });

    it("projects the finish from the average added and says how late it lands", () => {
        const [view] = booked.views;
        expect(view && projectedFinish(booked.ledger, view)).toStrictEqual({
            day: "2028-02-08",
            lateMonths: 3,
        });
    });

    it("has no projection until a month of history has completed", () => {
        const fresh = views(
            [
                goal("fresh", {
                    dateCreated: Date.parse("2026-11-02T12:00:00Z"),
                    targetAmount: 12_000,
                    targetAmountUsd: 12_000,
                    targetDate: Date.parse("2027-11-02T12:00:00Z"),
                }),
            ],
            [deposit("pay", "2026-11-05T12:00:00Z", 300)]
        );
        const [view] = fresh.views;
        expect(view && projectedFinish(fresh.ledger, view)).toBeNull();
        const plan = view && pacePlan(fresh.ledger, view);
        expect(plan?.scenarios[0]).toMatchObject({ finishDay: null, kind: "current" });
    });

    it("does not project from the few days of an opening month", () => {
        const partial = views(
            [
                goal("late-start", {
                    dateCreated: Date.parse("2026-10-31T12:00:00Z"),
                    startAmount: 0,
                    startAmountUsd: 0,
                    targetAmount: 5000,
                    targetAmountUsd: 5000,
                    targetDate: Date.parse("2027-06-30T12:00:00Z"),
                }),
            ],
            [deposit("first", "2026-10-31T18:00:00Z", 500)],
            { currency: "USD", initialBalance: 0 },
            Date.parse("2026-11-01T15:00:00Z")
        );
        const [view] = partial.views;
        expect(view && monthlyAdded(partial.ledger, view)[0]).toMatchObject({ added: 500, month: "2026-10" });
        expect(view && projectedFinish(partial.ledger, view)).toBeNull();
        expect(view ? pacePlan(partial.ledger, view)?.scenarios[0] : undefined).toMatchObject({ finishDay: null });
    });

    it("projects nothing when deposits and withdrawals alternate and leave the balance flat", () => {
        const alternating = views(
            [goal("trip")],
            [
                deposit("jan-in", "2026-01-01T12:00:00Z", 1000),
                deposit("feb-out", "2026-02-01T12:00:00Z", 1000, false),
                deposit("mar-in", "2026-03-01T12:00:00Z", 1000),
                deposit("apr-out", "2026-04-01T12:00:00Z", 1000, false),
                deposit("may-in", "2026-05-01T12:00:00Z", 1000),
                deposit("jun-out", "2026-06-01T12:00:00Z", 1000, false),
                deposit("jul-in", "2026-07-01T12:00:00Z", 1000),
                deposit("aug-out", "2026-08-01T12:00:00Z", 1000, false),
                deposit("sep-in", "2026-09-01T12:00:00Z", 1000),
                deposit("oct-out", "2026-10-01T12:00:00Z", 1000, false),
            ]
        );
        const [view] = alternating.views;
        const months = view ? monthlyAdded(alternating.ledger, view) : [];
        expect(months.find((month) => month.month === "2026-02")).toMatchObject({ added: 0, net: -1000 });
        expect(view && projectedFinish(alternating.ledger, view)).toBeNull();
    });

    it("names the next upcoming date, not one already past", () => {
        const { ledger, views: found } = views([
            goal("overdue", { targetDate: Date.parse("2026-10-01T12:00:00Z") }),
            goal("upcoming", { targetDate: Date.parse("2027-03-01T12:00:00Z") }),
        ]);
        const summary = goalsSummary(ledger, found);
        expect(summary.next?.id).toBe("upcoming");
        expect(summary.upcoming.map(({ view }) => view.id)).toStrictEqual(["upcoming"]);
    });

    it("has no projection instead of throwing when the pace would land past the Date range", () => {
        const slow = views(
            [goal("house", { targetAmount: 100_000, targetAmountUsd: 100_000 })],
            [deposit("penny", "2026-03-01T12:00:00Z", 0.1)]
        );
        const [view] = slow.views;
        expect(view && projectedFinish(slow.ledger, view)).toBeNull();
    });

    it("orders active goals by risk, breaking a tie by target date and input order", () => {
        const { views: found } = views(
            [
                goal("late-2", {
                    targetAmount: 20_000,
                    targetAmountUsd: 20_000,
                    targetDate: Date.parse("2027-06-01T12:00:00Z"),
                }),
                goal("late", {
                    targetAmount: 20_000,
                    targetAmountUsd: 20_000,
                    targetDate: Date.parse("2027-01-01T12:00:00Z"),
                }),
                goal("late-3", {
                    targetAmount: 20_000,
                    targetAmountUsd: 20_000,
                    targetDate: Date.parse("2027-01-01T12:00:00Z"),
                }),
                goal("steady", { targetDate: Date.parse("2027-01-01T12:00:00Z") }),
                goal("early", { targetDate: Date.parse("2028-01-01T12:00:00Z") }),
                goal("open", { targetDate: null }),
            ],
            [deposit("pay", "2026-03-01T12:00:00Z", 7668)]
        );
        expect(riskOrder(found).map((view) => view.id)).toStrictEqual([
            "late",
            "late-3",
            "late-2",
            "steady",
            "early",
            "open",
        ]);
    });
});

describe("summary", () => {
    it("counts a shared account once, at the pace that meets every goal on it", () => {
        const shared = views(
            [
                goal("short", {
                    startAmount: 0,
                    startAmountUsd: 0,
                    targetAmount: 1000,
                    targetAmountUsd: 1000,
                    targetDate: Date.parse("2027-01-20T12:00:00Z"),
                }),
                goal("long", {
                    startAmount: 0,
                    startAmountUsd: 0,
                    targetAmount: 2000,
                    targetAmountUsd: 2000,
                    targetDate: Date.parse("2027-01-20T12:00:00Z"),
                }),
            ],
            [],
            { currency: "USD", initialBalance: 500 }
        );
        const summary = goalsSummary(shared.ledger, shared.views);
        expect(summary.toGo).toBe(1500);
        expect(summary.monthly).toBe(750);
        expect(summary.partial).toBe(false);
        expect(summary.needs.map(({ monthly, toGo }) => ({ monthly, toGo }))).toStrictEqual([
            { monthly: 750, toGo: 1500 },
        ]);
        const totals = activeTotals(shared.ledger, shared.views);
        expect(totals).toStrictEqual({ saved: 500, target: 2000 });
        expect((totals.target ?? 0) - (totals.saved ?? 0)).toBe(summary.toGo);
    });

    it("needs the whole remainder for a goal due today", () => {
        const due = views(
            [goal("today", { targetAmount: 1000, targetAmountUsd: 1000, targetDate: NOW - 3 * 60 * 60 * 1000 })],
            [],
            { currency: "USD", initialBalance: 400 }
        );
        const [view] = due.views;
        const summary = goalsSummary(due.ledger, due.views);
        expect(view?.targetDay).toBe("2026-11-08");
        expect(view && neededPerMonth(due.ledger, view)).toBe(600);
        expect(summary.monthly).toBe(600);
        expect(summary.next?.id).toBe("today");
        expect(view && pacePlan(due.ledger, view)).toBeNull();
    });

    it("marks a summary partial when an active goal has no rate", () => {
        const unrated = views([goal("trip")], [], { currency: "JPY", initialBalance: 500_000 });
        const summary = goalsSummary(unrated.ledger, unrated.views);
        expect(summary.active).toHaveLength(1);
        expect(summary.partial).toBe(true);
        expect(summary.toGo).toBe(0);
        expect(summary.monthly).toBe(0);
        const totals = activeTotals(unrated.ledger, unrated.views);
        expect(totals).toStrictEqual({ saved: 0, target: 0 });
        expect((totals.target ?? 0) - (totals.saved ?? 0)).toBe(summary.toGo);
    });
});

describe("pace plan", () => {
    it("lists the needed amount and rounded steps with the day each one finishes", () => {
        const [view] = booked.views;
        const plan = view && pacePlan(booked.ledger, view);
        expect(plan).toMatchObject({ average: 450, extra: 140.91, needed: 590.91 });
        expect(plan?.scenarios.map(({ amount, finishDay }) => ({ amount, finishDay }))).toStrictEqual([
            { amount: 450, finishDay: "2028-02-08" },
            { amount: 590.91, finishDay: "2027-10-08" },
            { amount: 800, finishDay: "2027-08-08" },
            { amount: 1000, finishDay: "2027-06-08" },
            { amount: 1200, finishDay: "2027-05-08" },
        ]);
    });

    it("skips a step that lands on the month the row above already finishes", () => {
        const [view] = booked.views;
        const plan = view && pacePlan(booked.ledger, view);
        const days = (plan?.scenarios ?? []).map((scenario) => scenario.finishDay);
        expect(days.every((day) => day !== null)).toBe(true);
        expect(new Set(days).size).toBe(days.length);
        expect(plan?.scenarios.filter((scenario) => scenario.kind === "step")).toHaveLength(3);
    });

    it("finishes every scenario that covers the needed amount on or before the target", () => {
        const [view] = booked.views;
        const plan = view && pacePlan(booked.ledger, view);
        const targetDay = view?.targetDay ?? "";
        const covered = (plan?.scenarios ?? []).filter((scenario) => scenario.amount >= (plan?.needed ?? 0));
        expect(covered.map((scenario) => scenario.finishDay !== null && scenario.finishDay <= targetDay)).toStrictEqual(
            [true, true, true, true]
        );
    });

    it("never finishes a larger amount later than a smaller one", () => {
        const [view] = booked.views;
        const plan = view && pacePlan(booked.ledger, view);
        const days = (plan?.scenarios ?? [])
            .toSorted((a, b) => b.amount - a.amount)
            .map((scenario) => scenario.finishDay ?? "");
        expect(days).toStrictEqual(days.toSorted());
    });

    it("rounds the needed amount up to the minor unit so the months left still clear the rest", () => {
        const pennies = views([
            goal("short", {
                targetAmount: 1100,
                targetAmountUsd: 1100,
                targetDate: Date.parse("2027-02-15T12:00:00Z"),
            }),
        ]);
        const [view] = pennies.views;
        const plan = view ? pacePlan(pennies.ledger, view) : null;
        expect(view?.progress.pace?.monthsLeft).toBe(3);
        expect(plan?.needed).toBe(33.34);
        expect((plan?.needed ?? 0) * (view?.progress.pace?.monthsLeft ?? 0)).toBeGreaterThanOrEqual(
            view?.progress.remaining ?? 0
        );
    });

    it("counts only the whole calendar months that fit before the target", () => {
        const summer = views(
            [
                goal("trip", {
                    targetAmount: 1100,
                    targetAmountUsd: 1100,
                    targetDate: Date.parse("2026-08-31T12:00:00Z"),
                }),
            ],
            [],
            { currency: "USD", initialBalance: 1000 },
            Date.parse("2026-07-01T15:00:00Z")
        );
        const [view] = summer.views;
        const plan = view ? pacePlan(summer.ledger, view) : null;
        expect(plan?.needed).toBe(100);
        expect(plan?.scenarios[1]?.finishDay).toBe("2026-08-01");
    });

    it("needs the whole remaining amount inside the final month but offers no pace plan", () => {
        const soon = views(
            [
                goal("soon", {
                    startAmount: 500,
                    startAmountUsd: 500,
                    targetAmount: 1000,
                    targetAmountUsd: 1000,
                    targetDate: Date.parse("2026-11-20T12:00:00Z"),
                }),
            ],
            [],
            { currency: "USD", initialBalance: 500 }
        );
        const [view] = soon.views;
        expect(view && neededPerMonth(soon.ledger, view)).toBe(500);
        expect(view && pacePlan(soon.ledger, view)).toBeNull();
    });

    it("needs the same calendar-month amount in the summary as in the panel", () => {
        const summer = views(
            [
                goal("trip", {
                    targetAmount: 1100,
                    targetAmountUsd: 1100,
                    targetDate: Date.parse("2026-08-31T12:00:00Z"),
                }),
            ],
            [],
            { currency: "USD", initialBalance: 1000 },
            Date.parse("2026-07-01T15:00:00Z")
        );
        const [view] = summer.views;
        const plan = view ? pacePlan(summer.ledger, view) : null;
        expect(plan?.needed).toBe(100);
        expect(goalsSummary(summer.ledger, summer.views).monthly).toBe(100);
    });

    it("clears a payment that divides exactly instead of rounding up to one more month", () => {
        const exact = views(
            [
                goal("gift", {
                    startAmount: 0,
                    startAmountUsd: 0,
                    targetAmount: 300.3,
                    targetAmountUsd: 300.3,
                    targetDate: Date.parse("2027-02-15T12:00:00Z"),
                }),
            ],
            [],
            { currency: "USD", initialBalance: 0 }
        );
        const [view] = exact.views;
        const plan = view ? pacePlan(exact.ledger, view) : null;
        expect(plan?.needed).toBe(100.1);
        expect(plan?.scenarios[1]).toMatchObject({ finishDay: "2027-02-08", monthsLate: 0 });
    });

    it("does not repeat an earlier row's finish day with a step", () => {
        const flush = views(
            [
                goal("camp", {
                    startAmount: 0,
                    startAmountUsd: 0,
                    targetAmount: 13_200,
                    targetAmountUsd: 13_200,
                    targetDate: Date.parse("2027-02-15T12:00:00Z"),
                }),
            ],
            [
                "2026-01-01",
                "2026-02-01",
                "2026-03-01",
                "2026-04-01",
                "2026-05-01",
                "2026-06-01",
                "2026-07-01",
                "2026-08-01",
                "2026-09-01",
                "2026-10-01",
            ].map((day, index) => deposit(`pay-${index}`, `${day}T12:00:00Z`, 1200)),
            { currency: "USD", initialBalance: 0 }
        );
        const [view] = flush.views;
        const plan = view ? pacePlan(flush.ledger, view) : null;
        const days = (plan?.scenarios ?? []).map((scenario) => scenario.finishDay);
        expect(new Set(days).size).toBe(days.length);
        expect(
            plan?.scenarios.some((scenario) => scenario.kind === "step" && scenario.finishDay === "2026-12-08")
        ).toBe(false);
    });

    it("has no pace plan without a target date", () => {
        const undated = views([goal("open", { targetDate: null })]);
        const [view] = undated.views;
        expect(view && pacePlan(undated.ledger, view)).toBeNull();
    });
});

describe("chart", () => {
    it("draws no pace line for a goal with no target date", () => {
        const undated = views([goal("open", { targetDate: null })]);
        const [view] = undated.views;
        const chart = view && goalChart(undated.ledger, view, null);
        expect(chart?.data.some((datum) => datum.pace !== null)).toBe(false);
        expect(chart?.data.some((datum) => datum.balance !== null)).toBe(true);
    });

    it("keeps a projection past today when the target date is already behind", () => {
        const late = views(
            [
                goal("late", {
                    dateCreated: Date.parse("2026-01-01T12:00:00Z"),
                    startAmount: 0,
                    startAmountUsd: 0,
                    targetAmount: 3000,
                    targetAmountUsd: 3000,
                    targetDate: Date.parse("2026-03-15T12:00:00Z"),
                }),
            ],
            [
                "2026-02-01",
                "2026-03-01",
                "2026-04-01",
                "2026-05-01",
                "2026-06-01",
                "2026-07-01",
                "2026-08-01",
                "2026-09-01",
                "2026-10-01",
            ].map((day, index) => deposit(`pay-${index}`, `${day}T12:00:00Z`, 100)),
            { currency: "USD", initialBalance: 0 }
        );
        const [view] = late.views;
        const projection = view ? projectedFinish(late.ledger, view) : null;
        expect(projection).not.toBeNull();
        const chart = view && goalChart(late.ledger, view, projection?.day ?? null);
        expect((chart?.data.at(-1)?.day ?? "") > late.ledger.today).toBe(true);
        expect(chart?.data.at(-1)?.projected).toEqual(expect.any(Number));
    });
});

describe("goal draft", () => {
    it("allows no target date and still rejects one in the past", () => {
        const { ledger } = views([]);
        const base = { accountId: "savings", amount: 5000, currency: "USD", name: "Trip" };
        expect(draftProblems(ledger, { ...base, day: null })).toStrictEqual([]);
        expect(draftProblems(ledger, { ...base, day: "2027-01-01" })).toStrictEqual([]);
        expect(draftProblems(ledger, { ...base, day: "2020-01-01" })).toContain("date");
        expect(draftProblems(ledger, { ...base, day: "2020-01-01" }, "2020-01-01")).toStrictEqual([]);
    });

    it("rounds the amount at the goal's currency rather than the ledger's", () => {
        const { ledger } = views([], [], { currency: "USD", initialBalance: 0 }, NOW, { currency: "JPY" });
        const draft = { accountId: "savings", amount: 0.01, currency: "USD", day: "2027-01-01", name: "Trip" };
        expect(draftProblems(ledger, draft)).toStrictEqual([]);
        expect(draftProblems(ledger, { ...draft, currency: "JPY" })).toContain("amount");
    });

    it("rounds the empty state's nudge to the minor unit", () => {
        expect(nudgePlan(4280, 2)).toStrictEqual({ monthly: 856, year: 10_272 });
    });

    it("creates a goal without a target date", () => {
        const books = { exchangeRates: [], savingsGoals: [] } as unknown as Pick<
            LedgerBooks,
            "exchangeRates" | "savingsGoals"
        >;
        const row = createdGoal(
            books,
            {
                accountId: "savings",
                currency: "USD",
                name: "Trip",
                startAmount: 1000,
                targetAmount: 5000,
                targetDate: null,
            },
            "trip",
            NOW
        );
        expect(row?.fields).toMatchObject({ targetDate: null });
    });
});

describe("goal dialog preview", () => {
    it("converts the edited target once instead of scaling a rounded figure", () => {
        const jpy = views(
            [goal("trip", { currency: "USD", targetAmount: 0.01, targetAmountUsd: 0.01 })],
            [],
            { currency: "JPY", initialBalance: 0 },
            NOW,
            {
                currency: "JPY",
                rates: [{ quote: "JPY", date: "2026-01-01", rate: 150 }],
            }
        );
        const [view] = jpy.views;
        expect(view?.target).toBe(2);
        expect(view && editedTarget(jpy.ledger, view, 100)).toBe(15_000);
    });

    it("values an edited target the way the saved goal will, not at today's rate", () => {
        const ves = views(
            [
                goal("trip", {
                    currency: "VES",
                    exchangeRate: 40,
                    startAmount: 0,
                    startAmountUsd: 0,
                    targetAmount: 4000,
                    targetAmountUsd: 100,
                }),
            ],
            [],
            { currency: "USD", initialBalance: 50 },
            NOW,
            { rates: [{ quote: "VES", date: "2026-11-08", rate: 400 }] }
        );
        const [view] = ves.views;
        expect(view?.target).toBe(100);
        expect(view && editedTarget(ves.ledger, view, 4000)).toBe(100);
        expect(view && editedTarget(ves.ledger, view, 8000)).toBe(200);
    });

    it("converts the balance with the deposit once so the preview cannot reach early", () => {
        const held = views(
            [goal("trip", { currency: "USD", targetAmount: 100.02, targetAmountUsd: 100.02 })],
            [],
            { currency: "JPY", initialBalance: 15_001 },
            NOW,
            { rates: [{ quote: "JPY", date: "2026-01-01", rate: 150 }] }
        );
        const [view] = held.views;
        expect(view?.saved).toBe(100.01);
        const penny = view && afterDeposit(held.ledger, view, 1);
        expect(penny).toStrictEqual({ added: 0, after: 100.01 });
        const dollar = view && afterDeposit(held.ledger, view, 150);
        expect(dollar?.after).toBe(101.01);
        expect(dollar?.added).toBeCloseTo(1, 2);
    });

    it("recomputes the preview progress from the edited target", () => {
        const { ledger, views: found } = views(
            [goal("trip", { startAmount: 0, startAmountUsd: 0, targetAmount: 2000, targetAmountUsd: 2000 })],
            [],
            { currency: "USD", initialBalance: 500 }
        );
        const [view] = found;
        const day = view?.targetDay ?? "";
        const before = view && demand(ledger, view.saved, view.start, view.startDay, 1000, day);
        const after = view && demand(ledger, view.saved, view.start, view.startDay, 2000, day);
        expect(before?.fraction).toBe(0.5);
        expect(after?.fraction).toBe(0.25);
        expect(after?.remaining).toBe(1500);
    });
});

describe("edited goal", () => {
    const books = { exchangeRates: [] } as unknown as Pick<LedgerBooks, "exchangeRates">;
    const euros = goal("trip", { currency: "EUR", exchangeRate: 0.8, targetAmount: 800, targetAmountUsd: 1000 });

    it("values a new target through the goal's own rate, not today's", () => {
        const row = editedGoal(books, euros, { name: "Trip", targetAmount: 1600, targetDate: NOW }, NOW);
        expect(row?.fields).toMatchObject({ targetAmount: 1600, targetAmountUsd: 2000 });
    });

    it("keeps the stored USD value when the target did not change", () => {
        const stored = { ...euros, targetAmountUsd: 1003.17 };
        const row = editedGoal(books, stored, { name: "Renamed", targetAmount: 800, targetDate: NOW }, NOW);
        expect(row?.fields).toMatchObject({ name: "Renamed", targetAmountUsd: 1003.17 });
    });

    it("clears the target date when the draft has none", () => {
        const row = editedGoal(books, euros, { name: "Trip", targetAmount: 800, targetDate: null }, NOW);
        expect(row?.fields).toMatchObject({ targetDate: null });
    });
});
