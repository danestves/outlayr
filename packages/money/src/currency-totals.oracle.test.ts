// Owns currencyTotals, cellFigures and sumValuedIn: each (currency, UTC day, direction) cell converts its exact USD
// sum once and rounds half-even, and the valued rows add up to the cell figures. The model adds micro-dollars as
// integers; the limits and the nearer laws live on each property's `law`.
import { differs, oracleProperty, pass } from "@tanstack/oracles";
import * as fc from "fast-check";

import { cellFigures, currencyTotals, toCells } from "./currency-totals";
import { decimalOf, numberOf, productTo, roundTo } from "./rates-oracle-model";
import { buildRateTable, sumValuedIn, valueIn } from "./valuation";

const MICRO = 6;
const FOREIGN = ["GBP", "COP", "BRL"] as const;
const DISPLAY = { EUR: 2, JPY: 0, KWD: 3, VES: 2 } as const;
type Display = keyof typeof DISPLAY;
const DAYS = 3;

interface Row {
    cents: number;
    currency: Display | (typeof FOREIGN)[number];
    day: number;
    income: boolean;
    micros: number;
}

interface Plan {
    global: Display;
    rate: number;
    rows: Row[];
}

interface Figure {
    count: number;
    minor: number;
}

type Trace = readonly { checkpoint: string; value: unknown }[];

const rowArb: fc.Arbitrary<Row> = fc.record({
    cents: fc.integer({ max: 5_000_000, min: 1 }),
    currency: fc.oneof(
        { arbitrary: fc.constantFrom(...FOREIGN), weight: 4 },
        { arbitrary: fc.constantFrom<Display>("EUR", "JPY", "KWD", "VES"), weight: 1 }
    ),
    day: fc.integer({ max: DAYS - 1, min: 0 }),
    income: fc.boolean(),
    micros: fc.oneof(
        { arbitrary: fc.integer({ max: 5_000_000_000, min: 1 }), weight: 2 },
        { arbitrary: fc.integer({ max: 500_000, min: 1 }), weight: 1 }
    ),
});

const rateArb = fc.oneof(
    { arbitrary: fc.constantFrom(1, 2, 0.5, 0.25, 1.5, 0.92, 4.5, 0.125, 3, 747.33, 0.30749, 148.52), weight: 3 },
    { arbitrary: fc.integer({ max: 1000, min: 1 }), weight: 1 }
);

const planArb: fc.Arbitrary<Plan> = fc.record({
    global: fc.constantFrom<Display>("EUR", "JPY", "KWD", "VES"),
    rate: rateArb,
    rows: fc.array(rowArb, { maxLength: 8, minLength: 1 }),
});

const cellKey = (row: Row) => `${row.currency}|${row.day}|${row.income}`;

function foreignCells(plan: Plan): Map<string, { income: boolean; micros: bigint }> {
    const cells = new Map<string, { income: boolean; micros: bigint }>();
    for (const row of plan.rows) {
        if (row.currency !== plan.global) {
            const cell = cells.get(cellKey(row)) ?? { income: row.income, micros: 0n };
            cell.micros += BigInt(row.micros);
            cells.set(cellKey(row), cell);
        }
    }
    return cells;
}

function convertedMinor(micros: bigint, plan: Plan): bigint {
    const rate = decimalOf(plan.rate);
    return roundTo(micros * rate.units, MICRO + rate.scale, DISPLAY[plan.global]);
}

function figureModel(plan: Plan, signed: boolean): Figure {
    let total = 0n;
    for (const row of plan.rows) {
        if (row.currency === plan.global) {
            total += BigInt(signed && !row.income ? -row.cents : row.cents);
        }
    }
    for (const cell of foreignCells(plan).values()) {
        const minor = convertedMinor(cell.micros, plan);
        total += signed && !cell.income ? -minor : minor;
    }
    return { count: plan.rows.length, minor: Number(total) };
}

const rateTableOf = (plan: Plan) => buildRateTable([{ date: "2026-01-01", quote: plan.global, rate: plan.rate }]);

const dateOf = (row: Row) => new Date(Date.UTC(2026, 0, 2 + row.day, 12));

const amountOf = (row: Row, plan: Plan) => (row.currency === plan.global ? row.cents / 10 ** DISPLAY[plan.global] : 1);

const minorOf = (amount: number, plan: Plan) => Math.round(amount * 10 ** DISPLAY[plan.global]);

function reachedStates(plan: Plan): string[] {
    const states: string[] = [];
    const sizes = new Map<string, number>();
    for (const row of plan.rows) {
        sizes.set(cellKey(row), (sizes.get(cellKey(row)) ?? 0) + 1);
    }
    if (plan.rows.some((row) => row.currency === plan.global)) {
        states.push("display-currency-row");
    }
    if ([...foreignCells(plan).keys()].some((key) => (sizes.get(key) ?? 0) >= 3)) {
        states.push("multi-row-cell");
    }
    if (new Set(plan.rows.map((row) => row.day)).size > 1) {
        states.push("mixed-days");
    }
    return states;
}

const SIX_ROWS: Plan = {
    global: "EUR",
    rate: 2,
    rows: [4_806_533_900, 1_981_640_000, 3_193_520_000, 4_785_793_600, 3_253_120_000, 2_584_300_000].map((micros) => ({
        cents: 100,
        currency: "GBP" as const,
        day: 0,
        income: false,
        micros,
    })),
};

const ONE_ROW: Plan = {
    global: "EUR",
    rate: 1.5,
    rows: [{ cents: 100, currency: "GBP", day: 0, income: true, micros: 1_234_567 }],
};

const MIXED_ROWS: Plan = {
    global: "JPY",
    rate: 148.52,
    rows: [
        { cents: 1500, currency: "JPY", day: 0, income: false, micros: 10_000_000 },
        { cents: 100, currency: "GBP", day: 1, income: true, micros: 2_500_000 },
        { cents: 100, currency: "GBP", day: 2, income: false, micros: 7_500_000 },
    ],
};

const corruptFigure = (checkpoint: string) => (trace: Trace) =>
    trace.map((one) =>
        one.checkpoint === checkpoint
            ? { ...one, value: { ...(one.value as Figure), minor: (one.value as Figure).minor + 1 } }
            : one
    );

const observedAt = (checkpoint: string, trace: Trace) => trace.find((one) => one.checkpoint === checkpoint)?.value;

const histories = {
    arbitrary: planArb,
    constructed: [
        { build: (): Plan => ONE_ROW, enters: [] as string[], name: "a single converted row" },
        { build: (): Plan => SIX_ROWS, enters: ["multi-row-cell"], name: "six rows summing to a half cent" },
        {
            build: (): Plan => MIXED_ROWS,
            enters: ["display-currency-row", "mixed-days"],
            name: "a display-currency row among converted days",
        },
    ],
    fixedSeeds: [1],
    runs: 150,
    states: ["multi-row-cell", "display-currency-row", "mixed-days"],
};

oracleProperty<Plan, Figure>({
    calibrations: [
        {
            corrupt: corruptFigure("total"),
            history: { constructed: "a display-currency row among converted days" },
            law: "a cell converts once, exactly",
            name: "a total a cent off",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "total",
            "a cell converts once, exactly",
            observedAt("total", observations),
            expected,
            "currencyTotals disagrees with the exact per-cell conversion"
        ) ?? pass,
    driver: (plan, observe) => {
        const entries = plan.rows.map((row) => ({
            amount: amountOf(row, plan),
            amountUsd: row.micros / 10 ** MICRO,
            currency: row.currency,
            date: dateOf(row),
            income: row.income,
        }));
        const bucket = currencyTotals(entries, plan.global, rateTableOf(plan)).find(
            (one) => one.currencyCode === plan.global
        );
        observe("total", { count: bucket?.transactionCount ?? 0, minor: minorOf(bucket?.amount ?? 0, plan) });
    },
    histories,
    id: "currencyTotals converts each cell once",
    law: {
        authority:
            "currency-totals.ts:43 'Converted per (currency, UTC day, direction) cell, never per row'; scaled-int.ts:36 'one exact rational rounded once'",
        limits: "Display currencies other than USD, every row frozen, and a rate for the display currency only.",
        statement:
            "For every set of rows with frozen USD values, the display-currency total is the signed sum of each (currency, UTC day, direction) cell's exact USD sum times the rate, rounded half to even once at the display exponent, and rows already in the display currency add their own amounts.",
    },
    model: (plan) => figureModel(plan, true),
    owns: [
        "src/currency-totals.ts#currencyTotals",
        "src/currency-totals.ts#toCells",
        "src/currency-totals.ts#cellFigures",
    ],
    reached: (plan) => reachedStates(plan),
});

oracleProperty<Plan, Figure>({
    calibrations: [
        {
            corrupt: corruptFigure("sum"),
            history: { constructed: "a display-currency row among converted days" },
            law: "the row sum equals the cell figures",
            name: "a sum a cent off",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "sum",
            "the row sum equals the cell figures",
            observedAt("sum", observations),
            expected,
            "sumValuedIn disagrees with the sum of the exactly converted cells"
        ) ?? pass,
    driver: (plan, observe) => {
        const rows = plan.rows.map((row) => ({
            amount: amountOf(row, plan),
            amountUsd: row.micros / 10 ** MICRO,
            currency: row.currency,
            date: dateOf(row),
            income: row.income,
        }));
        observe("sum", { count: rows.length, minor: minorOf(sumValuedIn(rows, plan.global, rateTableOf(plan)), plan) });
    },
    histories,
    id: "sumValuedIn matches the cell figures",
    law: {
        authority:
            "valuation.ts:96 'Rows sharing a currency, UTC day and direction convert as one sum, like the Log's SQL cells, so totals match its header; per-row rounding drifts without bound'",
        limits: "The sum is read at the display currency's smallest unit; a hair below it is not judged. Display currencies other than USD, every row frozen.",
        statement:
            "For every set of rows with frozen USD values, the sum of the rows' valued shares equals, at the display currency's smallest unit, the sum of each (currency, UTC day, direction) cell's exact USD sum times the rate rounded half to even once, with rows already in the display currency counting their own amounts.",
    },
    model: (plan) => figureModel(plan, false),
    owns: ["src/valuation.ts#sumValuedIn", "src/valuation.ts#valueRowsIn", "src/valuation.ts#valueDatedRowsIn"],
    reached: (plan) => reachedStates(plan),
});

interface Entry {
    amount: number;
    currency: Display | (typeof FOREIGN)[number] | null;
    day: number;
    income: boolean;
    micros: number | null;
}

type RateMode = "late" | "none";

interface Buckets {
    global: Display;
    mode: RateMode;
    rate: number;
    rows: Entry[];
}

interface Bucket {
    code: string;
    count: number;
    expense: number;
    income: number;
}

const LATE_DATE = "2026-01-03";
const bucketTableOf = (plan: Buckets) =>
    plan.mode === "none" ? undefined : buildRateTable([{ date: LATE_DATE, quote: plan.global, rate: plan.rate }]);

const entryArb: fc.Arbitrary<Entry> = fc.record({
    amount: fc.integer({ max: 1000, min: 1 }),
    currency: fc.oneof(
        { arbitrary: fc.constantFrom(...FOREIGN), weight: 4 },
        { arbitrary: fc.constantFrom<Display>("EUR", "JPY", "KWD", "VES"), weight: 1 },
        { arbitrary: fc.constant(null), weight: 1 }
    ),
    day: fc.integer({ max: DAYS - 1, min: 0 }),
    income: fc.boolean(),
    micros: fc.oneof(
        { arbitrary: fc.constant(null), weight: 1 },
        { arbitrary: fc.integer({ max: 5_000_000_000, min: 1 }), weight: 2 }
    ),
});

const bucketsArb: fc.Arbitrary<Buckets> = fc.record({
    global: fc.constantFrom<Display>("EUR", "JPY", "KWD", "VES"),
    mode: fc.constantFrom<RateMode>("late", "none"),
    rate: rateArb,
    rows: fc.array(entryArb, { maxLength: 8, minLength: 1 }),
});

const dateKeyOf = (day: number) => `2026-01-${String(2 + day).padStart(2, "0")}`;
const hasRate = (plan: Buckets, day: number) => plan.mode === "late" && dateKeyOf(day) >= LATE_DATE;

function bucketsModel(plan: Buckets): Bucket[] {
    const digits = DISPLAY[plan.global];
    const totals = new Map<string, { count: number; expense: bigint; income: bigint }>();
    const add = (code: string, micros: bigint, income: boolean, count: number) => {
        const one = totals.get(code) ?? { count: 0, expense: 0n, income: 0n };
        one.count += count;
        one[income ? "income" : "expense"] += micros;
        totals.set(code, one);
    };
    const cells = new Map<string, Entry[]>();
    for (const row of plan.rows) {
        const key = `${row.currency}|${row.day}|${row.income}`;
        cells.set(key, [...(cells.get(key) ?? []), row]);
    }
    for (const rows of cells.values()) {
        const [first] = rows;
        if (first === undefined) {
            continue;
        }
        const unit = 10n ** BigInt(MICRO);
        const priced = rows.filter((row) => row.micros !== null);
        const own = (members: Entry[]) => BigInt(members.reduce((sum, row) => sum + row.amount, 0)) * unit;
        if (first.currency === plan.global) {
            add(plan.global, own(rows), first.income, rows.length);
        } else if (priced.length > 0 && hasRate(plan, first.day)) {
            const usd = priced.reduce((sum, row) => sum + BigInt(row.micros ?? 0), 0n);
            const rate = decimalOf(plan.rate);
            const minor = roundTo(usd * rate.units, MICRO + rate.scale, digits);
            add(plan.global, minor * 10n ** BigInt(MICRO - digits), first.income, priced.length);
            const unpriced = rows.filter((row) => row.micros === null);
            if (unpriced.length > 0) {
                add(first.currency ?? plan.global, own(unpriced), first.income, unpriced.length);
            }
        } else {
            add(first.currency ?? plan.global, own(rows), first.income, rows.length);
        }
    }
    return [...totals.entries()]
        .sort(([lhs, left], [rhs, right]) => {
            if (left.count !== right.count) {
                return right.count - left.count;
            }
            if ((lhs === plan.global) !== (rhs === plan.global)) {
                return lhs === plan.global ? -1 : 1;
            }
            return lhs < rhs ? -1 : 1;
        })
        .map(([code, one]) => ({
            code,
            count: one.count,
            expense: Number(one.expense),
            income: Number(one.income),
        }));
}

const microsOf = (amount: number) => Math.round(amount * 10 ** MICRO);

const bucketStates = (plan: Buckets): string[] => {
    const states: string[] = [];
    const model = bucketsModel(plan);
    if (model.some((one, index) => index > 0 && model[index - 1]?.count === one.count)) {
        states.push("count-tie");
    }
    if (plan.rows.some((row) => row.currency === null)) {
        states.push("null-currency");
    }
    if (plan.rows.some((row) => row.micros !== null && !hasRate(plan, row.day) && row.currency !== plan.global)) {
        states.push("rate-missing");
    }
    if (plan.rows.some((row) => row.micros === null) && plan.rows.some((row) => row.micros !== null)) {
        states.push("part-unpriced");
    }
    return states;
};

const COUNT_TIE: Buckets = {
    global: "EUR",
    mode: "none",
    rate: 2,
    rows: [
        { amount: 5, currency: "GBP", day: 0, income: false, micros: 1_000_000 },
        { amount: 7, currency: "GBP", day: 0, income: false, micros: null },
        { amount: 3, currency: "COP", day: 1, income: true, micros: null },
        { amount: 4, currency: "COP", day: 1, income: true, micros: 2_000_000 },
    ],
};

const PRICED_AND_NOT: Buckets = {
    global: "EUR",
    mode: "late",
    rate: 2,
    rows: [
        { amount: 5, currency: "GBP", day: 2, income: false, micros: 1_250_000 },
        { amount: 7, currency: "GBP", day: 2, income: false, micros: null },
        { amount: 9, currency: null, day: 2, income: true, micros: null },
        { amount: 2, currency: "BRL", day: 0, income: false, micros: 3_000_000 },
    ],
};

oracleProperty<Buckets, Bucket[]>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) =>
                    one.checkpoint === "buckets" ? { ...one, value: [...(one.value as Bucket[])].reverse() } : one
                ),
            history: { constructed: "a count tie between two currencies" },
            law: "buckets list each currency once, dominant first",
            name: "buckets in the wrong order",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "buckets",
            "buckets list each currency once, dominant first",
            observedAt("buckets", observations),
            expected,
            "cellFigures disagrees with the per-currency totals in dominance order"
        ) ?? pass,
    driver: (plan, observe) => {
        const cells = toCells(
            plan.rows.map((row) => ({
                amount: row.amount,
                amountUsd: row.micros === null ? null : row.micros / 10 ** MICRO,
                currency: row.currency,
                date: new Date(Date.UTC(2026, 0, 2 + row.day, 12)),
                income: row.income,
            }))
        );
        observe(
            "buckets",
            cellFigures(cells, plan.global, bucketTableOf(plan)).map((one) => ({
                code: one.currencyCode,
                count: one.count,
                expense: microsOf(one.expense),
                income: microsOf(one.income),
            }))
        );
    },
    histories: {
        arbitrary: bucketsArb,
        constructed: [
            {
                build: (): Buckets => COUNT_TIE,
                enters: ["count-tie", "rate-missing", "part-unpriced"],
                name: "a count tie between two currencies",
            },
            {
                build: (): Buckets => PRICED_AND_NOT,
                enters: ["null-currency", "rate-missing", "part-unpriced"],
                name: "a converted cell with unpriced rows",
            },
        ],
        fixedSeeds: [1],
        runs: 200,
        states: ["count-tie", "null-currency", "rate-missing", "part-unpriced"],
    },
    id: "cellFigures buckets in dominance order",
    law: {
        authority:
            "currency-totals.ts:112 'Dominant first. A cell that cannot convert keeps its own currency's bucket, and an empty set yields one zero bucket in the global currency'; currency-totals.ts:11 'Mirrors Swift's CurrencyTotals.dominanceOrder'",
        limits: "Display currencies other than USD, whole-unit amounts, a rate dated after the first days or no table at all. Equal counts of two non-display codes fall back to code order, which the comment does not state; it is the Swift mirror's rule.",
        statement:
            "For every set of rows, each currency has one bucket holding the income and expense of the rows that stayed in it or were converted into it, a null currency counts as the display currency when it cannot convert, a cell converts only when one row has a frozen USD value and a rate is dated on or before its day, and buckets sort by count, then the display currency, then code.",
    },
    model: (plan) => bucketsModel(plan),
    owns: [
        "src/currency-totals.ts#cellFigures",
        "src/currency-totals.ts#toCells",
        "src/currency-totals.ts#dominanceOrder",
    ],
    reached: (plan) => bucketStates(plan),
});

interface Valued {
    amount: number;
    currency: Display | "USD" | (typeof FOREIGN)[number] | null;
    day: number;
    exchangeRate: number | null;
    exchangeRateType: "custom" | "official" | null;
    micros: number | null;
}

interface Valuation {
    display: Display | "USD";
    mode: RateMode;
    rate: number;
    row: Valued;
}

const valuedArb: fc.Arbitrary<Valuation> = fc.record({
    display: fc.constantFrom<Display | "USD">("EUR", "JPY", "KWD", "VES", "USD"),
    mode: fc.constantFrom<RateMode>("late", "none"),
    rate: rateArb,
    row: fc.record({
        amount: fc.constantFrom(12.34, 0.5, 100, 2.675, 7.125, 1000.01, 0.01, 999.99, 45.5, 0.005),
        currency: fc.constantFrom<Valued["currency"]>("EUR", "JPY", "KWD", "VES", "USD", "GBP", "COP", null),
        day: fc.integer({ max: DAYS - 1, min: 0 }),
        exchangeRate: fc.constantFrom(null, 1.5, 40),
        exchangeRateType: fc.constantFrom<Valued["exchangeRateType"]>("custom", "official", null),
        micros: fc.oneof(
            { arbitrary: fc.constant(null), weight: 1 },
            { arbitrary: fc.integer({ max: 5_000_000_000, min: 1 }), weight: 2 }
        ),
    }),
});

function valuationModel({ display, mode, rate, row }: Valuation): number {
    if (row.currency === display) {
        return row.amount;
    }
    if (row.micros === null && row.exchangeRate === null && row.exchangeRateType === "custom") {
        return 0;
    }
    const frozen = row.micros === null ? null : row.micros / 10 ** MICRO;
    const usd = row.currency === "USD" ? row.amount : frozen;
    if (usd === null) {
        return row.amount;
    }
    if (display === "USD") {
        return usd;
    }
    if (mode === "none" || dateKeyOf(row.day) < LATE_DATE) {
        return row.amount;
    }
    return numberOf(productTo(usd, rate, DISPLAY[display]), DISPLAY[display]);
}

const valuationStates = (plan: Valuation): string[] => {
    const states: string[] = [];
    if (plan.row.currency === plan.display) {
        states.push("display-currency");
    } else if (plan.row.micros === null && plan.row.exchangeRate === null && plan.row.exchangeRateType === "custom") {
        states.push("pending-custom");
    } else if (plan.display !== "USD" && (plan.mode === "none" || dateKeyOf(plan.row.day) < LATE_DATE)) {
        states.push("no-rate");
    } else if (plan.row.currency === "USD") {
        states.push("usd-row");
    }
    return states;
};

const BASE_ROW: Valued = {
    amount: 12.34,
    currency: "GBP",
    day: 2,
    exchangeRate: null,
    exchangeRateType: "official",
    micros: 15_555_555,
};

oracleProperty<Valuation, number>({
    calibrations: [
        {
            corrupt: (trace) =>
                trace.map((one) => (one.checkpoint === "value" ? { ...one, value: (one.value as number) + 1 } : one)),
            history: { constructed: "the display currency untouched" },
            law: "a row values at its own day's rate with face-value fallback",
            name: "a value a unit off",
        },
    ],
    check: (_plan, observations, expected) =>
        differs(
            "value",
            "a row values at its own day's rate with face-value fallback",
            observedAt("value", observations),
            expected,
            "valueIn disagrees with the display-currency, pending-rate, frozen-USD and face-value rules"
        ) ?? pass,
    driver: (plan, observe) => {
        const rates =
            plan.mode === "none"
                ? buildRateTable([])
                : buildRateTable([{ date: LATE_DATE, quote: plan.display, rate: plan.rate }]);
        observe(
            "value",
            valueIn(
                {
                    amount: plan.row.amount,
                    amountUsd: plan.row.micros === null ? null : plan.row.micros / 10 ** MICRO,
                    currency: plan.row.currency,
                    dateKey: dateKeyOf(plan.row.day),
                    exchangeRate: plan.row.exchangeRate,
                    exchangeRateType: plan.row.exchangeRateType,
                },
                plan.display,
                rates
            )
        );
    },
    histories: {
        arbitrary: valuedArb,
        constructed: [
            {
                build: (): Valuation => ({
                    display: "EUR",
                    mode: "late",
                    rate: 2,
                    row: { ...BASE_ROW, currency: "EUR" },
                }),
                enters: ["display-currency"],
                name: "the display currency untouched",
            },
            {
                build: (): Valuation => ({
                    display: "EUR",
                    mode: "late",
                    rate: 2,
                    row: { ...BASE_ROW, exchangeRate: null, exchangeRateType: "custom", micros: null },
                }),
                enters: ["pending-custom"],
                name: "a pending custom rate is zero",
            },
            {
                build: (): Valuation => ({ display: "EUR", mode: "none", rate: 2, row: BASE_ROW }),
                enters: ["no-rate"],
                name: "no rate falls back to face value",
            },
            {
                build: (): Valuation => ({
                    display: "EUR",
                    mode: "late",
                    rate: 2,
                    row: { ...BASE_ROW, currency: "USD" },
                }),
                enters: ["usd-row"],
                name: "a USD row is its own frozen value",
            },
        ],
        fixedSeeds: [1],
        runs: 200,
        states: ["display-currency", "pending-custom", "no-rate", "usd-row"],
    },
    id: "valueIn falls back to face value",
    law: {
        authority:
            "valuation.ts:59 'The display currency returns untouched, never through USD'; valuation.ts:93 '{@link valueExactIn}, with face-value fallback except for pending custom rates'",
        limits: "Positive finite rates, whole-cent amounts, an undefined exchange rate is not generated.",
        statement:
            "For every row and display currency, valueIn returns the row's own amount in its display currency, zero while a custom rate is pending, otherwise its frozen USD (the amount itself for a USD row) unrounded for USD and converted at the newest rate on or before its day and rounded half to even at the display exponent, and its own amount when no frozen value or no rate exists.",
    },
    model: (plan) => valuationModel(plan),
    owns: ["src/valuation.ts#valueIn", "src/valuation.ts#valueExactIn"],
    reached: (plan) => valuationStates(plan),
});
