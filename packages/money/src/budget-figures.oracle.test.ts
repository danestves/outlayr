// This oracle owns the figures a budget shows in the device's own calendar: the window being viewed, what was spent
// in it, what the closed windows before it carried over, and what is left. It owns
// `src/budget-figures.ts#overallBudgetFigures` and `#categoryBudgetFigures` and the window and sum code they reach.

// A window is read in the zone the device is in, so a month is the span between two local midnights even when a
// clock change makes it 719 or 721 hours. Stepping back from the open window to the viewed one, and from the viewed
// one to the creation instant, lands on the grid the start date defines.

// The windows are a grid on local calendar days. Window k opens k periods after the start date: a day, seven days,
// a calendar month or twelve of them, at the start's local time of day. The open window is the last one that opened
// at or before now, and `periodOffset` moves the view by whole windows, into the future too.

// The viewed window's spent sums the rows from its first millisecond to the earlier of now and its last one. The
// carry sums, over the closed windows before the viewed one that end after the creation instant, the limit minus
// what was spent in each, anchored on the viewed window so March shows what March inherited.

// The model computes the grid on UTC arithmetic over local calendar days and turns a clock reading into an instant
// with the Date constructor. It never reads production's windows. The driver runs production under the zone's TZ and
// records the window as local clock readings. Money is compared as exact cents divided by 100.

// Limits: start days 29 to 31, a start date after now, a missing creation date, rows dated after now (the type says
// they are already filtered out), an unknown budget type and any currency but USD are not judged.

// Amounts are compared to the cent: production sums dollars as floats, so 208.02 can come back as 208.01999999999998.
// The walk ceiling is judged by the standing oracle. The viewed spent supplied by the caller in place of the sum is
// not judged.
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import type { Verdict } from "@tanstack/oracles";
import * as fc from "fast-check";

import { categoryBudgetFigures, overallBudgetFigures } from "./budget-figures";
import type { StoredBudget } from "./budget-figures";
import { MAX_CARRY_PERIODS } from "./budget-rollover";
import type { ExpenseContribution } from "./budget-spent";
import { BUDGET_TYPE } from "./budget-window";
import { buildRateTable } from "./valuation";

const ZONES = ["America/Caracas", "Europe/Madrid", "America/New_York", "Pacific/Auckland", "Asia/Kolkata"] as const;
const TYPES = [BUDGET_TYPE.day, BUDGET_TYPE.week, BUDGET_TYPE.month, BUDGET_TYPE.year] as const;
const DAY_MS = 86_400_000;
const CATEGORIES = ["a", "b", "c", null] as const;
const PARENTS = ["a", "b", null] as const;
const BUDGET_SCOPES = ["a", "b", null, "overall"] as const;

type Spot = "start" | "startPlus" | "mid" | "endMinus" | "end";
type Category = (typeof CATEGORIES)[number];
type Parent = (typeof PARENTS)[number];
type Scope = (typeof BUDGET_SCOPES)[number];
type Clock = readonly [number, number, number, number, number];

interface Draw {
    back: number;
    categoryId: Category;
    cents: number;
    parentId: Parent;
    spot: Spot;
}

interface History {
    createdAt: Spot;
    createdBack: number;
    elapsed: number;
    hour: number;
    intoPeriod: Spot;
    limitCents: number;
    offset: number;
    rollover: boolean;
    rows: readonly Draw[];
    scope: Scope;
    startDay: number;
    startMonth: number;
    startYear: number;
    type: number;
    zone: (typeof ZONES)[number];
}

interface Figures {
    amount: number;
    carry: number;
    end: Clock;
    leftover: number;
    limit: number;
    overBudget: boolean;
    spent: number;
    start: Clock;
}

interface Facts {
    boundary: boolean;
    dstWindow: boolean;
    future: boolean;
    gone: boolean;
    past: boolean;
    subcategory: boolean;
}

type Expected = Figures & { facts: Facts };

interface Plan {
    anchor: number;
    history: History;
    now: number;
    rows: readonly ExpenseContribution[];
    startDate: number;
}

const spots: readonly Spot[] = ["start", "startPlus", "mid", "endMinus", "end"];
const spotArb = fc.constantFrom(...spots);

const draw = fc.record({
    back: fc.integer({ max: 40, min: 0 }),
    categoryId: fc.constantFrom(...CATEGORIES),
    cents: fc.integer({ max: 60_000, min: 0 }),
    parentId: fc.constantFrom(...PARENTS),
    spot: spotArb,
});

const arbitrary: fc.Arbitrary<History> = fc.record({
    createdAt: spotArb,
    createdBack: fc.integer({ max: 40, min: 0 }),
    elapsed: fc.integer({ max: 14, min: 0 }),
    hour: fc.constantFrom(0, 9, 23),
    intoPeriod: spotArb,
    limitCents: fc.oneof(fc.integer({ max: 5000, min: 0 }), fc.integer({ max: 200_000, min: 0 })),
    offset: fc.integer({ max: 2, min: -5 }),
    rollover: fc.boolean(),
    rows: fc.array(draw, { maxLength: 14 }),
    scope: fc.constantFrom(...BUDGET_SCOPES),
    startDay: fc.integer({ max: 28, min: 1 }),
    startMonth: fc.integer({ max: 11, min: 0 }),
    startYear: fc.integer({ max: 2026, min: 2023 }),
    type: fc.constantFrom(...TYPES),
    zone: fc.constantFrom(...ZONES),
});

function inZone<T>(zone: string, run: () => T): T {
    const before = process.env.TZ;
    process.env.TZ = zone;
    try {
        return run();
    } finally {
        if (before === undefined) {
            delete process.env.TZ;
        } else {
            process.env.TZ = before;
        }
    }
}

const calendarOf = (start: Clock, k: number, type: number): [number, number, number] => {
    const [y, m, d] = start;
    if (type === BUDGET_TYPE.day) {
        const date = new Date(Date.UTC(y, m, d) + k * DAY_MS);
        return [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
    }
    if (type === BUDGET_TYPE.week) {
        const date = new Date(Date.UTC(y, m, d) + 7 * k * DAY_MS);
        return [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
    }
    const date = new Date(Date.UTC(y, m + (type === BUDGET_TYPE.month ? k : 12 * k), d));
    return [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
};

// The instant a local clock reading names, by the Date constructor in force.
const opensAt = (start: Clock, k: number, type: number): number => {
    const [y, m, d] = calendarOf(start, k, type);
    return new Date(y, m, d, start[3], start[4]).getTime();
};

const clockOf = (ms: number): Clock => {
    const date = new Date(ms);
    return [date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()];
};

function spotIn(spot: Spot, from: number, to: number): number {
    switch (spot) {
        case "start": {
            return from;
        }
        case "startPlus": {
            return from + 1;
        }
        case "mid": {
            return from + Math.floor((to - from) / 2);
        }
        case "endMinus": {
            return to - 1;
        }
        case "end": {
            return to;
        }
        default: {
            return from;
        }
    }
}

function resolve(history: History): Plan {
    return inZone(history.zone, () => {
        const startClock: Clock = [history.startYear, history.startMonth, history.startDay, history.hour, 0];
        const opens = (k: number) => opensAt(startClock, k, history.type);
        const now = spotIn(history.intoPeriod, opens(history.elapsed), opens(history.elapsed + 1));
        const createdIndex = history.elapsed - (history.createdBack % (history.elapsed + 1));
        const anchor = Math.min(spotIn(history.createdAt, opens(createdIndex), opens(createdIndex + 1)), now);
        const rows = history.rows.map((row): ExpenseContribution => {
            const index = history.elapsed - (row.back % (history.elapsed + 1));
            const at = Math.min(spotIn(row.spot, opens(index), opens(index + 1)), now);
            return { amount: row.cents / 100, categoryId: row.categoryId, date: new Date(at), parentId: row.parentId };
        });
        return { anchor, history, now, rows, startDate: opens(0) };
    });
}

function counts(scope: Scope, row: ExpenseContribution): boolean {
    if (scope === "overall") {
        return true;
    }
    if (scope === null) {
        return false;
    }
    return row.categoryId === scope || row.parentId === scope;
}

const sumCents = (plan: Plan, from: number, to: number): number =>
    plan.rows.reduce((sum, row) => {
        const at = row.date.getTime();
        return at >= from && at <= to && counts(plan.history.scope, row) ? sum + Math.round(row.amount * 100) : sum;
    }, 0);

function model(plan: Plan): Expected {
    const { history, now } = plan;
    return inZone(history.zone, () => {
        const startClock: Clock = [history.startYear, history.startMonth, history.startDay, history.hour, 0];
        const opens = (k: number) => opensAt(startClock, k, history.type);
        let open = 0;
        while (opens(open + 1) <= now) {
            open += 1;
        }
        const viewed = open + history.offset;
        const spent = sumCents(plan, opens(viewed), Math.min(opens(viewed + 1) - 1, now));

        const closed: number[] = [];
        for (let k = viewed - 1; opens(k + 1) > plan.anchor && closed.length < MAX_CARRY_PERIODS; k -= 1) {
            closed.push(k);
        }
        const counted = history.scope !== null;
        const credit = counted
            ? closed.reduce((sum, k) => sum + history.limitCents - sumCents(plan, opens(k), opens(k + 1) - 1), 0)
            : 0;
        const carryCents = history.rollover ? credit : 0;
        const amount = Math.max(0, history.limitCents + carryCents);
        return {
            amount: amount / 100,
            carry: carryCents / 100,
            end: clockOf(opens(viewed + 1)),
            facts: {
                boundary: plan.rows.some((row) =>
                    [viewed - 1, viewed, viewed + 1].some((k) => row.date.getTime() === opens(k))
                ),
                dstWindow:
                    opens(viewed + 1) - opens(viewed) !== calendarSpanDays(startClock, viewed, history.type) * DAY_MS,
                future: history.offset > 0,
                gone: history.scope === null,
                past: history.offset < 0,
                subcategory: plan.rows.some((row) => row.parentId !== null && row.parentId === history.scope),
            },
            leftover: (amount - spent) / 100,
            limit: history.limitCents / 100,
            overBudget: spent > amount,
            spent: spent / 100,
            start: clockOf(opens(viewed)),
        };
    });
}

function calendarSpanDays(start: Clock, k: number, type: number): number {
    const from = calendarOf(start, k, type);
    const to = calendarOf(start, k + 1, type);
    return (Date.UTC(...to) - Date.UTC(...from)) / DAY_MS;
}

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void): void {
    const { history } = plan;
    inZone(history.zone, () => {
        const budget: StoredBudget = {
            amount: history.limitCents / 100,
            amountUsd: history.limitCents / 100,
            currency: "USD",
            dateCreated: new Date(plan.anchor),
            rollover: history.rollover,
            startDate: new Date(plan.startDate),
            type: history.type,
        };
        const options = {
            displayCurrency: "USD",
            now: new Date(plan.now),
            periodOffset: history.offset,
            rates: buildRateTable([]),
        };
        try {
            const figures =
                history.scope === "overall"
                    ? overallBudgetFigures(budget, plan.rows, options)
                    : categoryBudgetFigures({ ...budget, categoryId: history.scope }, plan.rows, options);
            observe("figures", {
                amount: figures.amount,
                carry: figures.carry,
                end: clockOf(figures.window.end.getTime()),
                leftover: figures.leftover,
                limit: figures.limit,
                overBudget: figures.overBudget,
                spent: figures.spent,
                start: clockOf(figures.window.start.getTime()),
            } satisfies Figures);
        } catch (error) {
            observe("crash", String(error));
        }
    });
}

const cents = (amount: number): number => Math.round(amount * 100);

const STATE_FACTS: readonly (readonly [keyof Facts, string])[] = [
    ["boundary", "boundary row"],
    ["dstWindow", "clock change window"],
    ["future", "future window"],
    ["gone", "category gone"],
    ["past", "past window"],
    ["subcategory", "subcategory row"],
];

const reachedStates = (_plan: Plan, _trace: unknown, expected: Expected): string[] =>
    STATE_FACTS.filter(([fact]) => expected.facts[fact]).map(([, state]) => state);

const base: History = {
    createdAt: "start",
    createdBack: 3,
    elapsed: 5,
    hour: 0,
    intoPeriod: "mid",
    limitCents: 10_000,
    offset: 0,
    rollover: true,
    rows: [],
    scope: "overall",
    startDay: 1,
    startMonth: 0,
    startYear: 2026,
    type: BUDGET_TYPE.month,
    zone: "America/New_York",
};

const histories = {
    arbitrary,
    constructed: [
        {
            build: (): History => ({
                ...base,
                rows: [
                    { back: 1, categoryId: "a", cents: 1234, parentId: null, spot: "start" },
                    { back: 1, categoryId: "a", cents: 4321, parentId: null, spot: "endMinus" },
                    { back: 0, categoryId: "a", cents: 777, parentId: null, spot: "start" },
                    { back: 2, categoryId: "a", cents: 99, parentId: null, spot: "end" },
                ],
            }),
            enters: ["boundary row"],
            name: "rows on the first and last millisecond of a month",
        },
        {
            build: (): History => ({ ...base, elapsed: 9, startMonth: 1, zone: "America/New_York" }),
            enters: ["clock change window"],
            name: "a month that holds a New York clock change",
        },
        {
            build: (): History => ({ ...base, offset: 2 }),
            enters: ["future window"],
            name: "viewing two months ahead",
        },
        {
            build: (): History => ({
                ...base,
                rows: [{ back: 1, categoryId: null, cents: 500, parentId: null, spot: "mid" }],
                scope: null,
            }),
            enters: ["category gone"],
            name: "a category budget whose category is gone",
        },
        {
            build: (): History => ({ ...base, offset: -2 }),
            enters: ["past window"],
            name: "viewing two months back",
        },
        {
            build: (): History => ({
                ...base,
                rows: [
                    { back: 1, categoryId: "b", cents: 3000, parentId: "a", spot: "mid" },
                    { back: 0, categoryId: "b", cents: 2000, parentId: "a", spot: "start" },
                ],
                scope: "a",
            }),
            enters: ["subcategory row"],
            name: "a category budget with spending in a subcategory",
        },
    ],
    fixedSeeds: [1, 2],
    runs: 100,
    states: ["boundary row", "clock change window", "future window", "category gone", "past window", "subcategory row"],
} as const;

const LIMITS =
    "USD budgets only; start days 1 to 28 at hours 0, 9 and 23; five zones with and without clock changes; a creation instant that is known and not after now; the four budget types; rows dated no later than now.";

type Seen = readonly { checkpoint: string; value: unknown }[];

function judged(law: string, observations: Seen, compare: (figures: Figures) => Verdict | undefined): Verdict {
    const crash = observations.find((o) => o.checkpoint === "crash");
    if (crash !== undefined) {
        return violation("crash", `production threw: ${String(crash.value)}`, law);
    }
    const figures = observations.find((o) => o.checkpoint === "figures")?.value as Figures;
    return compare(figures) ?? pass;
}

const nudged =
    (field: "carry" | "spent" | "amount", by: number) =>
    (trace: Seen): Seen =>
        trace.map((o) =>
            o.checkpoint === "figures"
                ? {
                      checkpoint: o.checkpoint,
                      value: { ...(o.value as Figures), [field]: (o.value as Figures)[field] + by },
                  }
                : o
        );

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((o) =>
                    o.checkpoint === "figures"
                        ? { checkpoint: o.checkpoint, value: { ...(o.value as Figures), start: [1999, 0, 1, 0, 0] } }
                        : o
                ),
            history: { constructed: "viewing two months back" },
            law: "viewed window",
            name: "a window opening in 1999",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("viewed window", observations, (figures) =>
            differs("figures", "viewed window", [figures.start, figures.end], [expected.start, expected.end])
        ),
    driver,
    histories,
    id: "budget-figures/viewed-window",
    law: {
        authority:
            "packages/money/src/budget-figures.test.ts:59 (shows a past window only its own spending and what it inherited, opening on the first of February) and apps/native/src/domain/budget-rollover.test.ts:10 (local time, matching the budget math; UTC would shift every boundary by the host's offset)",
        limits: LIMITS,
        statement:
            "For every budget, now and `periodOffset`, the window is the one that many periods before or after the open window of the start's grid, from one local clock reading to the next.",
    },
    model,
    owns: ["src/budget-figures.ts#overallBudgetFigures", "src/budget-figures.ts#categoryBudgetFigures"],
    reached: reachedStates,
    resolve,
});

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: nudged("spent", 0.01),
            history: { constructed: "a category budget with spending in a subcategory" },
            law: "spent in the window",
            name: "spent nudged by a cent",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("spent in the window", observations, (figures) =>
            differs("figures", "spent in the window", cents(figures.spent), cents(expected.spent))
        ),
    driver,
    histories,
    id: "budget-figures/spent-in-the-window",
    law: {
        authority:
            "packages/money/src/budget-spent.ts:1 (a subcategory counts toward its parent's budget; a null categoryId is the overall budget), packages/money/src/budget-figures.test.ts:45 (counts nothing for a category budget whose category is gone) and :59 (a past window shows only its own spending)",
        limits: LIMITS,
        statement:
            "For every history of rows, `spent` is the sum of the rows in the viewed window up to the earlier of now and its last millisecond, counting every row for an overall budget, the rows filed under the category or one of its subcategories for a category budget, and nothing for a category budget whose category is gone.",
    },
    model,
    owns: ["src/budget-figures.ts#overallBudgetFigures", "src/budget-figures.ts#categoryBudgetFigures"],
    reached: reachedStates,
    resolve,
});

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: nudged("carry", 0.01),
            history: { constructed: "viewing two months back" },
            law: "inherited carry",
            name: "carry nudged by a cent",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("inherited carry", observations, (figures) =>
            differs("figures", "inherited carry", cents(figures.carry), cents(expected.carry))
        ),
    driver,
    histories,
    id: "budget-figures/inherited-carry",
    law: {
        authority:
            "packages/money/src/budget-rollover.ts:46 (each window adds the same rows in the same order as spentForCategory or spentForMain, so the credit is identical to theirs), budget-figures.ts:66 (anchored on the viewed window, so stepping back to March shows what March inherited) and budget-figures.test.ts:30 (a carried overspend makes the window over before its own limit)",
        limits: LIMITS,
        statement:
            "For every rollover budget, `carry` is the sum, over the closed windows before the viewed one that end after the creation instant, of the limit minus what the budget's scope spent in the whole window, and it is 0 when the budget does not roll over or its category is gone.",
    },
    model,
    owns: [
        "src/budget-figures.ts#overallBudgetFigures",
        "src/budget-figures.ts#categoryBudgetFigures",
        "src/budget-rollover.ts#rolloverCarryFrom",
    ],
    reached: reachedStates,
    resolve,
});

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: nudged("amount", 0.01),
            history: { constructed: "viewing two months back" },
            law: "what is left",
            name: "amount nudged by a cent",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("what is left", observations, (figures) =>
            differs(
                "figures",
                "what is left",
                [cents(figures.limit), cents(figures.amount), cents(figures.leftover), figures.overBudget],
                [cents(expected.limit), cents(expected.amount), cents(expected.leftover), expected.overBudget]
            )
        ),
    driver,
    histories,
    id: "budget-figures/what-is-left",
    law: {
        authority:
            "packages/money/src/budget-rollover.ts:73 (the effective limit is floored at zero; the debt stays in the carry) and packages/money/src/budget-figures.test.ts:30 (leftover is the amount minus what the window spent; over when spent passes the amount)",
        limits: LIMITS,
        statement:
            "For every budget, `amount` is the limit plus the carry but never below zero, `leftover` is that minus `spent` and may be negative, and `overBudget` is true exactly when `spent` is more than `amount`.",
    },
    model,
    owns: ["src/budget-figures.ts#overallBudgetFigures", "src/budget-figures.ts#categoryBudgetFigures"],
    reached: reachedStates,
    resolve,
});
