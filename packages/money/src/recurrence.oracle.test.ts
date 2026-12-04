import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import type { GeneratedHistories } from "@tanstack/oracles";
import * as fc from "fast-check";

import { RECURRING_TYPE, landingDate, nextDate, nextLanding, schedulePreview } from "./recurrence";

const ZONES = ["America/Caracas", "Europe/Madrid", "America/New_York", "America/Santiago", "Pacific/Auckland"] as const;
const SELECTABLE = [
    RECURRING_TYPE.daily,
    RECURRING_TYPE.weekly,
    RECURRING_TYPE.monthly,
    RECURRING_TYPE.yearly,
] as const;
const ANY_TYPE = [0, 1, 2, 3, 4, 5, 99] as const;
const DAY_MS = 86_400_000;

type Ymd = readonly [number, number, number];

interface Base {
    anchor: number | null;
    coef: number;
    d: number;
    h: number;
    mi: number;
    mo: number;
    type: number;
    y: number;
    zone: string;
}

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

interface Observation {
    checkpoint: string;
    value: unknown;
}

// A mutant that throws is a gap unless the check can see it, so every driver records what production did.
const guarded = (observe: (checkpoint: string, value: unknown) => void, run: () => void): void => {
    try {
        run();
    } catch (error) {
        observe("error", error instanceof Error ? error.message : String(error));
    }
};

const failed = (law: string, observations: readonly Observation[]) => {
    const error = observations.find((one) => one.checkpoint === "error")?.value;
    return error === undefined ? undefined : violation("error", `production threw: ${String(error)}`, law);
};

const originOf = (b: Base) => new Date(b.y, b.mo, b.d, b.h, b.mi);
const ymd = (date: Date): Ymd => [date.getFullYear(), date.getMonth(), date.getDate()];
const utcDay = ([y, m, d]: Ymd): number => Date.UTC(y, m, d);
// An Invalid Date reads as day null, so it stays distinguishable from a real day and from no date at all.
function dayOrNull(value: Date | null): Ymd | null | "neither a Date nor null" {
    if (value === null) {
        return null;
    }
    if (!(value instanceof Date)) {
        return "neither a Date nor null";
    }
    return Number.isNaN(value.getTime()) ? null : ymd(value);
}
const fromUtcDay = (ms: number): Ymd => {
    const date = new Date(ms);
    return [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()];
};
const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

// Independent of the Date setters production uses: calendar arithmetic on UTC day numbers.
function member(origin: Ymd, type: number, n: number, k: number, anchor: number): Ymd {
    if (type === RECURRING_TYPE.daily || type === RECURRING_TYPE.weekly) {
        const unit = type === RECURRING_TYPE.weekly ? 7 : 1;
        return fromUtcDay(utcDay(origin) + k * n * unit * DAY_MS);
    }
    const months = k * n * (type === RECURRING_TYPE.yearly ? 12 : 1);
    const total = origin[0] * 12 + origin[1] + months;
    const y = Math.floor(total / 12);
    const m = total - y * 12;
    return [y, m, Math.min(anchor, daysInMonth(y, m))];
}

const isCadence = (type: number): boolean => (SELECTABLE as readonly number[]).includes(type);
const stepsOf = (coef: number): number => (Number.isFinite(coef) ? Math.max(1, Math.round(coef)) : 1);

type Extra<X> = { [K in keyof X]: fc.Arbitrary<X[K]> };

const base = <X extends object>(types: readonly number[], coef: fc.Arbitrary<number>, extra: Extra<X>) =>
    fc.record({
        ...extra,
        anchor: fc.option(fc.integer({ max: 31, min: 1 }), { nil: null }),
        coef,
        d: fc.integer({ max: 31, min: 1 }),
        h: fc.oneof(fc.integer({ max: 23, min: 0 }), fc.constantFrom(0, 1, 2, 3)),
        mi: fc.constantFrom(0, 30, 59),
        mo: fc.integer({ max: 11, min: 0 }),
        type: fc.constantFrom(...types),
        y: fc.integer({ max: 2030, min: 2023 }),
        zone: fc.constantFrom(...ZONES),
    });

const sane = fc.integer({ max: 30, min: 1 });
const dstish = <X extends object>(types: readonly number[], extra: Extra<X>) =>
    fc.record({
        ...extra,
        anchor: fc.constant(null),
        coef: sane,
        d: fc.integer({ max: 10, min: 5 }),
        h: fc.constantFrom(0, 1, 2),
        mi: fc.constantFrom(0, 30),
        mo: fc.constantFrom(2, 3, 9, 10),
        type: fc.constantFrom(...types),
        y: fc.constantFrom(2024, 2025),
        zone: fc.constantFrom("America/New_York", "America/Santiago", "Europe/Madrid"),
    });
const anyBase = <X extends object = Record<never, never>>(
    types: readonly number[],
    coef: fc.Arbitrary<number> = sane,
    extra: Extra<X> = {} as Extra<X>
): fc.Arbitrary<Base & X> =>
    fc.oneof(
        { arbitrary: base(types, coef, extra), weight: 4 },
        { arbitrary: dstish(types, extra), weight: 1 }
    ) as fc.Arbitrary<Base & X>;

const CLAMP_CHAIN: Base = {
    anchor: 31,
    coef: 1,
    d: 28,
    h: 9,
    mi: 0,
    mo: 1,
    type: RECURRING_TYPE.monthly,
    y: 2025,
    zone: "Europe/Madrid",
};

const CHAIN_LIMITS =
    "Local calendar days only, in five zones and years 2023 to 2030; says nothing about the instant a charge is stored as, or about intervals beyond 30 months.";

// Law: the schedule's k-th charge is on the calendar day the closed form owes, however many short months it crossed.
oracleProperty<Base, Ymd[]>({
    driver: (b, observe) =>
        guarded(observe, () =>
            inZone(b.zone, () => {
                let holding = originOf(b);
                const days: Ymd[] = [];
                for (let i = 0; i < 12; i += 1) {
                    const next = nextDate(holding, b.type, b.coef, b.anchor);
                    if (next == null) {
                        break;
                    }
                    days.push(ymd(next));
                    holding = next;
                }
                observe("chain", days);
            })
        ),
    check: (_b, observations, expected) =>
        failed("chain day", observations) ?? differs("chain", "chain day", observations[0]?.value, expected) ?? pass,
    histories: {
        arbitrary: anyBase(SELECTABLE),
        constructed: [{ build: () => CLAMP_CHAIN, enters: ["clamp"], name: "31 Jan carrier clamped to 28 Feb" }],
        fixedSeeds: [1, 2],
        runs: 80,
        states: ["clamp"],
    },
    reached: (b, _trace, days) =>
        days.some((d) => d[2] < Math.min(31, b.anchor ?? originOf(b).getDate())) ? ["clamp"] : [],
    id: "recurrence/chain-day",
    law: {
        authority:
            "packages/money/src/recurrence.ts:36 (a carrier clamped from 31 Jan to 28 Feb keeps advancing from 31) and :49 (anchorDay lets the 31st come back in March; omitted, it anchors to from's own day)",
        limits: CHAIN_LIMITS,
        statement:
            "For every cadence, interval and start, feeding each nextDate result back in lands every charge on the closed-form calendar day: the anchor day, or the previous day when no anchor is given, clamped to the month length.",
    },
    model: (b) => {
        const origin = ymd(originOf(b));
        const n = stepsOf(b.coef);
        const days: Ymd[] = [];
        if (b.anchor != null) {
            for (let k = 1; k <= 12; k += 1) {
                days.push(member(origin, b.type, n, k, Math.min(31, b.anchor)));
            }
            return days;
        }
        let at = origin;
        for (let k = 1; k <= 12; k += 1) {
            at = member(at, b.type, n, 1, at[2]);
            days.push(at);
        }
        return days;
    },
    owns: ["src/recurrence.ts#nextDate", "src/recurrence.ts#addMonths", "src/recurrence.ts#anchorDayOf"],
});

// Law: a charge keeps its wall-clock time; only a wall time the zone skips that day may differ, and the chain recovers.
const timeOfDay = (id: string, histories: GeneratedHistories<Base>) =>
    oracleProperty<Base, (readonly [number, number] | null)[]>({
        driver: (b, observe) =>
            guarded(observe, () =>
                inZone(b.zone, () => {
                    let holding = originOf(b);
                    const times: (readonly [number, number])[] = [];
                    for (let i = 0; i < 10; i += 1) {
                        const next = nextDate(holding, b.type, b.coef, b.anchor);
                        if (next == null) {
                            break;
                        }
                        times.push([next.getHours(), next.getMinutes()]);
                        holding = next;
                    }
                    observe("times", times);
                })
            ),
        check: (_b, observations, expected) => {
            const thrown = failed("time of day", observations);
            if (thrown !== undefined) {
                return thrown;
            }
            const seen = observations[0]?.value as readonly (readonly [number, number])[];
            for (const [i, owed] of expected.entries()) {
                if (owed != null && (seen[i]?.[0] !== owed[0] || seen[i]?.[1] !== owed[1])) {
                    return violation("times", `charge ${i + 1} reads ${seen[i]} but owes ${owed}`, "time of day", {
                        actual: seen,
                        expected,
                    });
                }
            }
            return pass;
        },
        histories,
        reached: (_b, _trace, owed) => (owed.includes(null) ? ["gap"] : []),
        id,
        law: {
            authority:
                "packages/money/src/calendar.ts addDays JSDoc (keeps local wall time) and apps/native/src/domain/recurrence.test.ts:44 (keeps the charge's time of day)",
            limits: "A wall time the zone skips on the charge's own day is not judged, only the charges after it.",
            statement:
                "For every cadence, interval and start time, each charge reads the start's hour and minute unless that wall time does not exist on its day in the zone.",
        },
        model: (b) => {
            const n = stepsOf(b.coef);
            return inZone(b.zone, () => {
                const start = originOf(b);
                const origin = ymd(start);
                const hm = [start.getHours(), start.getMinutes()] as const;
                const owed: (readonly [number, number] | null)[] = [];
                for (let k = 1; k <= 10; k += 1) {
                    const [y, m, d] = member(origin, b.type, n, k, b.anchor ?? origin[2]);
                    const probe = new Date(y, m, d, hm[0], hm[1]);
                    owed.push(probe.getHours() === hm[0] && probe.getMinutes() === hm[1] ? hm : null);
                }
                return owed;
            });
        },
        owns: ["src/recurrence.ts#nextDate"],
    });

timeOfDay("recurrence/time-of-day", {
    arbitrary: anyBase(SELECTABLE).filter((b) => b.h >= 4),
    fixedSeeds: [1, 2],
    runs: 80,
});

timeOfDay("recurrence/time-of-day-across-dst", {
    arbitrary: dstish(SELECTABLE, {}),
    constructed: [
        {
            build: () => ({
                anchor: null,
                coef: 1,
                d: 7,
                h: 2,
                mi: 30,
                mo: 2,
                type: RECURRING_TYPE.daily,
                y: 2025,
                zone: "America/New_York",
            }),
            enters: ["gap"],
            name: "daily 02:30 chain across the New York spring-forward day",
        },
    ],
    fixedSeeds: [1],
    runs: 60,
    states: ["gap"],
});

const COEFS = fc.oneof(sane, fc.constantFrom(0, -1, -4, 0.4, 0.5, 1.5, 2.4, 2.5, 31, 100, 1000));

// Law: a coefficient that means nothing is one step and a fractional one rounds; the answer is always a real later day.
const degenerate = (id: string, histories: GeneratedHistories<Base>) =>
    oracleProperty<Base, { day: Ymd } | null>({
        driver: (b, observe) =>
            guarded(observe, () =>
                inZone(b.zone, () => {
                    const origin = originOf(b);
                    const next = nextDate(origin, b.type, b.coef, b.anchor);
                    observe("step", next === null ? null : { day: dayOrNull(next) });
                })
            ),
        check: (b, observations, expected) => {
            const thrown = failed("valid day", observations);
            if (thrown !== undefined) {
                return thrown;
            }
            const seen = observations[0]?.value;
            if (expected === null) {
                return differs("step", "no cadence", seen, null) ?? pass;
            }
            if (seen == null || (seen as { day: Ymd | null }).day == null) {
                return violation(
                    "step",
                    `coefficient ${b.coef} gave ${seen == null ? "null" : "an Invalid Date"}`,
                    "valid day",
                    {
                        actual: seen,
                        expected,
                    }
                );
            }
            return differs("step", "step size", seen, expected) ?? pass;
        },
        histories,
        reached: (b) => (isCadence(b.type) && !Number.isFinite(b.coef) ? ["nonfinite"] : []),
        id,
        law: {
            authority:
                "apps/native/src/domain/recurrence.test.ts:51 (treats a coefficient that cannot mean anything as one step; 0, -4 and 2.4 pinned) and the Date | null return type",
            limits: "NaN and infinities extend the test's 0 and -4 by reading 'cannot mean anything' literally; intervals above MAX_INTERVAL are modeled as honoured, which nothing states (design question).",
            statement:
                "For every start, cadence and numeric coefficient, nextDate is null for a non-cadence, else a real day exactly max(1, round(coefficient)) steps on (one step when not finite).",
        },
        model: (b) => {
            if (!isCadence(b.type)) {
                return null;
            }
            const origin = ymd(originOf(b));
            return { day: member(origin, b.type, stepsOf(b.coef), 1, b.anchor ?? origin[2]) };
        },
        owns: ["src/recurrence.ts#nextDate"],
    });

degenerate("recurrence/degenerate-coefficient", {
    arbitrary: anyBase([...ANY_TYPE], COEFS),
    fixedSeeds: [1, 2],
    runs: 100,
});

degenerate("recurrence/degenerate-coefficient-nonfinite", {
    arbitrary: anyBase(SELECTABLE, fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY)),
    constructed: [
        {
            build: () => ({ ...CLAMP_CHAIN, anchor: null, coef: Number.NaN }),
            enters: ["nonfinite"],
            name: "NaN interval",
        },
    ],
    fixedSeeds: [1],
    runs: 40,
    states: ["nonfinite"],
});
type PreviewHistory = Base & { count: number };
const previewBase = anyBase([...ANY_TYPE], sane, { count: fc.integer({ max: 14, min: 0 }) });

// Law: the form's preview is the closed-form schedule anchored on the first payment, flagging only pulled-off days.
oracleProperty<PreviewHistory, readonly { clamped: boolean; day: Ymd }[]>({
    driver: (b, observe) =>
        guarded(observe, () =>
            inZone(b.zone, () => {
                const charges = schedulePreview(originOf(b), b.type, b.coef, b.count);
                observe(
                    "preview",
                    charges.map((c) => ({ clamped: c.clamped, day: ymd(c.date) }))
                );
            })
        ),
    check: (_b, observations, expected) =>
        failed("preview", observations) ?? differs("preview", "preview", observations[0]?.value, expected) ?? pass,
    histories: {
        arbitrary: previewBase,
        constructed: [
            {
                build: () => ({ ...CLAMP_CHAIN, anchor: null, count: 6, d: 31, mo: 0 }),
                enters: ["clamp"],
                name: "preview from the 31st",
            },
        ],
        fixedSeeds: [1, 2],
        runs: 80,
        states: ["clamp"],
    },
    reached: (_b, _trace, charges) => (charges.some((c) => c.clamped) ? ["clamp"] : []),
    id: "recurrence/schedule-preview",
    law: {
        authority:
            "packages/money/src/recurrence.ts:77 (walked exactly as the back-fill walks, so what the form promises is what the ledger later writes) and apps/native/src/domain/recurrence.test.ts:136,144 (marks only the charges a short month pulled off the anchor; never a day cadence)",
        limits: "The back-fill itself is not run (it needs the database); the closed form stands in for its walk.",
        statement:
            "For every first payment, cadence, interval and count, schedulePreview lists count charges (none for a non-cadence) on the closed-form days anchored on the first payment's day, flagged clamped exactly when a monthly or yearly charge's day differs from that anchor.",
    },
    model: (b) => {
        if (!isCadence(b.type)) {
            return [];
        }
        const origin = ymd(originOf(b));
        const monthly = b.type === RECURRING_TYPE.monthly || b.type === RECURRING_TYPE.yearly;
        return Array.from({ length: b.count }, (_, i) => {
            const day = member(origin, b.type, stepsOf(b.coef), i + 1, origin[2]);
            return { clamped: monthly && day[2] !== origin[2], day };
        });
    },
    owns: ["src/recurrence.ts#schedulePreview"],
});

type LandingHistory = Base & { endDays: number | null; nowDays: number; nowH: number };
const landingExtra = {
    endDays: fc.option(fc.integer({ max: 900, min: -5 }), { nil: null }),
    nowDays: fc.integer({ max: 500, min: -500 }),
    nowH: fc.integer({ max: 23, min: 0 }),
};
const landingBase = anyBase([...ANY_TYPE], COEFS, landingExtra);

const ENDS_ON_LANDING: LandingHistory = {
    ...CLAMP_CHAIN,
    d: 28,
    endDays: 31,
    mo: 0,
    nowDays: 20,
    nowH: 23,
};

const landingNow = (h: LandingHistory) => new Date(h.y, h.mo, h.d + h.nowDays, h.nowH, 15);

// Law: nextLanding is the first charge of the schedule strictly after today, never past the end date.
const nextLandingLaw = (id: string, histories: GeneratedHistories<LandingHistory>) =>
    oracleProperty<LandingHistory, Ymd | null>({
        driver: (h, observe) =>
            guarded(observe, () =>
                inZone(h.zone, () => {
                    const from = originOf(h);
                    const end = h.endDays == null ? null : new Date(h.y, h.mo, h.d + h.endDays, 23, 59);
                    const landing = nextLanding(from, h.type, h.coef, end, landingNow(h), h.anchor);
                    observe("landing", dayOrNull(landing));
                })
            ),
        check: (_h, observations, expected) =>
            failed("landing", observations) ?? differs("landing", "landing", observations[0]?.value, expected) ?? pass,
        histories,
        reached: (h, _trace, landing) =>
            landing != null &&
            h.endDays != null &&
            utcDay(landing) === utcDay(ymd(new Date(h.y, h.mo, h.d + h.endDays)))
                ? ["end-day"]
                : [],
        id,
        law: {
            authority:
                "packages/money/src/recurrence.ts:105-125 (from is a member of its own schedule, so a charge still ahead of today is the landing; strictly after today; walked so clamping matches the back-fill) and apps/native/src/domain/recurrence.test.ts:63-111 (end date itself allowed, past it none)",
            limits: "Day granularity: a charge counts as ahead only on a later calendar day than now, whatever the hour; coefficients are 1 to 30.",
            statement:
                "For every carrier, cadence, interval, anchor, end date and now, nextLanding is the carrier's own day when that day is after today, else the first closed-form charge after today, and null when that is past the end date's day or the type is no cadence.",
        },
        model: (h) => {
            if (!isCadence(h.type)) {
                return null;
            }
            const origin = ymd(originOf(h));
            const todayDay = utcDay(ymd(landingNow(h)));
            const endDay = h.endDays == null ? null : utcDay(ymd(new Date(h.y, h.mo, h.d + h.endDays)));
            const n = stepsOf(h.coef);
            const anchor = h.anchor ?? origin[2];
            let landing: Ymd | null = null;
            if (utcDay(origin) > todayDay) {
                landing = origin;
            } else {
                for (let k = 1; k < 20_000; k += 1) {
                    const at = member(origin, h.type, n, k, anchor);
                    if (utcDay(at) > todayDay) {
                        landing = at;
                        break;
                    }
                }
            }
            return landing != null && endDay != null && utcDay(landing) > endDay ? null : landing;
        },
        owns: ["src/recurrence.ts#nextLanding"],
    });

nextLandingLaw("recurrence/next-landing", {
    arbitrary: landingBase,
    constructed: [{ build: () => ENDS_ON_LANDING, enters: ["end-day"], name: "landing on the end date itself" }],
    fixedSeeds: [1, 2],
    runs: 120,
    states: ["end-day"],
});

nextLandingLaw("recurrence/next-landing-nonfinite", {
    arbitrary: anyBase([...ANY_TYPE], fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY), landingExtra),
    fixedSeeds: [1],
    measured: ["end-day"],
    runs: 40,
});
type RowHistory = Base & { nowDays: number; nowH: number; nullCoef: boolean };
const rowBase = anyBase([...ANY_TYPE], sane, {
    nowDays: fc.integer({ max: 40, min: -40 }),
    nowH: fc.integer({ max: 23, min: 0 }),
    nullCoef: fc.boolean(),
});

// Law: a row's landing day is its own date while ahead, else the next charge counted from the row's calendar day.
oracleProperty<RowHistory, { ahead: boolean; day: Ymd }>({
    driver: (r, observe) =>
        guarded(observe, () =>
            inZone(r.zone, () => {
                const date = originOf(r);
                const now = new Date(r.y, r.mo, r.d + r.nowDays, r.nowH, 15);
                const landed = landingDate(
                    {
                        date,
                        recurringAnchorDay: r.anchor,
                        recurringCoefficient: r.nullCoef ? null : r.coef,
                        recurringType: r.type,
                    },
                    now
                );
                observe("landing", { day: ymd(landed), ahead: date.getTime() > now.getTime() });
            })
        ),
    check: (_r, observations, expected) =>
        failed("landing date", observations) ??
        differs("landing", "landing date", observations[0]?.value, expected) ??
        pass,
    histories: {
        arbitrary: rowBase,
        fixedSeeds: [1, 2],
        runs: 80,
    },
    id: "recurrence/landing-date",
    law: {
        authority:
            "packages/money/src/recurrence.ts:153 (the landing is computed from the row's local day, not the stored day: zone) and :105 (anchored through anchorDayOf)",
        limits: "Instant-level comparison of `date` against `now` decides 'ahead'; a null coefficient is read as 1.",
        statement:
            "For every row and now, landingDate is the row's own day when its instant is after now, else the day one step on from the row's local day anchored by its anchor day (or its own day), or the row's own day when it has no cadence.",
    },
    model: (r) => {
        const origin = ymd(originOf(r));
        const now = inZone(r.zone, () => new Date(r.y, r.mo, r.d + r.nowDays, r.nowH, 15).getTime());
        const date = inZone(r.zone, () => originOf(r).getTime());
        const ahead = date > now;
        if (ahead || !isCadence(r.type)) {
            return { ahead, day: origin };
        }
        return {
            ahead,
            day: member(origin, r.type, stepsOf(r.nullCoef ? 1 : r.coef), 1, r.anchor ?? origin[2]),
        };
    },
    owns: ["src/recurrence.ts#landingDate"],
});
