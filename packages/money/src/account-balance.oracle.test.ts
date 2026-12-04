// Owns src/account-balance.ts: accountBalance, accountRowValues and clearedBalance against an exact BigInt ledger.
// The model sums each (currency, day, direction) cell exactly, converts its USD sum once and rounds half-even.
// Limits: rows carry a day, never a missing date; account-overview.ts, restate and netWorth are not modeled.
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vite-plus/test";

import { accountBalance, accountRowValues, cellIsExact, clearedBalance } from "./account-balance";
import { toCells } from "./currency-totals";
import type { CurrencyEntry } from "./currency-totals";
import { buildRateTable } from "./valuation";

const CURRENCIES = ["USD", "EUR", "JPY", "KWD"] as const;
type Code = (typeof CURRENCIES)[number];
const DECIMALS: Record<Code, number> = { EUR: 2, JPY: 0, KWD: 3, USD: 2 };
const DAYS = ["2026-03-01", "2026-03-02", "2026-03-03"] as const;
const NULL_CURRENCY_DECIMALS = 2;

interface Row {
    currency: Code | null;
    day: number;
    income: boolean;
    minor: number;
    uncleared: boolean;
    usdMicro: number | null;
}

interface LedgerHistory {
    account: Code;
    initial: number;
    rates: Record<Exclude<Code, "USD">, (number | null)[]>;
    rows: Row[];
}

const rateDigits = fc.option(fc.integer({ max: 5_000_000, min: 1 }), { nil: null });

const rowsArbitrary: fc.Arbitrary<Row[]> = fc.array(
    fc.record({
        currency: fc.constantFrom<Code | null>(...CURRENCIES, null),
        day: fc.integer({ max: 2, min: 0 }),
        income: fc.boolean(),
        minor: fc.integer({ max: 5_000_000, min: 1 }),
        uncleared: fc.boolean(),
        usdMicro: fc.option(fc.integer({ max: 5_000_000_000, min: 0 }), { nil: null }),
    }),
    { maxLength: 8 }
);

const ledgerHistories: fc.Arbitrary<LedgerHistory> = fc.record({
    account: fc.constantFrom(...CURRENCIES),
    initial: fc.integer({ max: 5_000_000, min: -5_000_000 }),
    rates: fc.record({
        EUR: fc.tuple(rateDigits, rateDigits, rateDigits),
        JPY: fc.tuple(rateDigits, rateDigits, rateDigits),
        KWD: fc.tuple(rateDigits, rateDigits, rateDigits),
    }),
    rows: rowsArbitrary,
});

// A dollar row's own amount is its USD value, unless a legacy row lost it.
const settled = (history: LedgerHistory, legacyUsd: boolean): LedgerHistory => ({
    ...history,
    rows: history.rows.map((one) =>
        one.currency === "USD" ? { ...one, usdMicro: legacyUsd ? null : one.minor * 10 ** 4 } : one
    ),
});

const decimalsOf = (code: Code | null): number => (code === null ? NULL_CURRENCY_DECIMALS : DECIMALS[code]);
const major = (minor: number, decimals: number): number => Number(`${minor}e-${decimals}`);

const rateTableOf = (history: LedgerHistory) =>
    buildRateTable(
        (["EUR", "JPY", "KWD"] as const).flatMap((quote) =>
            history.rates[quote].flatMap((digits, day) =>
                digits === null ? [] : [{ date: DAYS[day] ?? "", quote, rate: major(digits, 4) }]
            )
        )
    );

const entryOf = (row: Row): CurrencyEntry => ({
    amount: major(row.minor, decimalsOf(row.currency)),
    amountUsd: row.usdMicro === null ? null : major(row.usdMicro, 6),
    currency: row.currency,
    date: new Date(`${DAYS[row.day]}T12:00:00Z`),
    income: row.income,
});

const rateAt = (history: LedgerHistory, currency: Exclude<Code, "USD">, day: number): number | null => {
    for (let at = day; at >= 0; at -= 1) {
        const digits = history.rates[currency][at];
        if (digits !== null && digits !== undefined) {
            return digits;
        }
    }
    return null;
};

const halfEven = (numerator: bigint, denominator: bigint): bigint => {
    const floor = numerator / denominator;
    const twice = 2n * (numerator % denominator);
    return twice > denominator || (twice === denominator && floor % 2n === 1n) ? floor + 1n : floor;
};

interface CellModel {
    counted: boolean;
    exact: boolean;
    value: bigint;
}

const gridOf = (code: Code): number => (code === "USD" ? 6 : DECIMALS[code]);

const cellsOf = (history: LedgerHistory) => {
    const grid = gridOf(history.account);
    const cells = new Map<
        string,
        { amount: bigint; currency: Code | null; day: number; income: boolean; micro: bigint; open: boolean }
    >();
    for (const row of history.rows) {
        const key = `${row.currency}|${row.day}|${row.income}`;
        const cell = cells.get(key) ?? {
            amount: 0n,
            currency: row.currency,
            day: row.day,
            income: row.income,
            micro: 0n,
            open: false,
        };
        cell.amount += BigInt(row.minor);
        if (row.usdMicro === null) {
            cell.open = true;
            // USD is its own canonical figure: a legacy dollar row still contributes its own amount.
            if (row.currency === "USD") {
                cell.micro += BigInt(row.minor) * 10n ** 4n;
            }
        } else {
            cell.micro += BigInt(row.usdMicro);
        }
        cells.set(key, cell);
    }
    return [...cells.values()].map((cell): CellModel & { cell: typeof cell } => {
        if (cell.currency === history.account) {
            const scale = 10n ** BigInt(grid - DECIMALS[history.account]);
            return { cell, counted: true, exact: true, value: cell.amount * scale };
        }
        if (history.account === "USD") {
            return { cell, counted: true, exact: !cell.open, value: cell.micro };
        }
        const digits = rateAt(history, history.account, cell.day);
        if (digits === null) {
            return { cell, counted: false, exact: false, value: 0n };
        }
        const value = halfEven(cell.micro * BigInt(digits) * 10n ** BigInt(grid), 10n ** 10n);
        return { cell, counted: true, exact: !cell.open || cell.currency === "USD", value };
    });
};

const expectedBalance = (history: LedgerHistory) => {
    const grid = gridOf(history.account);
    const initial = BigInt(history.initial) * 10n ** BigInt(grid - DECIMALS[history.account]);
    const modeled = cellsOf(history);
    const delta = modeled.reduce((sum, one) => sum + (one.cell.income ? one.value : -one.value), 0n);
    const net = new Map<string, number>();
    for (const row of history.rows) {
        net.set(`${row.currency}`, (net.get(`${row.currency}`) ?? 0) + (row.income ? row.minor : -row.minor));
    }
    return {
        cells: modeled.map((one) => one.exact),
        composition: [...net.entries()].sort(([a], [b]) => a.localeCompare(b)),
        delta: Number(delta),
        exact: modeled.every((one) => one.exact),
        total: Number(initial + delta),
    };
};

type Expected = ReturnType<typeof expectedBalance>;

const observed = (observations: readonly { checkpoint: string; value: unknown }[], checkpoint: string): unknown[] =>
    observations.filter((one) => one.checkpoint === checkpoint).map((one) => one.value);

const guarded = (observe: (checkpoint: string, value: unknown) => void, run: () => void): void => {
    try {
        run();
    } catch (error) {
        observe("error", error instanceof Error ? error.message : String(error));
    }
};

const failedWith = (law: string, observations: readonly { checkpoint: string; value: unknown }[]) => {
    const [error] = observed(observations, "error");
    return error === undefined ? undefined : violation("error", `production threw: ${String(error)}`, law);
};

const states = [
    "foreign-priced",
    "unpriced-rate",
    "unconverted-row",
    "usd-account",
    "shared-cell",
    "null-currency",
] as const;

const reachedStates = (history: LedgerHistory) => {
    const modeled = cellsOf(history);
    const keys = history.rows.map((row) => `${row.currency}|${row.day}|${row.income}`);
    return [
        ...(modeled.some((one) => one.counted && one.cell.currency !== history.account)
            ? ["foreign-priced" as const]
            : []),
        ...(modeled.some((one) => !one.counted) ? ["unpriced-rate" as const] : []),
        ...(modeled.some((one) => one.cell.open && one.cell.currency !== history.account)
            ? ["unconverted-row" as const]
            : []),
        ...(history.account === "USD" ? ["usd-account" as const] : []),
        ...(new Set(keys).size < keys.length ? ["shared-cell" as const] : []),
        ...(history.rows.some((row) => row.currency === null) ? ["null-currency" as const] : []),
    ];
};

const none = (): Record<Exclude<Code, "USD">, (number | null)[]> => ({
    EUR: [null, null, null],
    JPY: [null, null, null],
    KWD: [null, null, null],
});

const row = (fields: Partial<Row>): Row => ({
    currency: "EUR",
    day: 0,
    income: false,
    minor: 1000,
    uncleared: false,
    usdMicro: 1_100_000,
    ...fields,
});

const constructed = [
    {
        build: (): LedgerHistory => ({
            account: "JPY",
            initial: 0,
            rates: { ...none(), JPY: [1_500_000, null, null] },
            rows: [row({ minor: 1999 }), row({ minor: 1999, usdMicro: 2_000_000 })],
        }),
        enters: ["foreign-priced", "shared-cell"] as const,
        name: "two euro rows sharing a yen cell",
    },
    {
        build: (): LedgerHistory => ({ account: "KWD", initial: 0, rates: none(), rows: [row({ income: true })] }),
        enters: ["unpriced-rate"] as const,
        name: "no dinar rate for the day",
    },
    {
        build: (): LedgerHistory => ({
            account: "EUR",
            initial: 100,
            rates: { ...none(), EUR: [9000, null, null] },
            rows: [row({ currency: "KWD", usdMicro: null }), row({ currency: null })],
        }),
        enters: ["unconverted-row", "null-currency"] as const,
        name: "a dinar row with no USD value and a row with no currency",
    },
    {
        build: (): LedgerHistory => ({
            account: "USD",
            initial: -250,
            rates: none(),
            rows: [row({ currency: "USD", usdMicro: 10_000_000 }), row({ currency: "JPY", usdMicro: 6_700_000 })],
        }),
        enters: ["usd-account", "foreign-priced"] as const,
        name: "a dollar account holding yen",
    },
];

const sameTotal = (
    observations: readonly { checkpoint: string; value: unknown }[],
    checkpoint: string,
    expected: number
) =>
    differs(
        checkpoint,
        `${checkpoint} is the opening balance plus signed valued cells`,
        observed(observations, checkpoint)[0],
        expected
    );

describe("account balance", () => {
    const law = "total is the opening balance plus signed valued cells";
    oracleProperty<LedgerHistory, Expected>({
        calibrations: [
            {
                corrupt: (trace) =>
                    trace.map((one) =>
                        one.checkpoint === "total" && typeof one.value === "number"
                            ? { checkpoint: "total", value: one.value + 1 }
                            : one
                    ),
                history: { constructed: "two euro rows sharing a yen cell" },
                law,
                name: "total a unit off",
            },
        ],
        check: (_plan, observations, expected) =>
            failedWith(law, observations) ??
            sameTotal(observations, "total", expected.total) ??
            sameTotal(observations, "totalReversed", expected.total) ??
            differs(
                "exact",
                "exact is false when any cell is unconverted or unpriced",
                observed(observations, "exact")[0],
                expected.exact
            ) ??
            differs(
                "cellExact",
                "each cell is exact when its own rows are all priced or in dollars",
                observed(observations, "cellExact")[0],
                expected.cells
            ) ??
            differs(
                "composition",
                "composition is the signed face-value net per currency",
                observed(observations, "composition")[0],
                expected.composition
            ) ??
            pass,
        driver: (raw, observe) =>
            guarded(observe, () => {
                const history = settled(raw, false);
                const grid = gridOf(history.account);
                const rates = rateTableOf(history);
                const account = {
                    currency: history.account,
                    initialBalance: major(history.initial, DECIMALS[history.account]),
                };
                const entries = history.rows.map(entryOf);
                const cells = toCells(entries);
                const result = accountBalance(account, cells, rates);
                observe("total", Math.round(result.total * 10 ** grid));
                observe("exact", result.exact);
                observe(
                    "cellExact",
                    cells.map((cell) => cellIsExact(cell, history.account, rates))
                );
                observe(
                    "composition",
                    result.composition
                        .map((one): [string, number] => [
                            `${one.currencyCode}`,
                            Math.round(one.amount * 10 ** decimalsOf(one.currencyCode as Code | null)),
                        ])
                        .sort(([a], [b]) => a.localeCompare(b))
                );
                const reversed = accountBalance(account, toCells([...entries].reverse()), rates);
                observe("totalReversed", Math.round(reversed.total * 10 ** grid));
            }),
        histories: {
            arbitrary: ledgerHistories,
            constructed,
            fixedSeeds: [1],
            runs: 150,
            states: [...states],
        },
        id: "account-balance.total",
        law: {
            authority:
                "account-balance.ts:34 accountBalance and cellIsExact; currency-totals.ts:51 `Converted per (currency, UTC day, direction) cell, never per row`; account-balance.test.ts balance, composition and exact cases.",
            limits: "Rows in a USD currency carry their own amount as the USD value. Entries without a date are not modeled.",
            statement:
                "For every account and ledger of rows over USD, EUR, JPY, KWD or no currency, the total is the opening balance plus each (currency, day, direction) cell's signed value converted once from its USD sum and rounded half-even, in any order of the rows; composition is the signed face-value net per currency; and exact is false exactly when a foreign cell has no rate, or has an unconverted row in a currency other than USD, whose face value is its own USD figure.",
        },
        model: (history) => expectedBalance(settled(history, false)),
        owns: ["src/account-balance.ts#accountBalance", "src/account-balance.ts#cellIsExact"],
        reached: (history) => reachedStates(settled(history, false)),
    });
});

interface SharesExpected {
    delta: number;
    unpriced: number[];
}

const sharesModel = (history: LedgerHistory): SharesExpected => {
    const unpriced = history.rows.flatMap((one, index) => {
        if (one.currency === history.account) {
            return [];
        }
        const open = one.usdMicro === null && one.currency !== "USD";
        const noRate = history.account !== "USD" && rateAt(history, history.account, one.day) === null;
        return open || noRate ? [index] : [];
    });
    return { delta: expectedBalance(history).delta, unpriced };
};

const driveShares = (history: LedgerHistory, observe: (checkpoint: string, value: unknown) => void): void => {
    const grid = gridOf(history.account);
    const rates = rateTableOf(history);
    const values = accountRowValues(
        history.rows.map((one) => ({
            amount: major(one.minor, decimalsOf(one.currency)),
            amountUsd: one.usdMicro === null ? null : major(one.usdMicro, 6),
            currency: one.currency,
            dateKey: DAYS[one.day] ?? "",
            income: one.income,
        })),
        history.account,
        rates
    );
    const sum = values.reduce<number>((all, value) => all + (value ?? 0), 0);
    observe("sharesSum", Math.round(sum * 10 ** grid));
    observe(
        "unpriced",
        values.flatMap((value, index) => (value === null ? [index] : []))
    );
    const initial = major(history.initial, DECIMALS[history.account]);
    const balance = accountBalance(
        { currency: history.account, initialBalance: initial },
        toCells(history.rows.map(entryOf)),
        rates
    );
    observe("balanceDelta", Math.round((balance.total - initial) * 10 ** grid));
};

const SHARES_LAW = "the row shares add up to what the balance counted and are null exactly for unpriced rows";
const SHARES_AUTHORITY =
    "account-balance.ts:68 `Each row's signed share of accountBalance's total, or null when no rate prices it ... their shares add up to what the balance counted`.";

const sharesCalibration = (constructedName: string) => ({
    corrupt: (trace: readonly { checkpoint: string; value: unknown }[]) =>
        trace.map((one) =>
            one.checkpoint === "sharesSum" && typeof one.value === "number"
                ? { checkpoint: "sharesSum", value: one.value + 1 }
                : one
        ),
    history: { constructed: constructedName },
    law: SHARES_LAW,
    name: "shares a unit off",
});

const sharesCheck =
    (withNulls: boolean) =>
    (_plan: unknown, observations: readonly { checkpoint: string; value: unknown }[], expected: SharesExpected) =>
        failedWith(SHARES_LAW, observations) ??
        differs("sharesSum", SHARES_LAW, observed(observations, "sharesSum")[0], expected.delta) ??
        differs(
            "balanceDelta",
            "the balance counts what the shares add up to",
            observed(observations, "balanceDelta")[0],
            expected.delta
        ) ??
        (withNulls
            ? differs(
                  "unpriced",
                  "a row is unpriced when no USD value or no rate places it",
                  observed(observations, "unpriced")[0],
                  expected.unpriced
              )
            : undefined) ??
        pass;

const legacyHistory = (): LedgerHistory => ({
    account: "JPY",
    initial: 0,
    rates: { ...none(), JPY: [1_500_000, null, null] },
    rows: [row({ currency: "USD", minor: 1000, usdMicro: null })],
});

describe("account row shares", () => {
    oracleProperty<LedgerHistory, SharesExpected>({
        calibrations: [sharesCalibration("two euro rows sharing a yen cell")],
        check: sharesCheck(true),
        driver: (history, observe) => guarded(observe, () => driveShares(settled(history, false), observe)),
        histories: {
            arbitrary: ledgerHistories,
            constructed,
            fixedSeeds: [1],
            runs: 150,
            states: [...states],
        },
        id: "account-balance.row-shares",
        law: {
            authority: SHARES_AUTHORITY,
            limits: "Rows in a USD currency carry their own amount as the USD value.",
            statement: `For every account and ledger of rows with a USD value, ${SHARES_LAW}.`,
        },
        model: (history) => sharesModel(settled(history, false)),
        owns: ["src/account-balance.ts#accountRowValues"],
        reached: (history) => reachedStates(settled(history, false)),
    });
});

describe("account row shares with legacy USD rows", () => {
    oracleProperty<LedgerHistory, SharesExpected>({
        calibrations: [sharesCalibration("a yen account with a USD row without a USD value")],
        check: sharesCheck(false),
        driver: (history, observe) => guarded(observe, () => driveShares(settled(history, true), observe)),
        histories: {
            arbitrary: ledgerHistories,
            constructed: [
                {
                    build: legacyHistory,
                    enters: ["foreign-priced"] as const,
                    name: "a yen account with a USD row without a USD value",
                },
            ],
            fixedSeeds: [1],
            runs: 150,
            states: ["foreign-priced"],
        },
        id: "account-balance.row-shares.legacy-usd",
        law: {
            authority: SHARES_AUTHORITY,
            limits: "A USD row with no amountUsd is valued by its own amount, like any other dollar figure.",
            statement:
                "For every account and ledger that may hold USD rows with no USD value, the row shares add up to what the balance counted.",
        },
        model: (history) => sharesModel(settled(history, true)),
        reached: (history) => reachedStates(settled(history, true)).filter((state) => state === "foreign-priced"),
    });
});

interface ClearedHistory {
    rows: { share: number | null; uncleared: boolean }[];
    total: number;
}

describe("cleared balance", () => {
    const law = "the cleared balance is the total less the shares of the uncleared rows";
    oracleProperty<ClearedHistory, number>({
        calibrations: [
            {
                corrupt: (trace) =>
                    trace.map((one) => ({ checkpoint: one.checkpoint, value: Number(one.value) + 0.5 })),
                history: { constructed: "one uncleared share" },
                law,
                name: "half a unit off",
            },
        ],
        check: (_plan, observations, expected) =>
            failedWith(law, observations) ??
            differs("cleared", law, observed(observations, "cleared")[0], expected) ??
            pass,
        driver: (history, observe) =>
            guarded(observe, () => {
                const cleared = clearedBalance(
                    major(history.total, 2),
                    history.rows.map(({ uncleared }) => ({ uncleared })),
                    history.rows.map(({ share }) => (share === null ? null : major(share, 2)))
                );
                observe("cleared", Math.round(cleared * 100));
            }),
        histories: {
            arbitrary: fc.record({
                rows: fc.array(
                    fc.record({
                        share: fc.option(fc.integer({ max: 1_000_000, min: -1_000_000 }), { nil: null }),
                        uncleared: fc.boolean(),
                    }),
                    { maxLength: 8 }
                ),
                total: fc.integer({ max: 10_000_000, min: -10_000_000 }),
            }),
            constructed: [
                {
                    build: (): ClearedHistory => ({
                        rows: [
                            { share: 500, uncleared: true },
                            { share: null, uncleared: true },
                            { share: -200, uncleared: false },
                        ],
                        total: 1000,
                    }),
                    enters: ["mixed"] as const,
                    name: "one uncleared share",
                },
            ],
            fixedSeeds: [1],
            runs: 150,
            states: ["mixed"],
        },
        id: "account-balance.cleared",
        law: {
            authority:
                "account-balance.ts:91 `total minus each uncleared row's share ... Unpriced rows were never counted`.",
            limits: "Shares and totals are on the cent grid.",
            statement: `For every total, every row list and every list of shares with nulls for unpriced rows, ${law}, counting a null share as zero.`,
        },
        model: (history) =>
            history.total - history.rows.reduce((sum, one) => sum + (one.uncleared ? (one.share ?? 0) : 0), 0),
        owns: ["src/account-balance.ts#clearedBalance"],
        reached: (history) =>
            history.rows.some((one) => one.uncleared) && history.rows.some((one) => one.share === null)
                ? ["mixed"]
                : [],
    });
});
