import { isUsdValued } from "./currency";
import { valueCell } from "./currency-totals";
import type { CurrencyCell } from "./currency-totals";
import { addExact, convertUsdSum, exactDecimalOf, numberOfExact, valueRowsIn } from "./valuation";
import type { RateTable } from "./valuation";

export interface AccountBalanceInput {
    currency: string;
    initialBalance: number;
}

export interface AccountCompositionEntry {
    /** Signed net at face value. */
    amount: number;
    currencyCode: string | null;
}

export interface AccountBalance {
    composition: AccountCompositionEntry[];
    exact: boolean;
    /** In the account's currency. */
    total: number;
}

// A USD cell's own face value is its canonical figure, so a legacy row without `amountUsd` still converts.
const canonicalUsdOf = (cell: CurrencyCell): number =>
    cell.currencyCode === "USD"
        ? numberOfExact(addExact(exactDecimalOf(cell.amountUsd), cell.unconvertedAmount))
        : cell.amountUsd;

export function cellIsExact(cell: CurrencyCell, currency: string, rates: RateTable): boolean {
    if (cell.currencyCode === currency) {
        return true;
    }
    if (cell.unconvertedCount > 0 && cell.currencyCode !== "USD") {
        return false;
    }
    return convertUsdSum(canonicalUsdOf(cell), cell.dateKey, currency, rates, cell.currencyCode) !== null;
}

/** What one cell adds to a balance in `currency`, shared by the balance and its chart so they agree. */
export function balanceCellValue(cell: CurrencyCell, currency: string, rates: RateTable): number {
    return cell.currencyCode === "USD" && currency !== "USD"
        ? (convertUsdSum(canonicalUsdOf(cell), cell.dateKey, currency, rates) ?? 0)
        : valueCell(cell, currency, rates);
}

export function accountBalance(
    account: AccountBalanceInput,
    cells: readonly CurrencyCell[],
    rates: RateTable
): AccountBalance {
    let total = account.initialBalance;
    let exact = true;
    const composition = new Map<string | null, number>();

    for (const cell of cells) {
        const sign = cell.income ? 1 : -1;
        total += sign * balanceCellValue(cell, account.currency, rates);
        if (!cellIsExact(cell, account.currency, rates)) {
            exact = false;
        }
        composition.set(cell.currencyCode, (composition.get(cell.currencyCode) ?? 0) + sign * cell.amount);
    }

    return {
        composition: [...composition.entries()].map(([currencyCode, amount]) => ({
            amount,
            currencyCode,
        })),
        exact,
        total,
    };
}

export interface BalanceRowInput {
    amount: number;
    amountUsd: number | null;
    currency: string | null;
    /** UTC `YYYY-MM-DD` of the day the money moved. */
    dateKey: string;
    income: boolean;
}

/**
 * Each row's signed share of {@link accountBalance}'s total, or null when no rate prices it. Rows sharing a
 * currency, day and direction are valued as one cell, so their shares add up to what the balance counted.
 */
export function accountRowValues(
    rows: readonly BalanceRowInput[],
    currency: string,
    rates: RateTable
): (number | null)[] {
    const values = valueRowsIn(rows, currency, rates);
    return rows.map((row, index) => {
        if (row.currency !== currency) {
            const amountUsd = isUsdValued(row.currency) ? row.amount : row.amountUsd;
            if (amountUsd === null || (!isUsdValued(currency) && rates.get(currency, row.dateKey) === null)) {
                return null;
            }
        }
        const value = values[index] ?? 0;
        return row.income ? value : -value;
    });
}

/**
 * The balance a bank would report: {@link accountBalance}'s total minus each uncleared row's share from
 * {@link accountRowValues}, so it moves exactly with the ledger balance. Unpriced rows were never counted.
 */
export function clearedBalance(
    total: number,
    rows: readonly { uncleared: boolean }[],
    values: readonly (number | null)[]
): number {
    let cleared = total;
    for (const [index, row] of rows.entries()) {
        if (row.uncleared) {
            cleared -= values[index] ?? 0;
        }
    }
    return cleared;
}
