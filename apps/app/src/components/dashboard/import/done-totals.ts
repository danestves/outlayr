import { balanceCheckable } from "@/lib/import-file";

export interface SavedRow {
    amount: number;
    categoryId: string | null;
    currency: string;
    income: boolean;
}

export interface CategoryTotal {
    amount: number;
    count: number;
    id: string | null;
    /** The category's part of that currency's spending, between 0 and 1. */
    share: number;
}

export interface CurrencyTotals {
    categories: readonly CategoryTotal[];
    currency: string;
    in: number;
    inCount: number;
    net: number;
    out: number;
    outCount: number;
}

/**
 * Done's balance line compares one amount in the account's currency. A repaired row that landed is in the
 * saved rows, not the pending ones, so both count.
 */
export function balanceCheckOf(
    saved: readonly { currency: string | null }[],
    repaired: readonly { currency: string | null }[],
    currency: string
) {
    return balanceCheckable([...saved, ...repaired], currency);
}

/** Done reads its figures from the rows the import saved, so two currencies never add up as one. */
export function totalsByCurrency(rows: readonly SavedRow[]): readonly CurrencyTotals[] {
    const byCurrency = new Map<string, SavedRow[]>();
    for (const row of rows) {
        const held = byCurrency.get(row.currency) ?? [];
        held.push(row);
        byCurrency.set(row.currency, held);
    }
    return [...byCurrency.entries()]
        .toSorted(([left], [right]) => left.localeCompare(right))
        .map(([currency, held]) => {
            const income = held.filter((row) => row.income);
            const expense = held.filter((row) => !row.income);
            const out = expense.reduce((sum, row) => sum + row.amount, 0);
            const groups = new Map<string | null, { amount: number; count: number }>();
            for (const row of expense) {
                const group = groups.get(row.categoryId) ?? { amount: 0, count: 0 };
                groups.set(row.categoryId, { amount: group.amount + row.amount, count: group.count + 1 });
            }
            const categories = [...groups.entries()]
                .map(([id, group]) => ({
                    ...group,
                    id,
                    share: out > 0 ? group.amount / out : 0,
                }))
                .toSorted(
                    (left, right) => Number(left.id === null) - Number(right.id === null) || right.amount - left.amount
                );
            return {
                categories,
                currency,
                in: income.reduce((sum, row) => sum + row.amount, 0),
                inCount: income.length,
                net: income.reduce((sum, row) => sum + row.amount, 0) - out,
                out,
                outCount: expense.length,
            };
        });
}
