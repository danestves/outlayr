import type { Allocation } from "@outlayr/money/split";
import { setPartAmount } from "@outlayr/money/split-draft";

import { readCurrencyAmount } from "./currency-amount";

/** A split part while its row is open: the settled amount, and the text someone typed over it. */
export interface PartRow {
    amount: number;
    categoryId: string | null;
    /** Null once the part shows its settled amount rather than a draft. */
    text: string | null;
}

export interface SettledParts {
    /** Parts whose text is still a draft or cannot be read; their old amount stands. */
    pending: number[];
    rows: PartRow[];
}

export const partsFromAllocations = (parts: readonly Allocation[]): PartRow[] =>
    parts.map(({ amount, categoryId }) => ({ amount, categoryId, text: null }));

export const allocationsOf = (rows: readonly PartRow[]): Allocation[] =>
    rows.map(({ amount, categoryId }) => ({ amount, categoryId }));

/**
 * Applies every text that reads as a figure, in row order, and names the rows still short of one. A settled row
 * loses its text, so the rebalanced amount shows; a pending row keeps the text someone typed.
 */
export function settleParts(
    rows: readonly PartRow[],
    total: number,
    code: string,
    decimals: number,
    locale: string
): SettledParts {
    let allocations = allocationsOf(rows);
    const pending: number[] = [];
    for (const [index, row] of rows.entries()) {
        if (row.text === null) {
            continue;
        }
        const read = readCurrencyAmount(row.text, code, locale);
        if (read === null || !read.publish) {
            pending.push(index);
            continue;
        }
        allocations = setPartAmount(total, allocations, index, read.amount ?? 0, decimals);
    }
    return {
        pending,
        rows: rows.map((row, index) => ({
            amount: allocations[index]?.amount ?? row.amount,
            categoryId: row.categoryId,
            text: pending.includes(index) ? row.text : null,
        })),
    };
}

/** A structural change keeps each row's text while its index shifts. */
export function withAllocations(rows: readonly PartRow[], allocations: readonly Allocation[]): PartRow[] {
    return allocations.map((allocation, index) => ({
        amount: allocation.amount,
        categoryId: allocation.categoryId,
        text: rows[index]?.text ?? null,
    }));
}
