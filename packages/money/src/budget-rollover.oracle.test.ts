// This oracle owns the standing `budgetStanding` reports for a budget in a ledger zone: which wall-clock window is
// open, what the closed windows carried over, and what is left. It owns `src/budget-standing.ts#budgetStanding`
// and the window and carry code that call tree reaches.

// budgetStanding(monthly100, true, spentThrough, clock) // → from 2026-10-01, to 2026-10-31
// budgetStanding(anchoredOnThe15th, false, spentThrough, clock) // → from 2026-10-15, to 2026-11-14
// budgetStanding(monthly100, true, spentThrough, clock).carryOver // → Σ over closed months of (100 − spent in it)

// budgetStanding(monthly100, true, spentThrough, clock).effectiveLimit // → max(0, 100 + carryOver)

// A row dated on the first millisecond of March belongs to March and to nothing earlier, so every instant is spent
// in exactly one window. Windows are walked on wall-clock days and only `offsetAt` turns a stored instant into
// one, so a clock change between the start date and now must not move a window.

// The windows are a grid. Window k opens k periods after the wall-clock start date (negative k reaches before it),
// a period being a day, seven days, a calendar month or twelve of them. The open window is the last one that
// opened at or before now.

// The closed windows are those before it whose end is later than the creation instant, newest first, at most
// MAX_CARRY_PERIODS of them: the walk ceiling is stated in the source, so it is part of the carry law. Each closed
// window credits the stored limit minus what was spent in it; an overspend credits less than nothing and carries.

// The window that holds the creation instant counts in full.

// The model computes the grid on UTC day arithmetic and the sums from the rows, never from production's windows.
// The driver gives production a `spentThrough` over the same rows and records the standing it returns. Money is
// compared as exact cents divided by 100, which `roundMoney` must return.

// Limits: start days 29 to 31 (a month anchored there keeps the shorter month's day for good), a missing creation
// date, one before the start date, an unknown budget type and a start date after now are not judged.
// Any currency but USD is not judged either.

// Rate lookups, the stored amount applying to every closed window, and the wall start read at the offset in
// force on the start instant are design questions in the report.
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import type { Verdict } from "@tanstack/oracles";
import * as fc from "fast-check";

import { MAX_CARRY_PERIODS, rolloverCarry } from "./budget-rollover";
import { budgetStanding } from "./budget-standing";
import { BUDGET_TYPE } from "./budget-window";
import { wall } from "./ledger-zone";
import { buildRateTable } from "./valuation";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const TYPES = [BUDGET_TYPE.day, BUDGET_TYPE.week, BUDGET_TYPE.month, BUDGET_TYPE.year] as const;
const PERIOD_NAMES = new Map<number, string>([
    [BUDGET_TYPE.day, "day"],
    [BUDGET_TYPE.week, "week"],
    [BUDGET_TYPE.month, "month"],
    [BUDGET_TYPE.year, "year"],
]);

type Spot = "start" | "startPlus" | "mid" | "endMinus" | "end";

interface Draw {
    back: number;
    cents: number;
    spot: Spot;
}

interface History {
    afterNow: readonly number[];
    createdAt: Spot;
    createdBack: number;
    elapsed: number;
    intoPeriod: Spot;
    limitCents: number;
    offAfterMin: number;
    offBeforeMin: number;
    rollover: boolean;
    rows: readonly Draw[];
    startDay: number;
    startMonth: number;
    startYear: number;
    switchDays: number;
    type: number;
}

interface Standing {
    carryOver: number;
    effectiveLimit: number;
    from: string;
    limit: number;
    overBudget: boolean;
    period: string | null;
    remaining: number;
    rollover: boolean;
    spent: number;
    to: string;
}

interface Facts {
    clamped: boolean;
    createdMidWindow: boolean;
    dst: boolean;
    floored: boolean;
    negativeWindow: boolean;
    onBoundary: boolean;
    quietWindow: boolean;
    rowAfterNow: boolean;
}

interface Walk {
    clamped: boolean;
    credit: number;
    periods: number;
}

interface Expected extends Standing {
    facts: Facts;
    walk: Walk;
}

interface Plan {
    anchorWall: number;
    history: History;
    instants: { created: number; start: number };
    nowWall: number;
    offsetAt: (instant: number) => number;
    rows: readonly { cents: number; wall: number }[];
    startWall: number;
}

const spots: readonly Spot[] = ["start", "startPlus", "mid", "endMinus", "end"];
const spotArb = fc.constantFrom(...spots);
const offsetMinutes = fc.constantFrom(-300, -240, -210, 0, 60, 120, 330, 540, 780);

const draw = fc.record({
    back: fc.integer({ max: 130, min: 0 }),
    cents: fc.integer({ max: 60_000, min: 0 }),
    spot: spotArb,
});

const fields = {
    afterNow: fc.array(fc.integer({ max: 3, min: 1 }), { maxLength: 2 }),
    createdAt: spotArb,
    createdBack: fc.oneof(fc.integer({ max: 3, min: 0 }), fc.integer({ max: 140, min: 0 })),
    elapsed: fc.oneof(
        { arbitrary: fc.integer({ max: 14, min: 0 }), weight: 6 },
        { arbitrary: fc.integer({ max: 135, min: 100 }), weight: 1 }
    ),
    intoPeriod: spotArb,
    limitCents: fc.oneof(fc.integer({ max: 5000, min: 0 }), fc.integer({ max: 200_000, min: 0 })),
    offAfterMin: offsetMinutes,
    offBeforeMin: offsetMinutes,
    rollover: fc.boolean(),
    rows: fc.array(draw, { maxLength: 14 }),
    startDay: fc.integer({ max: 28, min: 1 }),
    startMonth: fc.integer({ max: 11, min: 0 }),
    startYear: fc.integer({ max: 2026, min: 2023 }),
    switchDays: fc.integer({ max: 900, min: 1 }),
};

const UNKNOWN_TYPES = [0, 5, 99, -1, 1000] as const;
const arbitrary: fc.Arbitrary<History> = fc.record({ ...fields, type: fc.constantFrom(...TYPES) });
const unknownArbitrary: fc.Arbitrary<History> = fc.record({ ...fields, type: fc.constantFrom(...UNKNOWN_TYPES) });

// Window k opens k periods after the start, by UTC calendar arithmetic that never touches a local Date.
function opensAt(k: number, type: number, startWall: number): number {
    if (type === BUDGET_TYPE.day) {
        return startWall + k * DAY_MS;
    }
    if (type === BUDGET_TYPE.week) {
        return startWall + 7 * k * DAY_MS;
    }
    const s = new Date(startWall);
    const timeOfDay = startWall - Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
    const months = type === BUDGET_TYPE.month ? k : 12 * k;
    return Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + months, s.getUTCDate()) + timeOfDay;
}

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

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

function resolve(history: History): Plan {
    const offBefore = history.offBeforeMin * MINUTE_MS;
    const offAfter = history.offAfterMin * MINUTE_MS;
    const startInstant = Date.UTC(history.startYear, history.startMonth, history.startDay) - offBefore;
    const switchAt = startInstant + history.switchDays * DAY_MS;
    const offsetAt = (instant: number) => (instant < switchAt ? offBefore : offAfter);
    const startWall = startInstant + offsetAt(startInstant);

    const opens = (k: number) => opensAt(k, history.type, startWall);
    const nowWall = spotIn(history.intoPeriod, opens(history.elapsed), opens(history.elapsed + 1));

    const created = spotIn(
        history.createdAt,
        opens(history.elapsed - (history.createdBack % (history.elapsed + 1))),
        opens(history.elapsed - (history.createdBack % (history.elapsed + 1)) + 1)
    );
    const createdWall = Math.min(created, nowWall);
    const createdInstant = createdWall - offsetAt(createdWall - offBefore);

    const rows = history.rows.map((row) => {
        const index = history.elapsed - (row.back % (history.elapsed + 4));
        return { cents: row.cents, wall: spotIn(row.spot, opens(index), opens(index + 1)) };
    });
    for (const [i, delta] of history.afterNow.entries()) {
        rows.push({ cents: 700 + i, wall: nowWall + delta });
    }

    return {
        anchorWall: createdInstant + offsetAt(createdInstant),
        history,
        instants: { created: createdInstant, start: startInstant },
        nowWall,
        offsetAt,
        rows,
        startWall,
    };
}

function openIndex(history: History, startWall: number, nowWall: number): number {
    let open = 0;
    while (opensAt(open + 1, history.type, startWall) <= nowWall) {
        open += 1;
    }
    while (opensAt(open, history.type, startWall) > nowWall) {
        open -= 1;
    }
    return open;
}

const sumRows = (rows: Plan["rows"], from: number, to: number): number =>
    rows.reduce((sum, row) => (row.wall >= from && row.wall <= to ? sum + row.cents : sum), 0);

function model(plan: Plan): Expected {
    const { history, nowWall, startWall } = plan;
    const opens = (k: number) => opensAt(k, history.type, startWall);
    const open = openIndex(history, startWall, nowWall);
    const spentCents = sumRows(plan.rows, opens(open), Math.min(opens(open + 1) - 1, nowWall));

    const closed: number[] = [];
    for (let k = open - 1; opens(k + 1) > plan.anchorWall && closed.length < MAX_CARRY_PERIODS; k -= 1) {
        closed.push(k);
    }
    const windowSpend = closed.map((k) => sumRows(plan.rows, opens(k), opens(k + 1) - 1));
    const walkCents = windowSpend.reduce((sum, spend) => sum + history.limitCents - spend, 0);
    const carryCents = history.rollover ? walkCents : 0;
    const amount = Math.max(0, history.limitCents + carryCents);
    const oldest = open - closed.length;

    return {
        carryOver: carryCents / 100,
        effectiveLimit: amount / 100,
        facts: {
            clamped: closed.length === MAX_CARRY_PERIODS && opens(oldest) > plan.anchorWall,
            createdMidWindow:
                closed.length > 0 && plan.anchorWall > opens(oldest) && plan.anchorWall < opens(oldest + 1),
            dst: plan.offsetAt(plan.instants.start) !== plan.offsetAt(nowWall),
            floored: history.limitCents + carryCents < 0,
            negativeWindow: history.rollover && windowSpend.some((spend) => spend > history.limitCents),
            onBoundary: plan.rows.some((row) => [...closed, open, open + 1].some((k) => row.wall === opens(k))),
            quietWindow: closed.some((_, index) => windowSpend[index] === 0),
            rowAfterNow: plan.rows.some((row) => row.wall > nowWall),
        },
        from: dayOf(opens(open)),
        limit: history.limitCents / 100,
        overBudget: spentCents > amount,
        period: PERIOD_NAMES.get(history.type) ?? null,
        remaining: (amount - spentCents) / 100,
        rollover: history.rollover,
        spent: spentCents / 100,
        to: dayOf(opens(open + 1) - 1),
        walk: { clamped: closed.length === MAX_CARRY_PERIODS, credit: walkCents / 100, periods: closed.length },
    };
}

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void): void {
    const { history } = plan;
    const spentThrough = (start: Date, last: Date) => sumRows(plan.rows, start.getTime(), last.getTime()) / 100;
    const known = PERIOD_NAMES.has(history.type);
    const opens = (k: number) => opensAt(k, history.type, plan.startWall);
    const open = openIndex(history, plan.startWall, plan.nowWall);
    const current = known
        ? { end: new Date(opens(open + 1)), start: new Date(opens(open)) }
        : { end: new Date(plan.startWall), start: new Date(plan.startWall) };
    try {
        observe(
            "standing",
            budgetStanding(
                {
                    amount: history.limitCents / 100,
                    amountUsd: history.limitCents / 100,
                    currency: "USD",
                    dateCreated: plan.instants.created,
                    rollover: history.rollover,
                    startDate: plan.instants.start,
                    type: history.type,
                },
                history.rollover,
                spentThrough,
                { currency: "USD", now: wall(plan.nowWall, 0), offsetAt: plan.offsetAt, rates: buildRateTable([]) }
            )
        );
        const walk = rolloverCarry({
            anchor: new Date(plan.anchorWall),
            current,
            limit: history.limitCents / 100,
            spentIn: (start, end) => spentThrough(start, new Date(end.getTime() - 1)),
            type: history.type,
            wall: true,
        });
        observe("walk", { ...walk, credit: Math.round(walk.credit * 100) / 100 });
    } catch (error) {
        observe("crash", String(error));
    }
}

const STATE_FACTS: readonly (readonly [keyof Facts, string])[] = [
    ["clamped", "clamped"],
    ["negativeWindow", "overspent window"],
    ["floored", "floored"],
    ["onBoundary", "boundary row"],
    ["dst", "clock change"],
    ["createdMidWindow", "created mid window"],
    ["rowAfterNow", "row after now"],
    ["quietWindow", "quiet window"],
];

const reachedStates = (_plan: Plan, _trace: unknown, expected: Expected): string[] =>
    STATE_FACTS.filter(([fact]) => expected.facts[fact]).map(([, state]) => state);

const base: History = {
    afterNow: [],
    createdAt: "start",
    createdBack: 3,
    elapsed: 5,
    intoPeriod: "mid",
    limitCents: 10_000,
    offAfterMin: -240,
    offBeforeMin: -240,
    rollover: true,
    rows: [],
    startDay: 1,
    startMonth: 0,
    startYear: 2026,
    switchDays: 900,
    type: BUDGET_TYPE.month,
};

const histories = {
    arbitrary,
    constructed: [
        {
            build: (): History => ({ ...base, createdBack: 130, elapsed: 130, type: BUDGET_TYPE.day }),
            enters: ["clamped"],
            name: "a daily budget older than the walk ceiling",
        },
        {
            build: (): History => ({ ...base, rows: [{ back: 1, cents: 25_000, spot: "mid" }] }),
            enters: ["overspent window", "quiet window"],
            name: "one overspent month between quiet months",
        },
        {
            build: (): History => ({ ...base, limitCents: 1000, rows: [{ back: 2, cents: 60_000, spot: "mid" }] }),
            enters: ["floored", "overspent window"],
            name: "a debt larger than the limit",
        },
        {
            build: (): History => ({
                ...base,
                rows: [
                    { back: 1, cents: 1234, spot: "start" },
                    { back: 1, cents: 4321, spot: "endMinus" },
                    { back: 0, cents: 777, spot: "start" },
                    { back: 2, cents: 99, spot: "end" },
                ],
            }),
            enters: ["boundary row"],
            name: "rows on the first and last millisecond of a month",
        },
        {
            build: (): History => ({ ...base, offAfterMin: -300, offBeforeMin: -240, switchDays: 120 }),
            enters: ["clock change"],
            name: "the zone's clock changes between the start and now",
        },
        {
            build: (): History => ({ ...base, createdAt: "mid", createdBack: 3 }),
            enters: ["created mid window"],
            name: "created in the middle of a month",
        },
        {
            build: (): History => ({ ...base, afterNow: [1, 2] }),
            enters: ["row after now"],
            name: "rows dated just after now",
        },
    ],
    fixedSeeds: [1, 2],
    runs: 120,
    states: [
        "clamped",
        "overspent window",
        "floored",
        "boundary row",
        "clock change",
        "created mid window",
        "row after now",
        "quiet window",
    ],
} as const;

const LIMITS =
    "USD budgets only, so no rate lookup; start days 1 to 28; a creation instant that is known, not after now and not before the start date; the four budget types; a start date at or before now; one stored amount for every window.";

type Seen = readonly { checkpoint: string; value: unknown }[];

function judged(law: string, observations: Seen, compare: (standing: Standing, walk: Walk) => Verdict | undefined) {
    const crash = observations.find((o) => o.checkpoint === "crash");
    if (crash !== undefined) {
        return violation("crash", `production threw: ${String(crash.value)}`, law);
    }
    const standing = observations.find((o) => o.checkpoint === "standing")?.value as Standing;
    const walk = observations.find((o) => o.checkpoint === "walk")?.value as Walk;
    return compare(standing, walk) ?? pass;
}

const nudged =
    (field: keyof Standing, replacement: string | number) =>
    (trace: Seen): Seen | undefined => {
        const standing = trace.find((o) => o.checkpoint === "standing");
        if (standing === undefined) {
            return undefined;
        }
        const value = standing.value as Standing;
        const current = value[field];
        const next =
            typeof current === "number" && typeof replacement === "number" ? current + replacement : replacement;
        return trace.map((o) =>
            o === standing ? { checkpoint: o.checkpoint, value: { ...value, [field]: next } } : o
        );
    };

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: nudged("from", "1999-01-01"),
            history: { constructed: "created in the middle of a month" },
            law: "open window",
            name: "a window label nudged",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("open window", observations, (standing) =>
            differs(
                "standing",
                "open window",
                [standing.from, standing.to, standing.period],
                [expected.from, expected.to, expected.period]
            )
        ),
    driver,
    histories,
    id: "budget-standing/open-window",
    law: {
        authority:
            "packages/money/src/budget-standing.test.ts:46 and :53 (a monthly window ends on the last day of its month; one anchored on the 15th ends on the 14th) and :71 (a yearly window across a clock change), run in four host zones",
        limits: LIMITS,
        statement:
            "For every budget type, start date and now, `from` and `to` are the first and last wall-clock day of the one window of the start's grid that contains now, and `period` names the type.",
    },
    model,
    owns: ["src/budget-standing.ts#budgetStanding"],
    reached: reachedStates,
    resolve,
});

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: nudged("spent", 0.01),
            history: { constructed: "rows on the first and last millisecond of a month" },
            law: "spent so far",
            name: "spent nudged by a cent",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("spent so far", observations, (standing) =>
            differs("standing", "spent so far", standing.spent, expected.spent)
        ),
    driver,
    histories,
    id: "budget-standing/spent-so-far",
    law: {
        authority:
            "packages/money/src/budget-spent.ts:8 (a window's own end counts a boundary-dated row in two windows) and packages/money/src/budget-window.ts windowEndMs (the open window is read up to the earlier of its last millisecond and now)",
        limits: LIMITS,
        statement:
            "For every history of rows, `spent` is the sum of the rows dated from the open window's first millisecond up to the earlier of now and its last millisecond, so a row at the window's end belongs to the next window and a row after now is not spent yet.",
    },
    model,
    owns: ["src/budget-standing.ts#budgetStanding"],
    reached: reachedStates,
    resolve,
});

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: nudged("carryOver", 0.01),
            history: { constructed: "one overspent month between quiet months" },
            law: "carry over",
            name: "carry nudged by a cent",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("carry over", observations, (standing) =>
            differs("standing", "carry over", standing.carryOver, expected.carryOver)
        ),
    driver,
    histories,
    id: "budget-standing/carry-over",
    law: {
        authority:
            "packages/money/src/budget-rollover.ts:11 (signed: negative is an overspend still being paid off, both directions carry) and :6 (the walk has a ceiling of MAX_CARRY_PERIODS); apps/site/content/guides/en/income-and-expense-tracker.mdx:69 (what you don't spend moves into the next period, while an overspend comes off it)",
        limits: `${LIMITS} Beyond MAX_CARRY_PERIODS closed windows the oldest are dropped, which the source states and the app never says.`,
        statement:
            "For every rollover budget, `carryOver` is the sum over the closed windows (newest first, at most MAX_CARRY_PERIODS, each ending after the creation instant) of the limit minus what was spent in that whole window, and it is 0 when the budget does not roll over.",
    },
    model,
    owns: ["src/budget-standing.ts#budgetStanding"],
    reached: reachedStates,
    resolve,
});

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: nudged("effectiveLimit", 0.01),
            history: { constructed: "a debt larger than the limit" },
            law: "what is left",
            name: "effective limit nudged by a cent",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("what is left", observations, (standing) =>
            differs(
                "standing",
                "what is left",
                [standing.limit, standing.effectiveLimit, standing.remaining, standing.overBudget, standing.rollover],
                [expected.limit, expected.effectiveLimit, expected.remaining, expected.overBudget, expected.rollover]
            )
        ),
    driver,
    histories,
    id: "budget-standing/what-is-left",
    law: {
        authority:
            "packages/money/src/budget-rollover.ts:73 (the effective limit is floored at zero; the debt stays in the carry) and the BudgetFigures fields leftover and overBudget in budget-figures.ts",
        limits: LIMITS,
        statement:
            "For every standing, `effectiveLimit` is the limit plus the carry but never below zero, `remaining` is that minus `spent` and may be negative, and `overBudget` is true exactly when `spent` is more than `effectiveLimit`.",
    },
    model,
    owns: ["src/budget-standing.ts#budgetStanding"],
    reached: reachedStates,
    resolve,
});

oracleProperty<History, Expected, Plan>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((o) =>
                    o.checkpoint === "walk"
                        ? { checkpoint: o.checkpoint, value: { ...(o.value as Walk), periods: 0 } }
                        : o
                ),
            history: { constructed: "created in the middle of a month" },
            law: "carry walk",
            name: "walk reports no periods",
        },
    ],
    check: (_plan, observations, expected) =>
        judged("carry walk", observations, (_standing, walk) => differs("walk", "carry walk", walk, expected.walk)),
    driver,
    histories,
    id: "budget-rollover/carry-walk",
    law: {
        authority:
            "apps/native/src/domain/budget-rollover.test.ts:30 (carries nothing when the current window is the first one), :68 (stops at the anchor rather than crediting windows before the budget), :78 (reports a clamp instead of walking an anchor years back: periods is MAX_CARRY_PERIODS and clamped is true) and packages/money/src/budget-rollover.ts:6 (hitting the ceiling sets clamped)",
        limits: `${LIMITS} credit is compared to the cent; clamped is read as reaching the ceiling, even when no older window would have counted.`,
        statement:
            "For every current window and anchor, `rolloverCarry` reports the number of closed windows that end after the anchor, capped at MAX_CARRY_PERIODS, whether the walk reached that cap, and the credit as the sum of the limit minus the spent in each, rollover or not.",
    },
    model,
    owns: [
        "src/budget-rollover.ts#rolloverCarry",
        "src/budget-rollover.ts#carryWindows",
        "src/budget-rollover.ts#effectiveLimit",
    ],
    reached: reachedStates,
    resolve,
});

const unknownHistories = {
    arbitrary: unknownArbitrary,
    constructed: [
        {
            build: (): History => ({ ...base, type: 1000 }),
            enters: ["unknown type"],
            name: "a budget type nothing defines",
        },
    ],
    fixedSeeds: [1, 2],
    runs: 40,
    states: ["unknown type"],
} as const;

oracleProperty<History, null, Plan>({
    calibrations: [
        {
            corrupt: nudged("period", "month"),
            history: { constructed: "a budget type nothing defines" },
            law: "unknown cadence",
            name: "an unknown type named month",
        },
    ],
    check: (_plan, observations) =>
        judged("unknown cadence", observations, (standing, walk) =>
            differs(
                "standing",
                "unknown cadence",
                [standing.period, walk],
                [null, { clamped: false, credit: 0, periods: 0 }]
            )
        ),
    driver,
    histories: unknownHistories,
    id: "budget-window/unknown-cadence",
    law: {
        authority:
            "apps/native/src/domain/budget-rollover.test.ts:96 (terminates on a type whose period cannot step backwards: nothing clamped, credited or counted) and packages/money/src/budget-window.ts:86 (the end > start guard stops an unknown or zero-length type from looping forever)",
        limits: "Only the carry result and the period name are judged for a type outside day, week, month and year; the window the standing reports for one is not stated anywhere.",
        statement:
            "For every budget type other than day, week, month and year, `budgetStanding` returns without throwing, names no period, and `rolloverCarry` carries nothing.",
    },
    model: () => null,
    owns: [
        "src/budget-standing.ts#budgetStanding",
        "src/budget-window.ts#advanceBudgetWindow",
        "src/budget-rollover.ts#carryWindows",
    ],
    reached: () => ["unknown type"],
    resolve,
});
