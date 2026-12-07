import { valueCell } from "@outlayr/money/currency-totals";
import { allocationsFor } from "@outlayr/money/split";
import { and, asc, eq, isNull } from "drizzle-orm";
import { useMemo } from "react";

import type { Database } from "@/db/client";
import { categories, transactionSplits, transactions } from "@/db/schema";

import type { Category, CategoryWithChildren } from "./categories-core";
import { categoryCellQuery, toCurrencyCell } from "./cell-query";
import { useLiveQuery } from "./live-query";
import { useParts } from "./splits";
import { useValuation } from "./use-valuation";

export interface CategoryMetaRow {
    color: string | null;
    emoji: string | null;
    icon: string | null;
    name: string | null;
    parentId: string | null;
    preset: string | null;
}

// Never join these onto a transaction or budget query: `useLiveQuery` listens to one table, so a joined `parentId`
// goes stale and `contributesTo` credits spend to the old parent's budget while the legend updates.
export function useCategoryMeta(db: Database): Map<string, CategoryMetaRow> {
    const rows = useLiveQuery(categories, () =>
        db
            .select({
                color: categories.color,
                emoji: categories.emoji,
                icon: categories.icon,
                id: categories.id,
                name: categories.name,
                parentId: categories.parentId,
                preset: categories.preset,
            })
            .from(categories)
            .where(isNull(categories.deletedAt))
    );
    return useMemo(() => {
        const byId = new Map<string, CategoryMetaRow>();
        for (const row of rows) {
            byId.set(row.id, {
                color: row.color,
                emoji: row.emoji,
                icon: row.icon,
                name: row.name,
                parentId: row.parentId,
                preset: row.preset,
            });
        }
        return byId;
    }, [rows]);
}

// All-time and unfiltered by date, like Swift's `Category.allTransactions`. Each entry is the category's own spend;
// the caller composes a parent's rolled-up figure.
export function useCategoryTotals(db: Database): Map<string, number> {
    // Grouped in SQL, since reducing every transaction in JS each re-run is too slow. Currency and day stay in the
    // grouping because each part converts at its own day's rate.
    const rows = useLiveQuery([transactions, transactionSplits], () => categoryCellQuery(db));
    const categoryMeta = useCategoryMeta(db);
    const parts = useParts(db, categoryMeta);
    const { displayCurrency, rates } = useValuation(db);
    const totals = new Map<string, number>();
    for (const row of rows) {
        const cell = toCurrencyCell(row);
        const whole = { amount: valueCell(cell, displayCurrency, rates), categoryId: row.categoryId };
        for (const part of allocationsFor(whole, row.splitId === null ? [] : (parts.get(row.splitId) ?? []))) {
            if (part.categoryId === null) {
                continue;
            }
            totals.set(part.categoryId, (totals.get(part.categoryId) ?? 0) + part.amount);
        }
    }
    return totals;
}

export function useCategoriesByNamespace(db: Database, income: boolean): CategoryWithChildren[] {
    // SAFETY: the table argument pins the row type.
    const rows = useLiveQuery(
        categories,
        () =>
            db
                .select()
                .from(categories)
                .where(and(eq(categories.income, income), isNull(categories.deletedAt)))
                .orderBy(asc(categories.sortOrder)),
        [income]
    ) as Category[];
    // Stable identities: the picker's rows are `memo`'d, so fresh parents re-render every keystroke.
    const parents = rows.filter((row) => row.parentId == null);
    const childrenByParent = new Map<string, Category[]>();
    for (const row of rows) {
        if (row.parentId != null) {
            const bucket = childrenByParent.get(row.parentId) ?? [];
            bucket.push(row);
            childrenByParent.set(row.parentId, bucket);
        }
    }
    return parents.map((parent) => ({
        ...parent,
        children: childrenByParent.get(parent.id) ?? [],
    }));
}
