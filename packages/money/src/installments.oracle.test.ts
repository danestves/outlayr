// Owns src/installments.ts: splitTotal sums to the total with the remainder last, generateSchedule's dates and
// figures, and planStanding's oldest-first allocation. The model is UTC day numbers and BigInt, never local time.
// Limits: whole minor-unit amounts (sub-minor rounding is a design question); the process time zone is not varied.
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vite-plus/test";

import { generateSchedule, planStanding, splitTotal } from "./installments";
import type { InstallmentInterval, MonthDay, ScheduleTemplate } from "./installments";

const SCALE_DIGITS = { JPY: 0, KWD: 3, USD: 2, VES: 2, XAU: 6 } as const;
type Currency = keyof typeof SCALE_DIGITS;
const CURRENCIES = Object.keys(SCALE_DIGITS) as Currency[];
const scaleOf = (currency: Currency): number => 10 ** SCALE_DIGITS[currency];
const toMinor = (amount: number, currency: Currency): number => Math.round(amount * scaleOf(currency));

const MS_PER_DAY = 86_400_000;
const FIRST_DAY = Date.UTC(2026, 0, 1) / MS_PER_DAY;
const dayNumber = (year: number, month: number, date: number): number => Date.UTC(year, month, date) / MS_PER_DAY;
const civil = (day: number): { date: number; month: number; year: number } => {
    const utc = new Date(day * MS_PER_DAY);
    return { date: utc.getUTCDate(), month: utc.getUTCMonth(), year: utc.getUTCFullYear() };
};
const monthLength = (year: number, month: number): number => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
const localDate = (day: number, hour: number, minute = 37): Date => {
    const { date, month, year } = civil(day);
    return new Date(year, month, date, hour, minute);
};
const dayOfLocalDate = (date: Date): number => dayNumber(date.getFullYear(), date.getMonth(), date.getDate());

interface SplitHistory {
    count: number;
    currency: Currency;
    minor: number;
}

const splitHistories = fc.record({
    count: fc.integer({ max: 60, min: 1 }),
    currency: fc.constantFrom(...CURRENCIES),
    minor: fc.oneof(fc.integer({ max: 200, min: 1 }), fc.integer({ max: 100_000_000_000, min: 1 })),
});

// A figure production returned that is not a whole number must read as a mismatch, not crash the check.
function observedBig(minor: number): bigint | string {
    return Number.isInteger(minor) ? BigInt(minor) : `not a whole number: ${minor}`;
}

function splitModel({ count, minor }: SplitHistory): bigint[] {
    const total = BigInt(minor);
    const base = total / BigInt(count);
    return Array.from({ length: count }, (_, index) => (index === count - 1 ? total - base * BigInt(count - 1) : base));
}

const splitDriver = (
    { count, currency, minor }: SplitHistory,
    observe: (checkpoint: string, value: unknown) => void
) => {
    try {
        const parts = splitTotal(minor / scaleOf(currency), count, currency);
        observe(
            "parts",
            parts.map((part) => ({
                exact: part === toMinor(part, currency) / scaleOf(currency),
                minor: toMinor(part, currency),
            }))
        );
    } catch (error) {
        observe("threw", error instanceof Error ? error.message : "non-error");
    }
};

const splitConstructed = [
    { enters: ["remainder", "decimals-2"], name: "40 USD in 3", total: [4000, 3, "USD"] },
    { enters: ["remainder", "decimals-0"], name: "1000 JPY in 3", total: [1000, 3, "JPY"] },
    { enters: ["remainder", "decimals-3"], name: "100 KWD in 7", total: [100_000, 7, "KWD"] },
    { enters: ["below-count", "decimals-2"], name: "2 cents in 3", total: [2, 3, "USD"] },
    { enters: ["single", "decimals-6"], name: "one part of gold", total: [5_000_001, 1, "XAU"] },
    { enters: ["divisible", "decimals-2"], name: "even split", total: [9000, 3, "USD"] },
] as const;

function splitKind(count: number, minor: number): string {
    if (count === 1) {
        return "single";
    }
    return minor % count === 0 ? "divisible" : "remainder";
}

function statusOf(covered: number, remaining: number): string {
    if (remaining === 0) {
        return "paid";
    }
    return covered === 0 ? "unpaid" : "partial";
}

const splitReach = ({ count, currency, minor }: SplitHistory): string[] => [
    `decimals-${SCALE_DIGITS[currency]}`,
    splitKind(count, minor),
    ...(minor < count ? ["below-count"] : []),
];

const splitStates = [
    "remainder",
    "divisible",
    "single",
    "below-count",
    "decimals-0",
    "decimals-2",
    "decimals-3",
    "decimals-6",
] as const;

describe("splitTotal", () => {
    oracleProperty<SplitHistory, bigint[]>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const [parts] = trace;
                    const list = parts?.value as { exact: boolean; minor: number }[] | undefined;
                    const [first, ...rest] = list ?? [];
                    return first === undefined || rest.length === 0
                        ? undefined
                        : [{ checkpoint: "parts", value: [{ ...first, minor: first.minor + 1 }, ...rest] }];
                },
                history: { constructed: "40 USD in 3" },
                law: "split sums to the total",
                name: "one cent too many",
            },
        ],
        check: (_plan, observations, expected) => {
            const parts = observations.find(({ checkpoint }) => checkpoint === "parts")?.value as
                | { exact: boolean; minor: number }[]
                | undefined;
            if (parts === undefined) {
                return violation("parts", "no parts observed", "split sums to the total");
            }
            const total = expected.reduce((sum, part) => sum + part, 0n);
            return (
                differs(
                    "parts",
                    "split sums to the total",
                    observedBig(parts.reduce((sum, part) => sum + part.minor, 0)),
                    total
                ) ??
                differs(
                    "parts",
                    "split sums to the total",
                    parts.map((part) => part.exact),
                    parts.map(() => true),
                    "a part is not a whole number of minor units"
                ) ??
                pass
            );
        },
        driver: splitDriver,
        histories: {
            arbitrary: splitHistories,
            constructed: splitConstructed.map(({ enters, name, total: [minor, count, currency] }) => ({
                build: (): SplitHistory => ({ count, currency, minor }),
                enters,
                name,
            })),
            fixedSeeds: [1],
            runs: 150,
            states: [...splitStates],
        },
        id: "installments.split.sum",
        law: {
            authority:
                'installments.ts:98-99 `Every figure here is summed and compared in whole minor units, so 3 x 13.33 + 13.34 never drifts by a float`; installments.test.ts "splits a total in whole cents with the remainder in the last installment"',
            limits: "Totals are whole minor units; the rounding of a sub-minor total is not a law. The currency table is the oracle's copy.",
            statement:
                "For every total that is a whole number of minor units and every count of at least one, the parts splitTotal returns are whole minor units that add up to exactly that total.",
        },
        model: splitModel,
        owns: ["src/installments.ts#splitTotal"],
        reached: splitReach,
    });

    oracleProperty<SplitHistory, bigint[]>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const list = trace[0]?.value as { exact: boolean; minor: number }[] | undefined;
                    if (list === undefined || list.length < 2) {
                        return undefined;
                    }
                    const [first, second, ...rest] = list;
                    return first === undefined || second === undefined
                        ? undefined
                        : [
                              {
                                  checkpoint: "parts",
                                  value: [
                                      { ...first, minor: first.minor + 1 },
                                      { ...second, minor: second.minor - 1 },
                                      ...rest,
                                  ],
                              },
                          ];
                },
                history: { constructed: "40 USD in 3" },
                law: "remainder in the last part",
                name: "remainder moved to the first part",
            },
        ],
        check: (_plan, observations, expected) => {
            const parts = observations.find(({ checkpoint }) => checkpoint === "parts")?.value as
                | { minor: number }[]
                | undefined;
            return (
                differs(
                    "parts",
                    "remainder in the last part",
                    parts?.map((part) => observedBig(part.minor)),
                    expected
                ) ?? pass
            );
        },
        driver: splitDriver,
        histories: {
            arbitrary: splitHistories,
            constructed: splitConstructed.map(({ enters, name, total: [minor, count, currency] }) => ({
                build: (): SplitHistory => ({ count, currency, minor }),
                enters,
                name,
            })),
            fixedSeeds: [1],
            runs: 150,
            states: [...splitStates],
        },
        id: "installments.split.remainder-last",
        law: {
            authority:
                'installments.ts:101 `The remainder goes in the LAST part: the one rule a provider documents (Afterpay Pay Monthly)`; installments.test.ts splitTotal(40, 3, "USD") = [13.33, 13.33, 13.34]',
            limits: "Whole-minor-unit totals only. It does not say a total below the count is acceptable (see the positivity law).",
            statement:
                "For every whole-minor-unit total and count, the first count - 1 parts each equal the floored share and the last part takes everything left over.",
        },
        model: splitModel,
        owns: ["src/installments.ts#splitTotal"],
        reached: splitReach,
    });
});

type Mode = "each" | "total";
type IntervalSpec =
    | { kind: "days"; every: number }
    | { kind: "months"; every: number }
    | { kind: "semimonthly"; first: number; second: number };

interface ScheduleHistory {
    amountFraction: number;
    amountMinor: number;
    count: number;
    currency: Currency;
    firstDueOffset: number | null;
    interval: IntervalSpec;
    mode: Mode;
    purchaseHour: number;
    purchaseOffset: number;
    upfrontMinor: number;
}

const toMonthDay = (value: number): MonthDay => (value === 0 ? "last" : value);

function intervalOf(spec: IntervalSpec): InstallmentInterval {
    return spec.kind === "semimonthly"
        ? { days: [toMonthDay(spec.first), toMonthDay(spec.second)], kind: "semimonthly" }
        : spec;
}

function templateOf(history: ScheduleHistory): ScheduleTemplate {
    const amount = (history.amountMinor * 10 + history.amountFraction) / (10 * scaleOf(history.currency));
    return {
        amount: history.mode === "each" ? { each: amount } : { total: amount },
        count: history.count,
        currency: history.currency,
        firstDue:
            history.firstDueOffset === null
                ? undefined
                : localDate(FIRST_DAY + history.purchaseOffset + history.firstDueOffset, 22),
        interval: intervalOf(history.interval),
        purchaseDay: localDate(FIRST_DAY + history.purchaseOffset, history.purchaseHour),
        upfront: history.upfrontMinor / scaleOf(history.currency),
    };
}

interface RowView {
    day: number;
    midnight: boolean;
    minor: number;
    sequence: number;
}

function observeSchedule(history: ScheduleHistory, observe: (checkpoint: string, value: unknown) => void): void {
    let rows: RowView[] = [];
    let threw: string | null = null;
    try {
        rows = generateSchedule(templateOf(history)).map((row) => ({
            day: dayOfLocalDate(row.dueDate),
            midnight:
                new Date(row.dueDate.getFullYear(), row.dueDate.getMonth(), row.dueDate.getDate()).getTime() ===
                row.dueDate.getTime(),
            minor: toMinor(row.amount, history.currency),
            sequence: row.sequence,
        }));
    } catch (error) {
        threw = error instanceof Error ? error.message : "non-error";
    }
    observe("threw", threw);
    observe("rows", rows);
}

const base = {
    amountFraction: fc.constant(0),
    count: fc.integer({ max: 60, min: 1 }),
    currency: fc.constantFrom(...CURRENCIES),
    mode: fc.constantFrom<Mode>("each", "total"),
    purchaseHour: fc.integer({ max: 23, min: 0 }),
    purchaseOffset: fc.integer({ max: 1500, min: 0 }),
    upfrontMinor: fc.oneof(fc.constant(0), fc.integer({ max: 100_000, min: 1 })),
};

const dayMonthIntervals = fc.oneof<fc.Arbitrary<IntervalSpec>[]>(
    fc.record({ every: fc.integer({ max: 70, min: 1 }), kind: fc.constant("days" as const) }),
    fc.record({ every: fc.integer({ max: 14, min: 1 }), kind: fc.constant("months" as const) })
);

const semimonthlyIntervals = fc.record({
    first: fc.integer({ max: 31, min: 0 }),
    kind: fc.constant("semimonthly" as const),
    second: fc.integer({ max: 31, min: 0 }),
});

const anchor = fc.option(fc.integer({ max: 120, min: -45 }), { nil: null });

const amountOf = fc.integer({ max: 1_000_000, min: 1 });

const monthsAndDaysHistories = fc.record({
    ...base,
    amountMinor: amountOf,
    firstDueOffset: anchor,
    interval: dayMonthIntervals,
});

const semimonthlyHistories = fc.record({
    ...base,
    amountMinor: amountOf,
    firstDueOffset: anchor,
    interval: semimonthlyIntervals,
});

const scheduleHistory = (over: Partial<ScheduleHistory>): ScheduleHistory => ({
    amountFraction: 0,
    amountMinor: 100_000,
    count: 4,
    currency: "USD",
    firstDueOffset: null,
    interval: { every: 14, kind: "days" },
    mode: "total",
    purchaseHour: 15,
    purchaseOffset: 0,
    upfrontMinor: 0,
    ...over,
});

const offsetOf = (year: number, month: number, date: number): number => dayNumber(year, month - 1, date) - FIRST_DAY;

// Model of the civil days of the cuotas, in day numbers.
function slotsOf(year: number, month: number, spec: Extract<IntervalSpec, { kind: "semimonthly" }>): number[] {
    const days = [spec.first, spec.second].map((value) =>
        Math.min(value === 0 ? monthLength(year, month) : value, monthLength(year, month))
    );
    return [...new Set(days)].toSorted((a, b) => a - b).map((date) => dayNumber(year, month, date));
}

function nextSlot(afterDay: number, spec: Extract<IntervalSpec, { kind: "semimonthly" }>, inclusive: boolean): number {
    const { month, year } = civil(afterDay);
    for (let offset = 0; offset < 3; offset += 1) {
        const target = new Date(Date.UTC(year, month + offset, 1));
        const found = slotsOf(target.getUTCFullYear(), target.getUTCMonth(), spec).find((slot) =>
            inclusive ? slot >= afterDay : slot > afterDay
        );
        if (found !== undefined) {
            return found;
        }
    }
    throw new Error("a semimonthly interval always has a day within two months");
}

interface DatesExpected {
    allowedFirst: number[];
    rest: number[];
    upfrontDay: number;
}

function datesModel(history: ScheduleHistory): DatesExpected {
    const purchaseDay = FIRST_DAY + history.purchaseOffset;
    const firstDue = history.firstDueOffset === null ? null : purchaseDay + history.firstDueOffset;
    const { count, interval } = history;
    const indexes = Array.from({ length: count }, (_, index) => index);
    if (interval.kind === "days") {
        const start = firstDue ?? purchaseDay + interval.every;
        const days = indexes.map((index) => start + index * interval.every);
        return { allowedFirst: [days[0] ?? start], rest: days.slice(1), upfrontDay: purchaseDay };
    }
    if (interval.kind === "months") {
        const source = civil(firstDue ?? purchaseDay);
        const days = indexes.map((index) => {
            const steps = (firstDue === null ? index + 1 : index) * interval.every;
            const target = new Date(Date.UTC(source.year, source.month + steps, 1));
            const year = target.getUTCFullYear();
            const month = target.getUTCMonth();
            return dayNumber(year, month, Math.min(source.date, monthLength(year, month)));
        });
        return { allowedFirst: [days[0] ?? purchaseDay], rest: days.slice(1), upfrontDay: purchaseDay };
    }
    const first =
        firstDue === null
            ? [nextSlot(purchaseDay, interval, false), nextSlot(purchaseDay, interval, true)]
            : [firstDue];
    const rest: number[] = [];
    let previous = first[0] ?? purchaseDay;
    for (let index = 1; index < count; index += 1) {
        previous = nextSlot(previous, interval, false);
        rest.push(previous);
    }
    return { allowedFirst: first, rest, upfrontDay: purchaseDay };
}

function datesCheck(
    history: ScheduleHistory,
    observations: readonly { checkpoint: string; value: unknown }[],
    expected: DatesExpected,
    law: string
) {
    const rows = observations.find(({ checkpoint }) => checkpoint === "rows")?.value as RowView[] | undefined;
    const threw = observations.find(({ checkpoint }) => checkpoint === "threw")?.value;
    const belowCount =
        history.mode === "total" &&
        Math.round((history.amountMinor * 10 + history.amountFraction) / 10) < history.count;
    if (threw !== null) {
        return belowCount
            ? pass
            : violation("threw", "a valid template must produce a schedule", law, {
                  actual: threw,
                  expected: null,
              });
    }
    if (rows === undefined) {
        return violation("threw", "a valid template must produce a schedule", law, {
            actual: threw,
            expected: null,
        });
    }
    const cuotas = rows.filter((row) => row.sequence > 0);
    const [first, ...rest] = cuotas;
    const firstOk = first !== undefined && expected.allowedFirst.includes(first.day);
    return (
        differs(
            "rows",
            law,
            rest.map((row) => row.day),
            expected.rest
        ) ??
        (firstOk
            ? undefined
            : violation("rows", "the first cuota is not on an allowed day", law, {
                  actual: first?.day,
                  expected: expected.allowedFirst,
              })) ??
        differs(
            "rows",
            law,
            cuotas.map((row) => row.midnight),
            cuotas.map(() => true),
            "a due date is not the start of its local day"
        ) ??
        differs(
            "rows",
            law,
            rows.filter((row) => row.sequence === 0).map((row) => row.day),
            history.upfrontMinor > 0 ? [expected.upfrontDay] : [],
            "the upfront row is not on the purchase day"
        ) ??
        pass
    );
}

const datesStates = ["clamped-month", "firstDue", "from-purchase", "long"] as const;

function datesReach(history: ScheduleHistory): string[] {
    const { interval } = history;
    const purchase = civil(FIRST_DAY + history.purchaseOffset);
    const clamped =
        interval.kind === "months" &&
        (history.firstDueOffset === null
            ? purchase.date
            : civil(FIRST_DAY + history.purchaseOffset + history.firstDueOffset).date) > 28;
    return [
        history.firstDueOffset === null ? "from-purchase" : "firstDue",
        ...(clamped ? ["clamped-month"] : []),
        ...(history.count >= 24 ? ["long"] : []),
    ];
}

describe("generateSchedule dates", () => {
    oracleProperty<ScheduleHistory, DatesExpected>({
        calibrations: [
            {
                corrupt: (trace) => {
                    const rows = trace.find(({ checkpoint }) => checkpoint === "rows")?.value as RowView[] | undefined;
                    return rows === undefined || rows.length < 3
                        ? undefined
                        : [
                              { checkpoint: "threw", value: null },
                              {
                                  checkpoint: "rows",
                                  value: rows.map((row, index) => (index === 2 ? { ...row, day: row.day + 1 } : row)),
                              },
                          ];
                },
                history: { constructed: "31st drags no other month" },
                law: "day and month cuotas fall on their anchored civil days",
                name: "third cuota a day late",
            },
        ],
        check: (_plan, observations, expected) =>
            datesCheck(_plan, observations, expected, "day and month cuotas fall on their anchored civil days"),
        driver: observeSchedule,
        histories: {
            arbitrary: monthsAndDaysHistories,
            constructed: [
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 4,
                            interval: { every: 1, kind: "months" },
                            purchaseOffset: offsetOf(2027, 1, 31),
                        }),
                    enters: ["clamped-month", "from-purchase"],
                    name: "31st drags no other month",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 4,
                            firstDueOffset: offsetOf(2028, 1, 31) - offsetOf(2028, 1, 10),
                            interval: { every: 1, kind: "months" },
                            purchaseOffset: offsetOf(2028, 1, 10),
                            upfrontMinor: 6000,
                        }),
                    enters: ["clamped-month", "firstDue"],
                    name: "first due on a leap 31st",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 26,
                            interval: { every: 14, kind: "days" },
                            purchaseOffset: offsetOf(2026, 3, 1),
                            upfrontMinor: 5000,
                        }),
                    enters: ["from-purchase", "long"],
                    name: "fortnightly across clock changes",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 3,
                            firstDueOffset: 2,
                            interval: { every: 30, kind: "days" },
                            purchaseOffset: 100,
                        }),
                    enters: ["firstDue"],
                    name: "thirty days from an explicit first due",
                },
            ],
            fixedSeeds: [1],
            runs: 200,
            states: [...datesStates],
        },
        id: "installments.dates.days-and-months",
        law: {
            authority:
                'installments.ts:79 `Monthly dates are measured from their anchor, not the previous date, so a month clamped to the 28th drags no others`; installments.ts interface `firstDue`, `Upfront excluded`, `0 is the upfront`; installments.test.ts "clamps a month-end day to short months without drifting after them" and "counts days from an explicit first due date"; calendar.ts:96-97 clock-shift days are 23 or 25 hours long',
            limits: "Process time zone only; no due date carries a time of day; counts above 60 and intervals above 70 days or 14 months are not generated; a total below one minor unit per cuota is refused by the positivity law.",
            statement:
                "For every day or month interval, count, purchase day and optional first due, cuota i falls on the local start of the civil day that is the anchor (the first due, else the purchase day plus one step) plus i steps, with a month step landing on the anchor's day of month clamped to the month length, and the upfront row, when it is at least one minor unit, falls on the purchase day.",
        },
        model: datesModel,
        owns: ["src/installments.ts#generateSchedule"],
        reached: datesReach,
        work: { ratio: 1 },
    });

    oracleProperty<ScheduleHistory, DatesExpected>({
        check: (plan, observations, expected) =>
            datesCheck(
                plan,
                observations,
                expected,
                "semimonthly cuotas fall on the distinct clamped days of each month"
            ),
        driver: observeSchedule,
        histories: {
            arbitrary: semimonthlyHistories,
            constructed: [
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 4,
                            interval: { first: 15, kind: "semimonthly", second: 0 },
                            purchaseOffset: offsetOf(2027, 1, 20),
                        }),
                    enters: ["from-purchase", "clamped-month"],
                    name: "15th and last across February",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 3,
                            interval: { first: 30, kind: "semimonthly", second: 0 },
                            purchaseOffset: offsetOf(2027, 2, 1),
                        }),
                    enters: ["from-purchase", "clamped-month"],
                    name: "30th and last both clamp onto Feb 28",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 4,
                            firstDueOffset: offsetOf(2026, 11, 1) - offsetOf(2026, 10, 18),
                            interval: { first: 16, kind: "semimonthly", second: 1 },
                            purchaseOffset: offsetOf(2026, 10, 18),
                        }),
                    enters: ["firstDue"],
                    name: "days given out of order",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            count: 5,
                            interval: { first: 15, kind: "semimonthly", second: 15 },
                            purchaseOffset: 40,
                        }),
                    enters: ["from-purchase"],
                    name: "the same day twice",
                },
            ],
            fixedSeeds: [1],
            runs: 200,
            states: ["clamped-month", "firstDue", "from-purchase"],
        },
        id: "installments.dates.semimonthly",
        law: {
            authority:
                'installments.test.ts "falls on two fixed days a month, clamping the last day" and "does not repeat a day when both fixed days clamp onto it"; installments.ts `MonthDay = number | "last"` and the validation message `A semimonthly day is 1 to 31 or the last day`',
            limits: "A plan bought on one of its own days may start that day or the next slot (both accepted). A first due that is not one of the two days is kept as the first cuota; only its own text in the interface supports that. A total below one minor unit per cuota is refused by the positivity law.",
            statement:
                "For every pair of month days (1 to 31 or last, in either order, equal or not), count and purchase day, each cuota after the first falls on the next distinct clamped day of the pair strictly after the previous one, and the first is the first due when given, else the nearest day on or after the purchase day.",
        },
        model: datesModel,
        owns: ["src/installments.ts#generateSchedule"],
        work: { ratio: 1 },
        reached: (history) => {
            const { interval } = history;
            const clamps =
                interval.kind === "semimonthly" &&
                [interval.first, interval.second].some((day) => day === 0 || day >= 29);
            return [
                history.firstDueOffset === null ? "from-purchase" : "firstDue",
                ...(clamps ? ["clamped-month"] : []),
            ];
        },
    });
});

interface FiguresExpected {
    cuotas: bigint[];
    upfront: bigint;
}

describe("generateSchedule figures", () => {
    const histories = fc.record({
        ...base,
        amountMinor: fc.oneof(fc.integer({ max: 500, min: 1 }), fc.integer({ max: 1_000_000_000, min: 1 })),
        firstDueOffset: fc.constant(null),
        interval: fc.record({ every: fc.constant(14), kind: fc.constant("days" as const) }),
    });

    oracleProperty<ScheduleHistory, FiguresExpected>({
        check: (history, observations, expected) => {
            const rows = observations.find(({ checkpoint }) => checkpoint === "rows")?.value as RowView[] | undefined;
            const threw = observations.find(({ checkpoint }) => checkpoint === "threw")?.value;
            if (threw !== null || rows === undefined) {
                return history.mode === "total" && history.amountMinor < history.count && threw !== null
                    ? pass
                    : violation("threw", "a valid template must produce a schedule", "schedule figures", {
                          actual: threw,
                          expected: null,
                      });
            }
            return (
                differs(
                    "rows",
                    "schedule figures",
                    rows.filter((row) => row.sequence > 0).map((row) => observedBig(row.minor)),
                    expected.cuotas
                ) ??
                differs(
                    "rows",
                    "schedule figures",
                    rows.map((row) => row.sequence),
                    expected.upfront > 0n
                        ? Array.from({ length: history.count + 1 }, (_, index) => index)
                        : Array.from({ length: history.count }, (_, index) => index + 1),
                    "rows are not numbered 0 for the upfront (when it is at least one minor unit) then 1..count"
                ) ??
                differs(
                    "rows",
                    "schedule figures",
                    rows.filter((row) => row.sequence === 0).map((row) => observedBig(row.minor)),
                    expected.upfront > 0n ? [expected.upfront] : [],
                    "the upfront row is missing, extra or the wrong amount"
                ) ??
                pass
            );
        },
        driver: observeSchedule,
        histories: {
            arbitrary: histories,
            constructed: [
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            amountMinor: 4000,
                            count: 3,
                            interval: { every: 14, kind: "days" },
                            mode: "total",
                        }),
                    enters: ["total", "no-upfront"],
                    name: "40.00 in three",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({ amountMinor: 2000, count: 3, mode: "each", upfrontMinor: 6000 }),
                    enters: ["each", "upfront"],
                    name: "each 20.00 with 60.00 upfront",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            amountMinor: 1000,
                            count: 3,
                            currency: "JPY",
                            mode: "total",
                            upfrontMinor: 333,
                        }),
                    enters: ["total", "upfront"],
                    name: "yen total with upfront",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            amountMinor: 3,
                            count: 3,
                            interval: { every: 14, kind: "days" },
                            mode: "total",
                        }),
                    enters: ["no-upfront", "total"],
                    name: "three cents in three",
                },
                {
                    build: (): ScheduleHistory =>
                        scheduleHistory({
                            amountMinor: 1,
                            count: 3,
                            interval: { every: 14, kind: "days" },
                            mode: "each",
                        }),
                    enters: ["each", "no-upfront"],
                    name: "one cent each",
                },
            ],
            fixedSeeds: [1],
            runs: 150,
            states: ["each", "no-upfront", "total", "upfront"],
        },
        id: "installments.figures",
        law: {
            authority:
                'installments.ts:18-27 `Upfront excluded`, `0 is the upfront, 1..N the installments`; installments.ts:117-131 each amount and total split; installments.test.ts "puts a Cashea order\'s upfront on the purchase day" and "splits a total in whole cents"',
            limits: "Whole-minor-unit amounts and upfronts. A total below one minor unit per cuota is refused (the positivity law owns that case), and so is an each amount below one minor unit.",
            statement:
                "For every count, currency, upfront and either an each amount or a total, the cuotas are numbered 1..count, an each amount repeats unchanged, a total splits with the remainder last, and sequence 0 is the upfront exactly when it is at least one minor unit.",
        },
        model: (history): FiguresExpected => {
            const cuotas =
                history.mode === "each"
                    ? Array.from({ length: history.count }, () => BigInt(history.amountMinor))
                    : splitModel({ count: history.count, currency: history.currency, minor: history.amountMinor });
            return { cuotas, upfront: BigInt(history.upfrontMinor) };
        },
        owns: ["src/installments.ts#generateSchedule"],
        reached: (history) => [history.mode, history.upfrontMinor > 0 ? "upfront" : "no-upfront"],
    });
});

interface PositiveHistory {
    amountFraction: number;
    amountMinor: number;
    count: number;
    currency: Currency;
    mode: Mode;
}

describe("generateSchedule amounts", () => {
    oracleProperty<PositiveHistory, null>({
        check: (_plan, observations) => {
            const threw = observations.find(({ checkpoint }) => checkpoint === "threw")?.value;
            const rows = observations.find(({ checkpoint }) => checkpoint === "rows")?.value as RowView[] | undefined;
            const empty = (rows ?? []).filter((row) => row.sequence > 0 && row.minor < 1);
            return threw !== null || empty.length === 0
                ? pass
                : violation(
                      "rows",
                      "a schedule was returned with a cuota worth less than one minor unit",
                      "a cuota is positive",
                      {
                          actual: empty.map((row) => row.minor),
                          expected: [],
                      }
                  );
        },
        driver: (plan, observe) =>
            observeSchedule(
                scheduleHistory({
                    amountFraction: plan.amountFraction,
                    amountMinor: plan.amountMinor,
                    count: plan.count,
                    currency: plan.currency,
                    mode: plan.mode,
                }),
                observe
            ),
        histories: {
            arbitrary: fc.record({
                amountFraction: fc.integer({ max: 9, min: 0 }),
                amountMinor: fc.integer({ max: 60, min: 0 }),
                count: fc.integer({ max: 12, min: 1 }),
                currency: fc.constantFrom(...CURRENCIES),
                mode: fc.constantFrom<Mode>("each", "total"),
            }),
            constructed: [
                {
                    build: (): PositiveHistory => ({
                        amountFraction: 1,
                        amountMinor: 0,
                        count: 3,
                        currency: "USD",
                        mode: "total",
                    }),
                    enters: ["below-a-minor-unit"],
                    name: "a tenth of a cent in three",
                },
                {
                    build: (): PositiveHistory => ({
                        amountFraction: 4,
                        amountMinor: 0,
                        count: 3,
                        currency: "USD",
                        mode: "each",
                    }),
                    enters: ["below-a-minor-unit"],
                    name: "each cuota 0.004",
                },
                {
                    build: (): PositiveHistory => ({
                        amountFraction: 0,
                        amountMinor: 2,
                        count: 3,
                        currency: "USD",
                        mode: "total",
                    }),
                    enters: ["fewer-minor-units-than-cuotas"],
                    name: "two cents in three",
                },
            ],
            fixedSeeds: [1],
            runs: 100,
            states: ["below-a-minor-unit", "fewer-minor-units-than-cuotas"],
        },
        id: "installments.positive-cuotas",
        law: {
            authority:
                'installments.ts:46-48 `throw new Error("Installments must be positive")` when the amount is not above zero; interface `ScheduledInstallment.amount`; Decision by Daniel (GitHub danestves), 2026-12-04: a total smaller than one minor unit per cuota is refused',
            limits: "Amounts are non-zero and below 60 minor units, with a tenth-of-a-minor-unit fraction. The message is a promise about every cuota the schedule returns, not only the input amount.",
            statement:
                "For every positive total or each amount and every count, generateSchedule either throws or returns cuotas that are each at least one minor unit.",
        },
        model: () => null,
        owns: ["src/installments.ts#generateSchedule"],
        reached: (plan) => [
            plan.amountMinor * 10 + plan.amountFraction < 10 ? "below-a-minor-unit" : "fewer-minor-units-than-cuotas",
        ],
        work: { ratio: 1 },
    });
});

interface StandingRow {
    amountMinor: number;
    dueOffset: number;
    feeMinor: number;
}

interface StandingHistory {
    currency: Currency;
    firstSequence: 0 | 1;
    paidPerMille: number;
    rows: StandingRow[];
    todayOffset: number;
}

interface StandingPlan extends StandingHistory {
    paidMinor: number;
}

interface StandingView {
    covered: number;
    overdue: boolean;
    owed: number;
    remaining: number;
    sequence: number;
    status: string;
}

interface StandingTotals {
    finished: boolean;
    installmentsPaid: number;
    installmentsTotal: number;
    nextSequence: number | null;
    overpaid: number;
    paid: number;
    remaining: number;
    scheduled: number;
}

interface StandingExpected {
    rows: StandingView[];
    totals: StandingTotals;
}

const standingBase = FIRST_DAY;

function standingModel(plan: StandingPlan): StandingExpected {
    const rows = plan.rows
        .map((row, index) => ({
            due: standingBase + row.dueOffset,
            owed: row.amountMinor + row.feeMinor,
            sequence: index + plan.firstSequence,
        }))
        .toSorted((a, b) => a.due - b.due || a.sequence - b.sequence);
    const today = standingBase + plan.todayOffset;
    let left = plan.paidMinor;
    const views = rows.map((row): StandingView => {
        const covered = Math.min(left, row.owed);
        left -= covered;
        const remaining = row.owed - covered;
        return {
            covered,
            overdue: remaining > 0 && row.due < today,
            owed: row.owed,
            remaining,
            sequence: row.sequence,
            status: statusOf(covered, remaining),
        };
    });
    const scheduled = views.reduce((sum, row) => sum + row.owed, 0);
    const cuotas = views.filter((row) => row.sequence > 0);
    return {
        rows: views,
        totals: {
            finished: views.every((row) => row.status === "paid"),
            installmentsPaid: cuotas.filter((row) => row.status === "paid").length,
            installmentsTotal: cuotas.length,
            nextSequence: views.find((row) => row.status !== "paid")?.sequence ?? null,
            overpaid: Math.max(plan.paidMinor - scheduled, 0),
            paid: plan.paidMinor,
            remaining: Math.max(scheduled - plan.paidMinor, 0),
            scheduled,
        },
    };
}

function standingResolve(history: StandingHistory): StandingPlan {
    const scheduled = history.rows.reduce((sum, row) => sum + row.amountMinor + row.feeMinor, 0);
    return { ...history, paidMinor: Math.floor((scheduled * history.paidPerMille) / 1000) };
}

const standingHistories = fc.record({
    currency: fc.constantFrom(...CURRENCIES),
    firstSequence: fc.constantFrom<0 | 1>(0, 1),
    paidPerMille: fc.integer({ max: 1300, min: 0 }),
    rows: fc.array(
        fc.record({
            amountMinor: fc.integer({ max: 100_000, min: 0 }),
            dueOffset: fc.integer({ max: 30, min: 0 }),
            feeMinor: fc.oneof(fc.constant(0), fc.integer({ max: 2000, min: 1 })),
        }),
        { maxLength: 8, minLength: 1 }
    ),
    todayOffset: fc.integer({ max: 36, min: 0 }),
});

function standingDriver(plan: StandingPlan, observe: (checkpoint: string, value: unknown) => void): void {
    try {
        observeStanding(plan, observe);
    } catch (error) {
        observe("threw", error instanceof Error ? error.message : "non-error");
    }
}

function observeStanding(plan: StandingPlan, observe: (checkpoint: string, value: unknown) => void): void {
    const { currency } = plan;
    const rows = plan.rows.map((row, index) => ({
        amount: row.amountMinor / scaleOf(currency),
        dueDate: localDate(standingBase + row.dueOffset, 0, 0),
        fee: row.feeMinor / scaleOf(currency),
        sequence: index + plan.firstSequence,
    }));
    const standing = planStanding(
        rows,
        plan.paidMinor / scaleOf(currency),
        localDate(standingBase + plan.todayOffset, 17),
        currency
    );
    observe(
        "rows",
        standing.rows.map((row): StandingView => ({
            covered: toMinor(row.covered, currency),
            overdue: row.overdue,
            owed: toMinor(row.owed, currency),
            remaining: toMinor(row.remaining, currency),
            sequence: row.row.sequence,
            status: row.status,
        }))
    );
    observe("totals", {
        finished: standing.finished,
        installmentsPaid: standing.installmentsPaid,
        installmentsTotal: standing.installmentsTotal,
        nextSequence: standing.next?.row.sequence ?? null,
        overpaid: toMinor(standing.overpaid, currency),
        paid: toMinor(standing.paid, currency),
        remaining: toMinor(standing.remaining, currency),
        scheduled: toMinor(standing.scheduled, currency),
    } satisfies StandingTotals);
}

describe("planStanding", () => {
    oracleProperty<StandingHistory, StandingExpected, StandingPlan>({
        calibrations: [
            {
                corrupt: (trace) =>
                    trace.map((observation) =>
                        observation.checkpoint === "rows"
                            ? {
                                  ...observation,
                                  value: (observation.value as StandingView[]).map((row, index) =>
                                      index === 0 ? { ...row, overdue: !row.overdue } : row
                                  ),
                              }
                            : observation
                    ),
                history: { constructed: "partial payment, one row overdue" },
                law: "standing allocates oldest first",
                name: "overdue flag flipped",
            },
        ],
        check: (_plan, observations, expected) => {
            const rows = observations.find(({ checkpoint }) => checkpoint === "rows")?.value;
            const totals = observations.find(({ checkpoint }) => checkpoint === "totals")?.value;
            return (
                differs("rows", "standing allocates oldest first", rows, expected.rows, "per-row standing differs") ??
                differs("totals", "standing allocates oldest first", totals, expected.totals, "plan totals differ") ??
                pass
            );
        },
        driver: standingDriver,
        histories: {
            arbitrary: standingHistories,
            constructed: [
                {
                    build: (): StandingHistory => ({
                        currency: "USD",
                        firstSequence: 0,
                        paidPerMille: 500,
                        rows: [
                            { amountMinor: 6000, dueOffset: 2, feeMinor: 0 },
                            { amountMinor: 1333, dueOffset: 4, feeMinor: 0 },
                            { amountMinor: 1333, dueOffset: 6, feeMinor: 0 },
                            { amountMinor: 1334, dueOffset: 8, feeMinor: 0 },
                        ],
                        todayOffset: 5,
                    }),
                    enters: ["partial", "overdue"],
                    name: "partial payment, one row overdue",
                },
                {
                    build: (): StandingHistory => ({
                        currency: "USD",
                        firstSequence: 1,
                        paidPerMille: 1100,
                        rows: [
                            { amountMinor: 3380, dueOffset: 9, feeMinor: 0 },
                            { amountMinor: 3380, dueOffset: 3, feeMinor: 400 },
                        ],
                        todayOffset: 20,
                    }),
                    enters: ["overpaid", "fee", "moved-row"],
                    name: "overpaid with a fee on a moved row",
                },
                {
                    build: (): StandingHistory => ({
                        currency: "JPY",
                        firstSequence: 1,
                        paidPerMille: 0,
                        rows: [
                            { amountMinor: 0, dueOffset: 3, feeMinor: 0 },
                            { amountMinor: 500, dueOffset: 3, feeMinor: 0 },
                        ],
                        todayOffset: 3,
                    }),
                    enters: ["zero-row", "due-today"],
                    name: "a zero row and a row due today",
                },
            ],
            fixedSeeds: [1],
            runs: 200,
            states: ["due-today", "fee", "moved-row", "overdue", "overpaid", "partial", "zero-row"],
        },
        id: "installments.standing",
        law: {
            authority:
                'installments.ts:174 `Nothing is marked paid per row: the plan\'s total paid is allocated oldest first`; installments.test.ts "allocates a partial payment oldest first and flags what is overdue", "counts an early payment against the oldest row", "orders rows by due date before sequence once a row has been moved", "finishes on the cent the schedule totals, and reports an overpayment", and the late-fee tests',
            limits: "Paid is never negative, rows are due at local midnight, and amounts and fees are whole minor units. A negative paid amount and a sub-minor paid amount are not laws here.",
            statement:
                "For every plan and non-negative paid amount, rows are taken in due-date then sequence order, each covers the least of what is left and what it owes (amount plus fee), a row is overdue when something remains and its due day is before today, and the plan's scheduled, remaining, overpaid, paid-count and next row follow from those allocations.",
        },
        model: standingModel,
        owns: ["src/installments.ts#planStanding"],
        reached: (plan) => [
            ...(plan.rows.some((row) => row.feeMinor > 0) ? ["fee"] : []),
            ...(plan.rows.some((row) => row.amountMinor === 0) ? ["zero-row"] : []),
            ...(plan.rows.some((row) => row.dueOffset === plan.todayOffset) ? ["due-today"] : []),
            ...(plan.paidPerMille > 1000 ? ["overpaid"] : []),
            ...(plan.paidPerMille > 0 && plan.paidPerMille < 1000 ? ["partial"] : []),
            ...(plan.rows.some((row) => row.dueOffset < plan.todayOffset) ? ["overdue"] : []),
            ...(plan.rows.some((row, index) => index > 0 && row.dueOffset < (plan.rows[index - 1]?.dueOffset ?? 0))
                ? ["moved-row"]
                : []),
        ],
        resolve: standingResolve,
    });
});

type Fault = "amount" | "count" | "every" | "none" | "upfront";
type Kind = "days" | "months" | "semimonthly";

interface ValidationHistory {
    fault: Fault;
    kind: Kind;
    variant: number;
}

const BAD_COUNTS = [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, -0];
const BAD_EVERY = [0, -3, 2.5, Number.NaN, Number.POSITIVE_INFINITY, -0];
const BAD_MONTH_DAYS = [0, 32, -1, 1.5, Number.NaN, 100];
const BAD_AMOUNTS = [0, -5, -0, Number.NaN, -0.01, Number.NEGATIVE_INFINITY];
const BAD_UPFRONTS = [-0.01, -100, Number.NEGATIVE_INFINITY, -1e-9, -5, -1];

const FAULT_MESSAGES = {
    amount: "Installments must be positive",
    count: "An order needs at least one installment",
    upfront: "The upfront payment cannot be negative",
} as const;

function validationModel({ fault, kind }: ValidationHistory): string | null {
    if (fault === "none") {
        return null;
    }
    if (fault === "every") {
        return kind === "semimonthly"
            ? "A semimonthly day is 1 to 31 or the last day"
            : "An interval is a whole number of at least one";
    }
    return FAULT_MESSAGES[fault];
}

function validationTemplate({ fault, kind, variant }: ValidationHistory): ScheduleTemplate {
    const bad = (values: readonly number[]): number => values[variant % values.length] ?? 0;
    const interval: InstallmentInterval =
        kind === "semimonthly"
            ? { days: [fault === "every" ? bad(BAD_MONTH_DAYS) : 15, "last"], kind }
            : { every: fault === "every" ? bad(BAD_EVERY) : 2, kind };
    return {
        amount:
            variant % 2 === 0
                ? { each: fault === "amount" ? bad(BAD_AMOUNTS) : 20 }
                : { total: fault === "amount" ? bad(BAD_AMOUNTS) : 20 },
        count: fault === "count" ? bad(BAD_COUNTS) : 3,
        currency: "USD",
        interval,
        purchaseDay: new Date(2026, 9, 18),
        upfront: fault === "upfront" ? bad(BAD_UPFRONTS) : 5,
    };
}

describe("generateSchedule validation", () => {
    oracleProperty<ValidationHistory, string | null>({
        check: (_plan, observations, expected) =>
            differs(
                "threw",
                "an invalid template is refused with its stated message",
                observations.find(({ checkpoint }) => checkpoint === "threw")?.value,
                expected
            ) ?? pass,
        driver: (plan, observe) => {
            try {
                generateSchedule(validationTemplate(plan));
                observe("threw", null);
            } catch (error) {
                observe("threw", error instanceof Error ? error.message : "non-error");
            }
        },
        histories: {
            arbitrary: fc.record({
                fault: fc.constantFrom<Fault>("amount", "count", "every", "none", "upfront"),
                kind: fc.constantFrom<Kind>("days", "months", "semimonthly"),
                variant: fc.integer({ max: 5, min: 0 }),
            }),
            constructed: [
                {
                    build: (): ValidationHistory => ({ fault: "amount", kind: "days", variant: 0 }),
                    enters: ["amount"],
                    name: "an each amount of zero",
                },
                {
                    build: (): ValidationHistory => ({ fault: "count", kind: "days", variant: 0 }),
                    enters: ["count"],
                    name: "no installments",
                },
                {
                    build: (): ValidationHistory => ({ fault: "every", kind: "semimonthly", variant: 1 }),
                    enters: ["every"],
                    name: "a half-month day of 32",
                },
                {
                    build: (): ValidationHistory => ({ fault: "upfront", kind: "months", variant: 0 }),
                    enters: ["upfront"],
                    name: "an upfront of minus a cent",
                },
                {
                    build: (): ValidationHistory => ({ fault: "none", kind: "months", variant: 0 }),
                    enters: ["none"],
                    name: "a valid template",
                },
            ],
            fixedSeeds: [1],
            runs: 100,
            states: ["amount", "count", "every", "none", "upfront"],
        },
        id: "installments.validation",
        law: {
            authority:
                'installments.ts:30-50 assertTemplate throws "An order needs at least one installment", "A semimonthly day is 1 to 31 or the last day", "An interval is a whole number of at least one", "Installments must be positive" and "The upfront payment cannot be negative"',
            limits: "One field is wrong at a time, so which message wins when several are is not a law. Infinity as an amount, a NaN upfront and an Invalid Date are accepted today and are a design question, not modeled.",
            statement:
                "For every template with exactly one invalid field (a count that is not a whole number of at least one, an interval step or half-month day outside its range, an amount that is not above zero, or a negative upfront) generateSchedule throws that field's stated message, and a template with none returns.",
        },
        model: validationModel,
        owns: ["src/installments.ts#generateSchedule"],
        reached: (plan) => [plan.fault],
    });
});
