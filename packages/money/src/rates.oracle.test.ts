// Oracle: an entry converts to USD at its own UTC day's rate, as one exact quotient rounded half-even at a
// micro-dollar. The model divides bigints from decimal strings and imports nothing from production; each law's
// statement, authority and limits live in its `law` option.
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import * as Effect from "effect/Effect";
import * as fc from "fast-check";

import { canonicalUsd, frozenUsd } from "./canonical-usd";
import type { RateLookup } from "./rates";
import { computeAmountUSD, resolveEntryRate } from "./rates";
import {
    isHalfway,
    isPositiveFinite,
    microQuotient,
    numberOf,
    productTo,
    quotientFraction,
    roundTo,
    decimalOf,
    utcDay,
} from "./rates-oracle-model";
import { convertFromUsd, roundMoney } from "./round";

const MICRO = 6;
const DAY_MS = 86_400_000;
const BASE_DAY_MS = Date.UTC(2026, 5, 1);
const DAYS = ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-04", "2026-06-05"] as const;
const VALIDATION_ERROR = "MoneyValidationError";

type Outcome = { kind: "error"; name: string } | { kind: "value"; value: number };
type Observe = (checkpoint: string, value: unknown) => void;

function errorName(error: unknown): string {
    if (typeof error === "object" && error !== null && "_tag" in error) {
        return String(error._tag);
    }
    return error instanceof Error ? error.name : "unknown";
}

function attempt(run: () => number): Outcome {
    try {
        return { kind: "value", value: run() };
    } catch (error) {
        return { kind: "error", name: errorName(error) };
    }
}

const resultOf = (trace: readonly { checkpoint: string; value: unknown }[]) =>
    trace.find((one) => one.checkpoint === "result")?.value;

// A pool of short decimals, so ties and exact quotients are common: random doubles almost never are.
const gridOf = (perUnit: number, limit: number): fc.Arbitrary<number> => {
    const places = Math.round(Math.log10(perUnit));
    const pool = Array.from({ length: 500 }, (_, index) =>
        Number(`${((index * 2_654_435_761) % (2 * limit + 1)) - limit}e${-(index % 3 === 0 ? places + 1 : places)}`)
    );
    return fc.constantFrom(...pool);
};

const TIE_VALUES = [
    5e-7, 1.5e-6, 2.5e-6, -2.5e-6, -1.5e-6, 1e-6, 3e-6, 1e-7, 0.125, 2.675, 1.005, 0.5, 2.5, -0.5, 123.4567895, 1e21,
    5e-324, 1.7976931348623157e308, -0,
] as const;
const RATE_VALUES = [1, 2, 3, 8, 0.125, 0.5, 1e-7, 1e21, 0.3, 747.33, 5e-324, 1.7976931348623157e308] as const;

const anyFinite = fc.double({ noDefaultInfinity: true, noNaN: true });
const amountArb = fc.oneof(
    { arbitrary: anyFinite, weight: 2 },
    { arbitrary: fc.double({ max: 1e9, min: -1e9, noNaN: true }), weight: 2 },
    { arbitrary: gridOf(1e6, 2_000_000_000), weight: 3 },
    { arbitrary: fc.constantFrom(...TIE_VALUES), weight: 3 },
    { arbitrary: fc.integer(), weight: 1 }
);
const positiveRateArb = fc.oneof(
    {
        arbitrary: fc.double({ max: Number.MAX_VALUE, min: Number.MIN_VALUE, noDefaultInfinity: true, noNaN: true }),
        weight: 2,
    },
    { arbitrary: fc.double({ max: 1e4, min: 1e-4, noNaN: true }), weight: 2 },
    { arbitrary: gridOf(1e4, 3_000_000).filter((rate) => rate > 0), weight: 3 },
    { arbitrary: fc.constantFrom(...RATE_VALUES), weight: 3 }
);
const BAD_RATES = [
    0,
    -0,
    -1,
    -1e-300,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    -Number.MAX_VALUE,
];
const badRateArb = fc.oneof(
    fc.constantFrom(...BAD_RATES),
    fc.double({ max: -Number.MIN_VALUE, noDefaultInfinity: true, noNaN: true })
);
const NON_FINITE = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY] as const;

const dayInput = (day: string) => ({ date: day, exchangeRateType: "official" as const });

interface Quotient {
    amount: number;
    rate: number;
}

const quotientOutcome = ({ amount, rate }: Quotient): Outcome => {
    const value = numberOf(microQuotient(amount, rate), MICRO);
    return Number.isFinite(value) ? { kind: "value", value } : { kind: "error", name: VALIDATION_ERROR };
};

const quotientReached = (plan: Quotient, _trace: unknown, expected: Outcome): string[] => {
    const states: string[] = [];
    if (isHalfway(quotientFraction(plan.amount, plan.rate, MICRO))) {
        states.push("tie");
    }
    if (String(plan.amount).includes("e") || String(plan.rate).includes("e")) {
        states.push("exponent");
    }
    if (expected.kind === "error") {
        states.push("overflow");
    }
    if (plan.amount < 0) {
        states.push("negative");
    }
    if (expected.kind === "value" && expected.value === 0 && plan.amount !== 0) {
        states.push("rounds-to-zero");
    }
    return states;
};

oracleProperty<Quotient, Outcome>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) =>
                    one.checkpoint === "result" && (one.value as Outcome).kind === "value"
                        ? { ...one, value: { kind: "value", value: (one.value as { value: number }).value + 1e-6 } }
                        : one
                ),
            history: { constructed: "a tie at the even neighbour" },
            law: "the quotient is exact and half to even",
            name: "a tie rounded the wrong way",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "result",
            "the quotient is exact and half to even",
            resultOf(observations),
            expected,
            "computeAmountUSD returned something other than the exact micro-dollar quotient"
        ) ?? pass,
    driver: (plan, observe) => {
        observe(
            "result",
            attempt(() =>
                computeAmountUSD({
                    ...dayInput("2026-06-01"),
                    baseAmount: plan.amount,
                    exchangeRate: plan.rate,
                })
            )
        );
    },
    histories: {
        arbitrary: fc.record({ amount: amountArb, rate: positiveRateArb }),
        constructed: [
            {
                build: (): Quotient => ({ amount: 2.5e-6, rate: 1 }),
                enters: ["tie"],
                name: "a tie at the even neighbour",
            },
            {
                build: (): Quotient => ({ amount: -1.5e-6, rate: 1 }),
                enters: ["tie", "negative"],
                name: "a negative tie rounds up to even",
            },
            {
                build: (): Quotient => ({ amount: 1e21, rate: 5e-324 }),
                enters: ["overflow", "exponent"],
                name: "a quotient past the finite range",
            },
            {
                build: (): Quotient => ({ amount: 1e-7, rate: 1 }),
                enters: ["rounds-to-zero", "exponent"],
                name: "a sub micro-dollar amount",
            },
        ],
        fixedSeeds: [1],
        runs: 150,
        states: ["tie", "exponent", "overflow", "negative", "rounds-to-zero"],
    },
    id: "computeAmountUSD exact quotient",
    law: {
        authority:
            "rates.ts:90 'Unrounded, at micro-dollar precision. A finite pair can still overflow the division, which is rejected, not stored.'; fixtures.ts:63 'repeating quotient rounds half-even at scale 6'; scaled-int.ts:36 'one exact rational rounded once'",
        limits: "Positive finite rates and finite amounts only; bad rates and amounts are the refusal law's. Magnitudes past 2^53 micro-dollars are not micro-exact.",
        statement:
            "For every finite amount and positive finite rate, computeAmountUSD returns the nearest double to the exact quotient of their shortest decimals rounded half to even at six places, or throws MoneyValidationError when that double is not finite.",
    },
    model: (plan) => quotientOutcome(plan),
    owns: ["src/rates.ts#computeAmountUSD", "src/scaled-int.ts"],
    reached: quotientReached,
});

const refusalArb: fc.Arbitrary<Quotient> = fc.oneof(
    fc.record({ amount: amountArb, rate: badRateArb }),
    fc.record({ amount: fc.constantFrom(...NON_FINITE), rate: fc.oneof(positiveRateArb, badRateArb) })
);

oracleProperty<Quotient, Outcome>({
    calibrations: [
        {
            corrupt: () => [{ checkpoint: "result", value: { kind: "value", value: -2.5 } }],
            history: { constructed: "a negative rate" },
            law: "a rate that cannot divide is refused",
            name: "a negative rate priced anyway",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "result",
            "a rate that cannot divide is refused",
            resultOf(observations),
            expected,
            "computeAmountUSD did not refuse with MoneyValidationError"
        ) ?? pass,
    driver: (plan, observe) => {
        observe(
            "result",
            attempt(() =>
                computeAmountUSD({ ...dayInput("2026-06-01"), baseAmount: plan.amount, exchangeRate: plan.rate })
            )
        );
    },
    histories: {
        arbitrary: refusalArb,
        constructed: [
            { build: (): Quotient => ({ amount: 100, rate: -40 }), enters: ["negative-rate"], name: "a negative rate" },
            { build: (): Quotient => ({ amount: 100, rate: -0 }), enters: ["zero-rate"], name: "a negative zero rate" },
            { build: (): Quotient => ({ amount: Number.NaN, rate: 3 }), enters: ["bad-amount"], name: "a NaN amount" },
            {
                build: (): Quotient => ({ amount: 1, rate: Number.NaN }),
                enters: ["non-finite-rate"],
                name: "a NaN rate",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
        states: ["negative-rate", "zero-rate", "bad-amount", "non-finite-rate"],
    },
    id: "computeAmountUSD refusals",
    law: {
        authority:
            "Decision in commit 0fe7dd8a4 (#631): 'A rate divides, so a negative one flips the sign rather than mispricing'; commit 873bd7337 (#602): 'A zero or negative one ... sends the amount to infinity or flips its sign'; money.test.ts 'rejects a negative entry rate rather than flipping the amount's sign'",
        limits: "Judges the error's tag and that no number comes back, not its message.",
        statement:
            "For every amount that is not finite, or rate that is not a positive finite number (zero, negative zero, negative, NaN, infinite), computeAmountUSD throws MoneyValidationError and returns no number.",
    },
    model: (): Outcome => ({ kind: "error", name: VALIDATION_ERROR }),
    owns: ["src/rates.ts#requirePositiveRate", "src/rates.ts#isPositiveRate", "src/rates.ts#positiveRateMessage"],
    reached: (plan) => [
        ...(plan.rate < 0 && Number.isFinite(plan.rate) ? ["negative-rate"] : []),
        ...(plan.rate === 0 ? ["zero-rate"] : []),
        ...(Number.isFinite(plan.amount) ? [] : ["bad-amount"]),
        ...(Number.isNaN(plan.rate) || Math.abs(plan.rate) === Number.POSITIVE_INFINITY ? ["non-finite-rate"] : []),
    ],
});

type Quote = "VES" | "EUR" | "COP";
type MarketType = "official" | "eur_reference" | "binance";

interface TableRow {
    day: number;
    quote: Quote;
    rate: number;
    type: MarketType;
}

const QUOTES = ["VES", "EUR", "COP"] as const;
const MARKET_TYPES = ["official", "eur_reference", "binance"] as const;
const usableRateArb = fc.oneof(
    { arbitrary: gridOf(1e4, 3_000_000).filter((rate) => rate > 0), weight: 4 },
    { arbitrary: fc.integer({ max: 1000, min: 1 }), weight: 2 },
    { arbitrary: fc.constantFrom(12.5, 0.8, 55.5), weight: 1 }
);
const tableRateArb = fc.oneof(
    { arbitrary: usableRateArb, weight: 6 },
    { arbitrary: fc.constantFrom(0, -3, Number.NaN, Number.POSITIVE_INFINITY), weight: 1 }
);
const tableArb = fc.uniqueArray(
    fc.record({
        day: fc.integer({ max: 4, min: 0 }),
        quote: fc.constantFrom(...QUOTES),
        rate: tableRateArb,
        type: fc.constantFrom(...MARKET_TYPES),
    }),
    { maxLength: 8, selector: (row) => `${row.quote}|${row.type}|${row.day}` }
);

interface Call {
    date: string;
    quote: string;
    type: string;
}

// The RateLookup contract: the newest row on or before the date, else null.
function lookupOf(table: readonly TableRow[], calls: Call[]): RateLookup {
    return (quote, type, date) => {
        calls.push({ date, quote, type });
        let best: TableRow | null = null;
        for (const row of table) {
            const usable = row.quote === quote && row.type === type && (DAYS[row.day] as string) <= date;
            if (usable && (best === null || row.day > best.day)) {
                best = row;
            }
        }
        return Effect.succeed(best === null ? null : { date: DAYS[best.day] as string, rate: best.rate });
    };
}

// The model's own read of the table: the row on the latest day not after `day`.
function newestRow(table: readonly TableRow[], quote: string, type: string, day: string): TableRow | null {
    const candidates = table
        .filter((row) => row.quote === quote && row.type === type && (DAYS[row.day] as string) <= day)
        .toSorted((a, b) => b.day - a.day);
    return candidates[0] ?? null;
}

type EntryType = "official" | "eur_reference" | "custom";
type ErrorKind = "customRequired" | "customPositive" | "customOnly" | "eurVesOnly" | "noRate" | "badRate";

interface Resolve {
    currency: Quote;
    customRate: number | undefined;
    day: number;
    rateType: EntryType;
    table: TableRow[];
}

type Resolution = { kind: "error"; allowed: ErrorKind[] } | { kind: "value"; value: number };

const KIND_PATTERNS: readonly (readonly [ErrorKind, RegExp])[] = [
    ["customRequired", /customRate is required/],
    ["customPositive", /customRate must be a positive number/],
    ["customOnly", /customRate is only allowed/],
    ["eurVesOnly", /eur_reference rates are only available for VES/],
    ["noRate", /No \w+ rate available for/],
    ["badRate", /Resolved \w+ rate for .* must be a positive number/],
];

const customRateArb = fc.oneof(
    { arbitrary: fc.constant(undefined), weight: 3 },
    { arbitrary: usableRateArb, weight: 3 },
    { arbitrary: fc.constantFrom(0, -1, Number.NaN, Number.POSITIVE_INFINITY, 55.5), weight: 2 }
);

function resolutionOf(plan: Resolve): Resolution {
    const day = DAYS[plan.day] as string;
    if (plan.rateType === "custom") {
        if (plan.customRate === undefined) {
            return { allowed: ["customRequired"], kind: "error" };
        }
        return isPositiveFinite(plan.customRate)
            ? { kind: "value", value: plan.customRate }
            : { allowed: ["customPositive"], kind: "error" };
    }
    const refused: ErrorKind[] = [];
    if (plan.customRate !== undefined) {
        refused.push("customOnly");
    }
    if (plan.rateType === "eur_reference" && plan.currency !== "VES") {
        refused.push("eurVesOnly");
    }
    if (refused.length > 0) {
        return { allowed: refused, kind: "error" };
    }
    const row = newestRow(plan.table, plan.currency, plan.rateType, day);
    if (row === null) {
        return { allowed: ["noRate"], kind: "error" };
    }
    return isPositiveFinite(row.rate) ? { kind: "value", value: row.rate } : { allowed: ["badRate"], kind: "error" };
}

type ResolveSeen = { kind: "error"; message: string } | { kind: "value"; value: number };

oracleProperty<Resolve, Resolution>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) =>
                    one.checkpoint === "result" ? { ...one, value: { kind: "value", value: 123_456 } } : one
                ),
            history: { constructed: "the newest earlier row wins" },
            law: "a market rate is the newest usable row on or before the day",
            name: "a rate nobody stored",
        },
    ],
    check: (_plan, observations, expected) => {
        const seen = resultOf(observations) as ResolveSeen;
        if (expected.kind === "value") {
            return (
                differs(
                    "result",
                    "a market rate is the newest usable row on or before the day",
                    seen,
                    expected,
                    "resolveEntryRate did not return the rate the lookup holds for that day"
                ) ?? pass
            );
        }
        const kind =
            seen.kind === "error" ? KIND_PATTERNS.find(([, pattern]) => pattern.test(seen.message))?.[0] : undefined;
        return (
            differs(
                "result",
                "a market rate is the newest usable row on or before the day",
                kind !== undefined && expected.allowed.includes(kind),
                true,
                `resolveEntryRate answered ${JSON.stringify(seen)} where one of ${expected.allowed.join(", ")} is owed`
            ) ?? pass
        );
    },
    driver: async (plan, observe) => {
        const outcome: ResolveSeen = await Effect.runPromise(
            resolveEntryRate(
                lookupOf(plan.table, []),
                plan.currency,
                plan.rateType,
                plan.customRate,
                DAYS[plan.day] as string
            ).pipe(
                Effect.match({
                    onFailure: (error): ResolveSeen => ({ kind: "error", message: error.message }),
                    onSuccess: (value): ResolveSeen => ({ kind: "value", value }),
                })
            )
        ).catch((error: unknown): ResolveSeen => ({ kind: "error", message: `defect: ${errorName(error)}` }));
        observe("result", outcome);
    },
    histories: {
        arbitrary: fc.record({
            currency: fc.constantFrom(...QUOTES),
            customRate: customRateArb,
            day: fc.integer({ max: 4, min: 0 }),
            rateType: fc.constantFrom<EntryType>("official", "eur_reference", "custom"),
            table: tableArb,
        }),
        constructed: [
            {
                build: (): Resolve => ({
                    currency: "VES",
                    customRate: undefined,
                    day: 3,
                    rateType: "official",
                    table: [
                        { day: 0, quote: "VES", rate: 40, type: "official" },
                        { day: 2, quote: "VES", rate: 50, type: "official" },
                        { day: 4, quote: "VES", rate: 60, type: "official" },
                        { day: 2, quote: "VES", rate: 700, type: "eur_reference" },
                    ],
                }),
                enters: ["earlier-row"],
                name: "the newest earlier row wins",
            },
            {
                build: (): Resolve => ({
                    currency: "VES",
                    customRate: undefined,
                    day: 0,
                    rateType: "official",
                    table: [{ day: 1, quote: "VES", rate: 40, type: "official" }],
                }),
                enters: ["only-later-row"],
                name: "a row after the day is not used",
            },
            {
                build: (): Resolve => ({
                    currency: "EUR",
                    customRate: 0.8,
                    day: 0,
                    rateType: "eur_reference",
                    table: [],
                }),
                enters: ["two-refusals"],
                name: "two refusals apply at once",
            },
        ],
        fixedSeeds: [1],
        runs: 150,
        states: ["earlier-row", "only-later-row", "two-refusals"],
    },
    id: "resolveEntryRate",
    law: {
        authority:
            "rates.ts:25 'Must return the newest row on or before `date`, else null'; money.test.ts 'resolves a market rate on the effective date', 'rejects eur_reference for a non-VES currency', 'rejects a customRate supplied with a market type', 'requires a customRate for the custom type', 'rejects a resolved market rate that is zero or negative'",
        limits: "The refusal is judged by kind, from its message; when two refusals apply either is accepted because their order is unstated. A lookup that returns a later row is not generated.",
        statement:
            "For every currency, rate type, custom rate and day, resolveEntryRate returns the custom rate itself when it is positive and finite and the type is custom, otherwise the newest usable row on or before the day for a market type, and a MoneyValidationError of the applicable kind in every other case.",
    },
    model: (plan) => resolutionOf(plan),
    owns: ["src/rates.ts#resolveEntryRate"],
    reached: (plan, _trace, expected) => [
        ...(expected.kind === "value" &&
        plan.rateType !== "custom" &&
        newestRow(plan.table, plan.currency, plan.rateType, DAYS[plan.day] as string) !== null &&
        (DAYS[newestRow(plan.table, plan.currency, plan.rateType, DAYS[plan.day] as string)?.day ?? 0] as string) <
            (DAYS[plan.day] as string)
            ? ["earlier-row"]
            : []),
        ...(expected.kind === "error" &&
        expected.allowed.includes("noRate") &&
        plan.table.some((row) => row.quote === plan.currency && row.type === plan.rateType && row.day > plan.day)
            ? ["only-later-row"]
            : []),
        ...(expected.kind === "error" && expected.allowed.length > 1 ? ["two-refusals"] : []),
    ],
});

type DisplayCurrency = "USD" | "EUR" | "VES";

interface Freeze {
    amountCents: number;
    currency: Quote | "USD" | null;
    day: number;
    display: string;
    offsetMs: number;
    rateType: EntryType | null | undefined;
    supplied: number | null | undefined;
    table: TableRow[];
}

interface Frozen {
    amountUsd: number | null;
    exchangeRate: number | null;
    exchangeRateType: string | null;
}

interface FreezeExpectation {
    calls: Call[];
    result: Frozen;
}

const instantOf = (plan: Pick<Freeze, "day" | "offsetMs">) => BASE_DAY_MS + plan.day * DAY_MS + plan.offsetMs;

function freezeModel(plan: Freeze): FreezeExpectation {
    const amount = plan.amountCents / 100;
    const currency = plan.currency ?? plan.display;
    if (currency === "USD") {
        return { calls: [], result: { amountUsd: amount, exchangeRate: 1, exchangeRateType: null } };
    }
    const type = plan.rateType ?? "official";
    const unresolved: FreezeExpectation = {
        calls: [],
        result: { amountUsd: null, exchangeRate: null, exchangeRateType: type },
    };
    if ((type === "eur_reference" && currency !== "VES") || (type === "custom" && plan.supplied == null)) {
        return unresolved;
    }
    const day = utcDay(instantOf(plan));
    let rate: number;
    let calls: Call[] = [];
    if (plan.supplied == null) {
        calls = [{ date: day, quote: currency, type }];
        const row = newestRow(plan.table, currency, type, day);
        if (row === null || !isPositiveFinite(row.rate)) {
            return { calls, result: unresolved.result };
        }
        ({ rate } = row);
    } else if (isPositiveFinite(plan.supplied)) {
        rate = plan.supplied;
    } else {
        return unresolved;
    }
    const amountUsd = numberOf(microQuotient(amount, rate), MICRO);
    return Number.isFinite(amountUsd)
        ? { calls, result: { amountUsd, exchangeRate: rate, exchangeRateType: type } }
        : { calls, result: unresolved.result };
}

const freezeArb: fc.Arbitrary<Freeze> = fc.record({
    amountCents: fc.oneof(fc.integer({ max: 100_000_000, min: -100_000_000 }), fc.constantFrom(0, 1, -1, 5)),
    currency: fc.constantFrom<Freeze["currency"]>(null, "USD", "EUR", "VES", "COP"),
    day: fc.integer({ max: 4, min: 0 }),
    display: fc.constantFrom<DisplayCurrency>("USD", "EUR", "VES"),
    offsetMs: fc.oneof(fc.constantFrom(0, 1, DAY_MS - 1, DAY_MS / 2), fc.integer({ max: DAY_MS - 1, min: 0 })),
    rateType: fc.constantFrom<Freeze["rateType"]>(undefined, null, "official", "eur_reference", "custom"),
    supplied: fc.oneof(
        { arbitrary: fc.constant(undefined), weight: 3 },
        { arbitrary: fc.constant(null), weight: 3 },
        { arbitrary: usableRateArb, weight: 2 },
        { arbitrary: fc.constantFrom(0, -5, Number.NaN, Number.POSITIVE_INFINITY, 5e-324), weight: 1 }
    ),
    table: tableArb,
});

const freezeBase: Freeze = {
    amountCents: 10_000,
    currency: "VES",
    day: 2,
    display: "VES",
    offsetMs: 0,
    rateType: undefined,
    supplied: undefined,
    table: [
        { day: 0, quote: "VES", rate: 40, type: "official" },
        { day: 2, quote: "VES", rate: 50, type: "official" },
        { day: 3, quote: "VES", rate: 60, type: "official" },
        { day: 1, quote: "VES", rate: 700, type: "eur_reference" },
    ],
};

const freezeReached = (plan: Freeze, _trace: unknown, expected: FreezeExpectation): string[] => {
    const states: string[] = [];
    const currency = plan.currency ?? plan.display;
    if (currency === "USD") {
        states.push("usd");
    }
    if (expected.result.amountUsd === null) {
        states.push("unresolved");
    } else if (currency !== "USD") {
        states.push("converted");
    }
    if (plan.offsetMs === DAY_MS - 1 && expected.calls.length > 0) {
        states.push("last-ms");
    }
    if (plan.supplied != null && expected.result.exchangeRate === plan.supplied) {
        states.push("supplied");
    }
    return states;
};

const FREEZE_STATES = ["usd", "unresolved", "converted", "last-ms", "supplied"];

function runFreeze(plan: Freeze, observe: Observe, calls: Call[]) {
    const input = {
        amount: plan.amountCents / 100,
        currency: plan.currency,
        date: new Date(instantOf(plan)),
        displayCurrency: plan.display,
        exchangeRate: plan.supplied,
        exchangeRateType: plan.rateType,
    };
    return Effect.runPromise(canonicalUsd(lookupOf(plan.table, calls), input))
        .then((result) => {
            observe("result", {
                amountUsd: result.amountUsd,
                exchangeRate: result.exchangeRate,
                exchangeRateType: result.exchangeRateType,
            });
        })
        .catch((error: unknown) => {
            observe("result", { error: errorName(error) });
        });
}

const freezeConstructed = [
    {
        build: (): Freeze => ({ ...freezeBase, offsetMs: DAY_MS - 1 }),
        enters: ["converted", "last-ms"],
        name: "the last millisecond of a day",
    },
    { build: (): Freeze => ({ ...freezeBase, currency: "USD" }), enters: ["usd"], name: "USD is already canonical" },
    {
        build: (): Freeze => ({ ...freezeBase, day: 4, rateType: "eur_reference", table: [] }),
        enters: ["unresolved"],
        name: "no rate leaves the entry unvalued",
    },
    {
        build: (): Freeze => ({ ...freezeBase, rateType: "custom", supplied: 12.5 }),
        enters: ["supplied", "converted"],
        name: "a supplied rate is used as given",
    },
] as const;

oracleProperty<Freeze, FreezeExpectation>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) =>
                    one.checkpoint === "result" ? { ...one, value: { ...(one.value as Frozen), exchangeRate: 1 } } : one
                ),
            history: { constructed: "the last millisecond of a day" },
            law: "an entry freezes at the rate of its UTC day",
            name: "the wrong day's rate",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "result",
            "an entry freezes at the rate of its UTC day",
            resultOf(observations),
            expected.result,
            "canonicalUsd froze the entry differently"
        ) ??
        differs(
            "calls",
            "an entry freezes at the rate of its UTC day",
            observations.find((one) => one.checkpoint === "calls")?.value,
            expected.calls,
            "canonicalUsd asked the lookup for something else"
        ) ??
        pass,
    driver: async (plan, observe) => {
        const calls: Call[] = [];
        await runFreeze(plan, observe, calls);
        observe("calls", calls);
    },
    histories: {
        arbitrary: freezeArb,
        constructed: freezeConstructed.map((one) => ({ ...one, enters: [...one.enters] })),
        fixedSeeds: [1],
        runs: 150,
        states: FREEZE_STATES,
    },
    id: "canonicalUsd freezes at the day's rate",
    law: {
        authority:
            "README.md:15 'converted at the rate from the day of each purchase'; canonical-usd.ts:39 'A stored rate is currency PER USD'; canonical-usd.ts:90 'A validation failure is the same as having no rate, never a reason to refuse the write'; apps/native/src/domain/canonical-usd.test.ts 'treats USD as already canonical and never asks for a rate', 'accepts the write with nulls when no rate is cached', 'preserves a provider policy when its occurrence date has no cached rate', 'freezes a selected custom currency-per-USD rate without consulting the provider'",
        limits: "Dates are valid. Non-finite amounts are not generated. The lookup is the RateLookup contract; its own storage is not judged.",
        statement:
            "For every purchase instant, currency and rate policy, canonicalUsd returns amountUsd as the exact half-even micro-dollar quotient of the amount by the rate of the instant's UTC day, with that rate and rate type, or nulls with the rate type kept when no usable rate exists, asking the lookup once for that day and not at all when none is needed.",
    },
    model: (plan) => freezeModel(plan),
    owns: ["src/canonical-usd.ts#canonicalUsd", "src/dates.ts#utcDateString"],
    reached: freezeReached,
});

// frozenUsd restores the sign of the magnitude it canonicalizes.

type SignedFreeze = Pick<Freeze, "amountCents" | "day" | "offsetMs" | "table"> & { currency: Quote | "USD" };

const signedArb: fc.Arbitrary<SignedFreeze> = fc.record({
    amountCents: fc.oneof(fc.integer({ max: 100_000_000, min: -100_000_000 }), fc.constantFrom(0, 1, -1, -5)),
    currency: fc.constantFrom<SignedFreeze["currency"]>("USD", "EUR", "VES", "COP"),
    day: fc.integer({ max: 4, min: 0 }),
    offsetMs: fc.integer({ max: DAY_MS - 1, min: 0 }),
    table: tableArb,
});

const unsigned = (value: number | null) => (value === null ? null : value + 0);

oracleProperty<SignedFreeze, { amountUsd: number | null; exchangeRate: number | null }>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) =>
                    one.checkpoint === "result"
                        ? { ...one, value: { ...(one.value as { exchangeRate: number | null }), amountUsd: 7 } }
                        : one
                ),
            history: { constructed: "an overdrawn balance" },
            law: "a signed amount freezes as its magnitude with the sign restored",
            name: "a sign lost",
        },
    ],
    check: (_plan, observations, expected) => {
        const seen = resultOf(observations) as { amountUsd: number | null; exchangeRate: number | null };
        return (
            differs(
                "result",
                "a signed amount freezes as its magnitude with the sign restored",
                { amountUsd: unsigned(seen.amountUsd), exchangeRate: seen.exchangeRate },
                { amountUsd: unsigned(expected.amountUsd), exchangeRate: expected.exchangeRate },
                "frozenUsd did not restore the sign of the canonical magnitude"
            ) ?? pass
        );
    },
    driver: async (plan, observe) => {
        await Effect.runPromise(
            frozenUsd(lookupOf(plan.table, []), plan.amountCents / 100, plan.currency, new Date(instantOf(plan)))
        )
            .then((result) => {
                observe("result", { amountUsd: result.amountUsd, exchangeRate: result.exchangeRate });
            })
            .catch((error: unknown) => {
                observe("result", { defect: errorName(error) });
            });
    },
    histories: {
        arbitrary: signedArb,
        constructed: [
            {
                build: (): SignedFreeze => ({
                    amountCents: -12_345,
                    currency: "VES",
                    day: 2,
                    offsetMs: 0,
                    table: freezeBase.table,
                }),
                enters: ["negative"],
                name: "an overdrawn balance",
            },
            {
                build: (): SignedFreeze => ({
                    amountCents: 0,
                    currency: "VES",
                    day: 2,
                    offsetMs: 0,
                    table: freezeBase.table,
                }),
                enters: ["zero"],
                name: "a zero balance",
            },
        ],
        fixedSeeds: [1],
        runs: 100,
        states: ["negative", "zero"],
    },
    id: "frozenUsd restores the sign",
    law: {
        authority:
            "canonical-usd.ts:101 'Signed: an account can open overdrawn, so the magnitude is canonicalized and the sign restored.'",
        limits: "Negative zero is read as zero: nothing states which zero a sub micro-dollar negative amount freezes as.",
        statement:
            "For every signed amount, currency and instant, frozenUsd returns zero with no rate for a zero amount, and otherwise the canonical magnitude of the amount with the amount's sign, at the rate of the instant's UTC day.",
    },
    model: (plan) => {
        if (plan.amountCents === 0) {
            return { amountUsd: 0, exchangeRate: null };
        }
        const magnitude = freezeModel({
            amountCents: Math.abs(plan.amountCents),
            currency: plan.currency,
            day: plan.day,
            display: plan.currency,
            offsetMs: plan.offsetMs,
            rateType: undefined,
            supplied: undefined,
            table: plan.table,
        }).result;
        return {
            amountUsd: magnitude.amountUsd === null ? null : Math.sign(plan.amountCents) * magnitude.amountUsd,
            exchangeRate: magnitude.exchangeRate,
        };
    },
    owns: ["src/canonical-usd.ts#frozenUsd"],
    reached: (plan) => [...(plan.amountCents < 0 ? ["negative"] : []), ...(plan.amountCents === 0 ? ["zero"] : [])],
});

const DECIMAL_PLACES = fc.integer({ max: 6, min: 0 });
const roundedValueArb = fc.oneof(
    { arbitrary: anyFinite, weight: 2 },
    { arbitrary: fc.double({ max: 1e7, min: -1e7, noNaN: true }), weight: 2 },
    { arbitrary: gridOf(1e3, 2_000_000_000), weight: 3 },
    { arbitrary: fc.constantFrom(...TIE_VALUES), weight: 3 }
);

interface Rounding {
    decimals: number;
    value: number;
}

const roundingModel = ({ decimals, value }: Rounding) =>
    numberOf(roundTo(decimalOf(value).units, decimalOf(value).scale, decimals), decimals);

oracleProperty<Rounding, number>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) =>
                    one.checkpoint === "result" ? { ...one, value: (one.value as number) + 0.01 } : one
                ),
            history: { constructed: "the binary trap" },
            law: "roundMoney rounds the exact decimal half to even",
            name: "a tie rounded up",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "result",
            "roundMoney rounds the exact decimal half to even",
            resultOf(observations),
            expected,
            "roundMoney disagrees with the exact decimal rounding"
        ) ?? pass,
    driver: (plan, observe) => {
        observe("result", roundMoney(plan.value, plan.decimals));
    },
    histories: {
        arbitrary: fc.record({ decimals: DECIMAL_PLACES, value: roundedValueArb }),
        constructed: [
            { build: (): Rounding => ({ decimals: 2, value: 2.675 }), enters: ["tie"], name: "the binary trap" },
            {
                build: (): Rounding => ({ decimals: 6, value: 1.5e-7 }),
                enters: ["exponent"],
                name: "an exponent-notation value",
            },
            { build: (): Rounding => ({ decimals: 0, value: -0.5 }), enters: ["negative"], name: "a negative tie" },
        ],
        fixedSeeds: [1],
        runs: 150,
        states: ["tie", "exponent", "negative"],
    },
    id: "roundMoney half to even",
    law: {
        authority:
            "round.ts:7 'Half-even on the exact decimal, not the binary double (2.675 -> 2.68)'; fixtures.ts ROUND_MONEY_VECTORS names",
        limits: "Judges the returned double against the nearest double to the exact rounded decimal; the decimals are 0 to 6.",
        statement:
            "For every finite value and number of decimals from 0 to 6, roundMoney returns the nearest double to the shortest decimal of the value rounded half to even at that many places.",
    },
    model: (plan) => roundingModel(plan),
    owns: ["src/round.ts#roundMoney"],
    reached: (plan) => [
        ...(isHalfway([
            decimalOf(plan.value).units,
            10n ** BigInt(Math.max(decimalOf(plan.value).scale - plan.decimals, 0)),
        ]) && decimalOf(plan.value).scale > plan.decimals
            ? ["tie"]
            : []),
        ...(String(plan.value).includes("e") ? ["exponent"] : []),
        ...(plan.value < 0 ? ["negative"] : []),
    ],
});

const CODE_DECIMALS = { BSD: 2, EUR: 2, JPY: 0, KWD: 3, USD: 2, XAU: 6 } as const;
type Code = keyof typeof CODE_DECIMALS;

interface Conversion {
    amountUsd: number;
    code: Code;
    rate: number;
}

const conversionRateArb = fc.oneof(
    { arbitrary: gridOf(1e5, 30_000_000).filter((rate) => rate > 0), weight: 3 },
    { arbitrary: fc.double({ max: 1e6, min: 1e-6, noNaN: true }), weight: 2 },
    { arbitrary: fc.constantFrom(1, 1, 0.125, 0.5, 148.52, 0.30749, 0.0005), weight: 3 }
);

const conversionModel = ({ amountUsd, code, rate }: Conversion): number =>
    code === "USD" && rate === 1
        ? amountUsd + 0
        : numberOf(productTo(amountUsd, rate, CODE_DECIMALS[code]), CODE_DECIMALS[code]);

oracleProperty<Conversion, number>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) => (one.checkpoint === "result" ? { ...one, value: (one.value as number) + 1 } : one)),
            history: { constructed: "a peg keeps its exponent" },
            law: "convertFromUsd rounds at the currency's exponent",
            name: "an off-by-one conversion",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "result",
            "convertFromUsd rounds at the currency's exponent",
            (resultOf(observations) as number) + 0,
            expected,
            "convertFromUsd disagrees with the exact product rounded at the currency's exponent"
        ) ?? pass,
    driver: (plan, observe) => {
        observe("result", convertFromUsd(plan.amountUsd, plan.rate, plan.code));
    },
    histories: {
        arbitrary: fc.record({
            amountUsd: fc.oneof(
                { arbitrary: gridOf(1e6, 2_000_000_000), weight: 3 },
                { arbitrary: fc.double({ max: 1e9, min: -1e9, noNaN: true }), weight: 2 },
                { arbitrary: fc.constantFrom(...TIE_VALUES.filter((value) => Math.abs(value) < 1e150)), weight: 2 }
            ),
            code: fc.constantFrom<Code>("USD", "EUR", "JPY", "KWD", "XAU", "BSD"),
            rate: conversionRateArb,
        }),
        constructed: [
            {
                build: (): Conversion => ({ amountUsd: 87.428333, code: "BSD", rate: 1 }),
                enters: ["peg"],
                name: "a peg keeps its exponent",
            },
            {
                build: (): Conversion => ({ amountUsd: 87.428, code: "USD", rate: 1 }),
                enters: ["identity"],
                name: "USD at one is untouched",
            },
            {
                build: (): Conversion => ({ amountUsd: 1, code: "EUR", rate: 0.125 }),
                enters: ["tie"],
                name: "a conversion tie",
            },
        ],
        fixedSeeds: [1],
        runs: 150,
        states: ["peg", "identity", "tie"],
    },
    id: "convertFromUsd exact product",
    law: {
        authority:
            "round.ts:21 'USD returns unrounded, keeping sub-cent precision. Keyed on the code, not `rate === 1`: pegs like BSD, PAB and BMD quote at 1.0 and still owe their own exponent.'; vectors.test.ts CONVERT_FROM_USD_VECTORS names",
        limits: "Positive finite rates and USD amounts below 1e150 only: a product past the finite range comes back as Infinity, and a non-positive rate is not judged.",
        statement:
            "For every USD amount, positive rate and currency code, convertFromUsd returns the amount unchanged for USD at rate one, and otherwise the nearest double to their exact product rounded half to even at the code's exponent.",
    },
    model: (plan) => conversionModel(plan),
    owns: ["src/round.ts#convertFromUsd"],
    reached: (plan) => [
        ...(plan.code === "USD" && plan.rate === 1 ? ["identity"] : []),
        ...(plan.code !== "USD" && plan.rate === 1 ? ["peg"] : []),
        ...(plan.code !== "USD" &&
        plan.rate !== 1 &&
        isHalfway([
            decimalOf(plan.amountUsd).units * decimalOf(plan.rate).units,
            10n **
                BigInt(
                    Math.max(decimalOf(plan.amountUsd).scale + decimalOf(plan.rate).scale - CODE_DECIMALS[plan.code], 0)
                ),
        ]) &&
        decimalOf(plan.amountUsd).scale + decimalOf(plan.rate).scale > CODE_DECIMALS[plan.code]
            ? ["tie"]
            : []),
    ],
});
