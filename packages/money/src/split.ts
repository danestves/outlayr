// An entry with fewer than two explicit allocations has one implicit allocation: its whole amount to its own
// `categoryId`. Totals by category read allocations; all else (day subtotals, counts, lookups) reads the entry.

import { roundMoney } from "@outlayr/money/round";

import { valueDatedRowsIn } from "./valuation";
import type { DatedValuable, RateTable } from "./valuation";

export interface Allocation {
    /** Unsigned: direction comes from `income`. */
    amount: number;
    categoryId: string | null;
}

export interface StoredPart extends Allocation {
    deletedAt?: number | null;
    transactionId: string;
}

export type PartsByEntry = ReadonlyMap<string, readonly Allocation[]>;

interface SplittableRow extends Allocation {
    amountUsd?: number | null;
}

export function partsByEntry(parts: readonly StoredPart[]): PartsByEntry {
    // The backend targets ES2023, which has no `Map.groupBy`.
    const grouped = new Map<string, Allocation[]>();
    for (const { amount, categoryId, deletedAt = null, transactionId } of parts) {
        if (deletedAt === null) {
            const entry = grouped.get(transactionId) ?? [];
            entry.push({ amount, categoryId });
            grouped.set(transactionId, entry);
        }
    }
    return grouped;
}

// A bank or assistant edit can move the amount without its parts, so they weigh the amount instead of replacing it.
export function allocationsFor(entry: Allocation, explicit: readonly Allocation[]): Allocation[] {
    const sum = explicit.reduce((all, one) => all + one.amount, 0);
    if (explicit.length < 2 || sum <= 0) {
        return [{ amount: entry.amount, categoryId: entry.categoryId }];
    }
    return explicit.map(({ amount, categoryId }) => ({
        amount: sum === entry.amount ? amount : (entry.amount * amount) / sum,
        categoryId,
    }));
}

/** One row per part, all with the entry's id, so never for counts, keys or lookups by entry. */
export function rowsByPart<Row extends SplittableRow>(
    rows: readonly Row[],
    parts: PartsByEntry,
    idOf: (row: Row) => string
): Row[] {
    return rows.flatMap((row) => {
        const explicit = parts.get(idOf(row));
        if (explicit === undefined) {
            return [row];
        }
        const { amountUsd = null } = row;
        const dollars = amountUsd === null ? [] : allocationsFor({ ...row, amount: amountUsd }, explicit);
        return allocationsFor(row, explicit).map((part, index) => ({
            ...row,
            ...part,
            amountUsd: dollars[index]?.amount ?? null,
        }));
    });
}

/** One row per part, `amount` now valued. The entry is valued whole: converting each part can move its total. */
export function valuedByPart<Row extends DatedValuable & Allocation & { id: string }>(
    rows: readonly Row[],
    parts: PartsByEntry,
    displayCurrency: string,
    rates: RateTable
): Row[] {
    const values = valueDatedRowsIn(rows, displayCurrency, rates);
    return rowsByPart(
        rows.map((row, index) => ({ ...row, amount: values[index] ?? 0 })),
        parts,
        (row) => row.id
    );
}

/** One row per entry that has something in scope, holding only that much of it. */
export function rowsWithin<Row extends SplittableRow>(
    rows: readonly Row[],
    parts: PartsByEntry,
    idOf: (row: Row) => string,
    inScope: (categoryId: string | null) => boolean
): Row[] {
    return rows.flatMap((row) => {
        const [first, ...rest] = rowsByPart([row], parts, idOf).filter(({ categoryId }) => inScope(categoryId));
        if (first === undefined || rest.length === 0) {
            return first ?? [];
        }
        const amount = rest.reduce((sum, part) => sum + part.amount, first.amount);
        const { amountUsd: dollars = null } = first;
        const amountUsd = dollars === null ? null : rest.reduce((sum, part) => sum + (part.amountUsd ?? 0), dollars);
        return { ...first, amount, amountUsd };
    });
}

// Signed: positive is under-allocated, negative over.
export function unallocated(total: number, allocations: readonly Allocation[], decimals: number): number {
    return roundMoney(total - allocations.reduce((sum, one) => sum + one.amount, 0), decimals);
}

export function isBalanced(total: number, allocations: readonly Allocation[], decimals: number): boolean {
    return allocations.length > 0 && unallocated(total, allocations, decimals) === 0;
}

// The last other allocation absorbs the difference because it is the furthest from where the user is typing.
export function rebalance(
    total: number,
    allocations: readonly Allocation[],
    index: number,
    amount: number,
    decimals: number
): Allocation[] {
    if (index < 0 || index >= allocations.length) {
        return allocations.map((allocation) => ({ ...allocation }));
    }
    const typed = allocations.map((one, at) =>
        at === index ? { ...one, amount: roundMoney(Math.max(0, amount), decimals) } : { ...one }
    );
    const absorber = typed.length - 1 === index ? typed.length - 2 : typed.length - 1;
    const others = typed.reduce((sum, one, at) => (at === absorber ? sum : sum + one.amount), 0);
    return typed.map((one, at) => (at === absorber ? { ...one, amount: roundMoney(total - others, decimals) } : one));
}
