import { decimalsFor, isUsdPegged, isUsdValued, USD_PEGGED_CODES } from "./currency";
import type { UsdPeggedCode } from "./currency";
import { utcDateString } from "./dates";
import { isTransactionRateNeeded, P2P_RATE_TYPES } from "./rates";
import { convertFromUsd } from "./round";
import { toScaledInt } from "./scaled-int";

/** A decimal as an integer count of `10^-scale`, read from the number's shortest round-trip string. */
export interface ExactDecimal {
    amount: bigint;
    scale: number;
}

export function exactDecimalOf(value: number): ExactDecimal {
    const { amount, scale } = toScaledInt(value);
    return { amount, scale: Number(scale) };
}

/** Adds `value` without the binary error a double accumulation collects at a half-cent tie. */
export function addExact(sum: ExactDecimal, value: number): ExactDecimal {
    const addend = exactDecimalOf(value);
    if (addend.scale > sum.scale) {
        return {
            amount: sum.amount * 10n ** BigInt(addend.scale - sum.scale) + addend.amount,
            scale: addend.scale,
        };
    }
    return {
        amount: sum.amount + addend.amount * 10n ** BigInt(sum.scale - addend.scale),
        scale: sum.scale,
    };
}

/** The double nearest to the exact decimal, whose shortest string reproduces the same digits. */
export function numberOfExact(sum: ExactDecimal): number {
    return Number(`${sum.amount}e-${sum.scale}`);
}

export interface Valuable {
    amount: number;
    /** Frozen at write; null when no rate was available then. */
    amountUsd: number | null;
    /** Null: written in the ledger's currency of that day, not necessarily today's, so only `amountUsd` values it. */
    currency: string | null;
    /** UTC `YYYY-MM-DD` of the day the money moved. */
    dateKey: string;
    exchangeRate?: number | null;
    exchangeRateType?: string | null;
}

/** USD→currency rates; `get` answers with the newest rate on or before `dateKey`. */
export interface RateTable {
    /**
     * Every pull wipe-replaces the table with a bounded window, so a day before this floor will never be valued.
     * A code with no floor at all is merely not valued yet.
     */
    earliest: (code: string) => string | null;
    get: (code: string, dateKey: string) => number | null;
    /** Quote units per one coin, newest row on or before `dateKey`. */
    p2p: (coin: UsdPeggedCode, quote: string, dateKey: string) => number | null;
}

function newestOnOrBefore(list: readonly { date: string; rate: number }[], dateKey: string): number | null {
    for (const entry of list) {
        if (entry.date <= dateKey) {
            return entry.rate;
        }
    }
    return null;
}

export function buildRateTable(
    rows: readonly { quote: string; date: string; rate: number }[],
    p2pRows: readonly { quote: string; date: string; rate: number; rateType: string }[] = []
): RateTable {
    const byCode = new Map<string, { date: string; rate: number }[]>();
    for (const row of rows) {
        const list = byCode.get(row.quote);
        if (list) {
            list.push({ date: row.date, rate: row.rate });
        } else {
            byCode.set(row.quote, [{ date: row.date, rate: row.rate }]);
        }
    }

    const coinByRateType = new Map<string, UsdPeggedCode>(
        USD_PEGGED_CODES.map((coin) => [P2P_RATE_TYPES[coin], coin] as const)
    );
    const p2pByPair = new Map<string, { date: string; rate: number }[]>();
    for (const row of p2pRows) {
        const coin = coinByRateType.get(row.rateType);
        if (coin === undefined) {
            continue;
        }
        const key = `${coin}|${row.quote}`;
        const list = p2pByPair.get(key);
        if (list) {
            list.push({ date: row.date, rate: row.rate });
        } else {
            p2pByPair.set(key, [{ date: row.date, rate: row.rate }]);
        }
    }

    for (const list of byCode.values()) {
        list.sort((a, b) => b.date.localeCompare(a.date));
    }
    for (const list of p2pByPair.values()) {
        list.sort((a, b) => b.date.localeCompare(a.date));
    }

    return {
        earliest(code) {
            const list = byCode.get(code);
            return list?.at(-1)?.date ?? null;
        },
        get(code, dateKey) {
            if (isUsdPegged(code)) {
                return 1;
            }
            const list = byCode.get(code);
            return list === undefined ? null : newestOnOrBefore(list, dateKey);
        },
        p2p(coin, quote, dateKey) {
            const list = p2pByPair.get(`${coin}|${quote}`);
            return list === undefined ? null : newestOnOrBefore(list, dateKey);
        },
    };
}

// The display currency returns untouched, never through USD, or a one-currency ledger drifts by a cent. Anything
// else converts its USD value at its own day's rate, P2P when a pegged row is quoted in the display currency. A null
// currency converts: the ledger's can change.
export function valueExactIn(row: Valuable, displayCurrency: string, rates: RateTable): number | null {
    if (row.currency === displayCurrency) {
        return row.amount;
    }
    const amountUsd = canonicalOf(row);
    if (amountUsd === null) {
        return null;
    }
    return convertUsdSum(amountUsd, row.dateKey, displayCurrency, rates, row.currency);
}

/** `toCells` and the native SQLite reads sum money in whole micro-units, so a row counts at that grain too. */
export const MICROS = 1_000_000;
const MICRO_SCALE = 6;

/** Read from the shortest decimal, so a value already at six places never moves; past it, halves round away from 0. */
export function microsOf(value: number): bigint {
    const { amount, scale } = exactDecimalOf(value);
    if (scale <= MICRO_SCALE) {
        return amount * 10n ** BigInt(MICRO_SCALE - scale);
    }
    const divisor = 10n ** BigInt(scale - MICRO_SCALE);
    const magnitude = ((amount < 0n ? -amount : amount) + divisor / 2n) / divisor;
    return amount < 0n ? -magnitude : magnitude;
}

export const numberOfMicros = (micros: bigint): number => numberOfExact({ amount: micros, scale: MICRO_SCALE });

function canonicalOf(row: Valuable): number | null {
    const usd = isUsdValued(row.currency) ? row.amount : row.amountUsd;
    return usd === null || !Number.isFinite(usd) ? usd : numberOfMicros(microsOf(usd));
}

/** {@link valueExactIn}, with face-value fallback except for pending custom rates. */
export function valueIn(row: Valuable, displayCurrency: string, rates: RateTable): number {
    if (row.currency === displayCurrency) {
        return row.amount;
    }
    if (isTransactionRateNeeded(row)) {
        return 0;
    }
    return valueExactIn(row, displayCurrency, rates) ?? row.amount;
}

export interface DirectedValuable extends Valuable {
    income?: boolean;
}

// Rows sharing a currency, UTC day and direction convert as one sum, like the Log's SQL cells, so totals match its
// header; per-row rounding drifts without bound. Each row gets its share as running differences, positionally.
export function valueRowsIn(rows: readonly DirectedValuable[], displayCurrency: string, rates: RateTable): number[] {
    const values: number[] = Array.from({ length: rows.length });
    const cells = new Map<string, { index: number; row: DirectedValuable }[]>();

    for (const [index, row] of rows.entries()) {
        // USD never rounds, so per row is already per cell; the other two cannot convert at all.
        if (displayCurrency === "USD" || row.currency === displayCurrency || canonicalOf(row) === null) {
            values[index] = valueIn(row, displayCurrency, rates);
            continue;
        }
        const key = `${row.currency}|${row.dateKey}|${row.income ?? false}`;
        const cell = cells.get(key);
        if (cell) {
            cell.push({ index, row });
        } else {
            cells.set(key, [{ index, row }]);
        }
    }

    // `convertUsdSum` rounds at the display currency's exponent, so the running difference must use the same one.
    const decimals = decimalsFor(displayCurrency);

    for (const members of cells.values()) {
        let runningUsd: ExactDecimal = { amount: 0n, scale: 0 };
        let assigned = 0n;
        for (const { index, row } of members) {
            // SAFETY: rows `canonicalOf` answered null for were partitioned out before this loop.
            runningUsd = addExact(runningUsd, canonicalOf(row) as number);
            const converted = convertUsdSum(
                numberOfExact(runningUsd),
                row.dateKey,
                displayCurrency,
                rates,
                row.currency
            );
            if (converted === null) {
                // One dateKey per cell, so no rate for it means no rate for any of them.
                for (const other of members) {
                    values[other.index] = other.row.amount;
                }
                break;
            }
            const convertedMinor = BigInt(Math.round(converted * 10 ** decimals));
            values[index] = numberOfExact({ amount: convertedMinor - assigned, scale: decimals });
            assigned = convertedMinor;
        }
    }

    return values;
}

export interface DatedValuable {
    amount: number;
    amountUsd: number | null;
    currency: string | null;
    date: Date;
    exchangeRate?: number | null;
    exchangeRateType?: string | null;
    income?: boolean;
}

export function valueDatedRowsIn(rows: readonly DatedValuable[], displayCurrency: string, rates: RateTable): number[] {
    return valueRowsIn(
        rows.map((row) => ({
            amount: row.amount,
            amountUsd: row.amountUsd,
            currency: row.currency,
            dateKey: utcDateString(row.date.getTime()),
            exchangeRate: row.exchangeRate,
            exchangeRateType: row.exchangeRateType,
            income: row.income,
        })),
        displayCurrency,
        rates
    );
}

export function sumValuedIn(rows: readonly DatedValuable[], displayCurrency: string, rates: RateTable): number {
    return valueDatedRowsIn(rows, displayCurrency, rates).reduce((total, value) => total + value, 0);
}

interface BudgetLimit {
    amount: number;
    amountUsd: number | null;
    currency: string | null;
}

// Both legs at the window's opening day: the target holds still while the window is spent, and it is subtracted
// from spending valued at recent days, which a limit in years-old money would make meaningless.
export function limitIn(row: BudgetLimit, windowStart: Date, displayCurrency: string, rates: RateTable): number {
    const dateKey = utcDateString(windowStart.getTime());
    return valueIn(
        {
            amount: row.amount,
            amountUsd: limitUsdOn(row, dateKey, rates),
            currency: row.currency,
            dateKey,
        },
        displayCurrency,
        rates
    );
}

/** The stored freeze is the fallback: a stale date still beats face value. */
function limitUsdOn(row: BudgetLimit, dateKey: string, rates: RateTable): number | null {
    if (row.currency === null || isUsdValued(row.currency)) {
        return row.amountUsd;
    }
    const rate = rates.get(row.currency, dateKey);
    // A stored rate is currency-per-USD, so USD is the amount divided by it.
    return rate === null || rate <= 0 ? row.amountUsd : row.amount / rate;
}

// Convert the sum once, never row by row: per-row rounding leaves a header and its subtotals cents apart. A pegged
// `from` uses its P2P quote when the table has one; its amountUsd is already the coin amount.
export function convertUsdSum(
    amountUsd: number,
    dateKey: string,
    displayCurrency: string,
    rates: RateTable,
    from?: string | null
): number | null {
    if (displayCurrency === "USD") {
        return amountUsd;
    }
    if (isUsdPegged(from)) {
        const p2pRate = rates.p2p(from, displayCurrency, dateKey);
        if (p2pRate !== null) {
            return convertFromUsd(amountUsd, p2pRate, displayCurrency);
        }
    }
    const rate = rates.get(displayCurrency, dateKey);
    return rate === null ? null : convertFromUsd(amountUsd, rate, displayCurrency);
}

export function isExact(row: Valuable, displayCurrency: string, rates: RateTable): boolean {
    return valueExactIn(row, displayCurrency, rates) !== null;
}
