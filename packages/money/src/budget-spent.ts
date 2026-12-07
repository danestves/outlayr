import type { Allocation } from "./split";

// A subcategory counts toward its parent's budget; a null `categoryId` is the overall budget.
export function contributesTo(row: ExpenseContribution, categoryId: string | null | undefined): boolean {
    if (categoryId == null) {
        return true;
    }
    return row.categoryId === categoryId || row.parentId === categoryId;
}

// The spent functions' bound is inclusive, so passing a window's own end counts a boundary-dated row in two windows.
export function lastMsBefore(end: Date): Date {
    return new Date(end.getTime() - 1);
}

/** Already filtered to non-deleted expenses dated on or before now. */
export interface ExpenseContribution {
    amount: number;
    categoryId: string | null;
    date: Date;
    /** Shared by the parts of one split; unset on an entry that isn't split. */
    entryId?: string;
    parentId: string | null;
    /** A split's first part holds the entry's whole valued amount; every other part holds 0. */
    whole?: number;
}

/** What a row counts toward a scope: the whole entry overall, its own part under a category. */
export function amountToward(row: ExpenseContribution, categoryId: string | null | undefined): number {
    if (categoryId == null) {
        return row.whole ?? row.amount;
    }
    return contributesTo(row, categoryId) ? row.amount : 0;
}

/** One per purchase with something in scope: two parts under one parent are a single purchase there. */
export function purchasesToward(
    rows: readonly ExpenseContribution[],
    categoryId: string | null | undefined
): { amount: number; date: Date }[] {
    const purchases = new Map<ExpenseContribution | string, { amount: number; date: Date }>();
    for (const row of rows) {
        const amount = amountToward(row, categoryId);
        if (amount !== 0) {
            const key = row.entryId ?? row;
            purchases.set(key, { amount: (purchases.get(key)?.amount ?? 0) + amount, date: row.date });
        }
    }
    return [...purchases.values()];
}

/** One contribution per allocation; only a split's first part carries the entry's whole amount. */
export function contributionsOf(
    entry: { amount: number; categoryId: string | null; date: Date; id: string },
    allocations: readonly Allocation[],
    parentOf: (categoryId: string | null) => string | null
): ExpenseContribution[] {
    const split = allocations.length > 1;
    return allocations.map(({ amount, categoryId }, index) => {
        const row: ExpenseContribution = {
            amount,
            categoryId,
            date: entry.date,
            parentId: parentOf(categoryId),
        };
        if (split) {
            row.entryId = entry.id;
            row.whole = index === 0 ? entry.amount : 0;
        }
        return row;
    });
}

/** Inclusive: `[start, now]`. */
export function spentForCategory(
    rows: readonly ExpenseContribution[],
    categoryId: string,
    start: Date,
    now: Date
): number {
    const startMs = start.getTime();
    const nowMs = now.getTime();
    let total = 0;
    for (const row of rows) {
        const t = row.date.getTime();
        if (t < startMs || t > nowMs) {
            continue;
        }
        if (contributesTo(row, categoryId)) {
            total += row.amount;
        }
    }
    return total;
}

export function spentForMain(rows: readonly ExpenseContribution[], start: Date, now: Date): number {
    const startMs = start.getTime();
    const nowMs = now.getTime();
    let total = 0;
    for (const row of rows) {
        const t = row.date.getTime();
        if (t >= startMs && t <= nowMs) {
            total += amountToward(row, null);
        }
    }
    return total;
}
