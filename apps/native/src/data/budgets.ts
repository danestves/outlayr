import { useAtomMount } from "@effect/atom-react/Hooks";
import { categoryBudgetFigures, overallBudgetFigures } from "@outlayr/money/budget-figures";
import { carryWindows } from "@outlayr/money/budget-rollover";
import { contributionsOf } from "@outlayr/money/budget-spent";
import type { ExpenseContribution } from "@outlayr/money/budget-spent";
import {
    advanceBudgetWindow,
    healSkippedMidnightStart,
    periodsBackTo,
    shiftWindow,
    windowEndMs,
} from "@outlayr/money/budget-window";
import type { BudgetWindow } from "@outlayr/money/budget-window";
import { utcDateString } from "@outlayr/money/dates";
import { allocationsFor } from "@outlayr/money/split";
import type { PartsByEntry } from "@outlayr/money/split";
import { sumValuedIn, valueDatedRowsIn } from "@outlayr/money/valuation";
import type { DatedValuable, RateTable } from "@outlayr/money/valuation";
import { and, asc, desc, eq, getTableColumns, gte, inArray, isNull, lte, or } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import { getCalendars } from "expo-localization";
import { useMemo } from "react";

import type { Database } from "@/db/client";
import { budgets, mainBudget, transactionSplits, transactions, transfers } from "@/db/schema";
import { buildBurndown } from "@/domain/budget-burndown";
import type { Burndown } from "@/domain/budget-burndown";
import { translateNow } from "@/i18n/runtime";
import { overBudgetMomentKey, useSeenOverBudgetMoments } from "@/lib/over-budget-moment";
import { appRuntime } from "@/lib/runtime";

import { useMeta } from "./app-meta";
import { expenseContributionQuery } from "./budget-spent";
import { budgetsRepo } from "./budgets-core";
import { useCategoryMeta } from "./categories";
import { useLiveQuery } from "./live-query";
import { useParts } from "./splits";
import { categoryScopedRows, partInScope } from "./splits-core";
import { useDecoratedRows } from "./transactions";
import type { TransactionWithCategory } from "./transactions";
import { lentInTransfers, unsentInOutbox } from "./transactions-core";
import { usePendingDeletes } from "./use-deferred-delete";
import { useValuation } from "./use-valuation";

export { type BudgetSeverity, compareBudgetSeverity } from "@/domain/budget-severity";

export type Budget = typeof budgets.$inferSelect;

interface StartAdvance {
    readonly id: string;
    readonly kind: "budget" | "main";
    readonly startMs: number;
}

const startAdvancesAtom = Atom.family((db: Database) =>
    Atom.family((advances: readonly StartAdvance[]) =>
        appRuntime
            .atom(
                Effect.all(
                    advances.map(({ id, kind, startMs }) =>
                        kind === "main"
                            ? budgetsRepo.advanceMainStart(db, id, new Date(startMs))
                            : budgetsRepo.advanceBudgetStart(db, id, new Date(startMs))
                    ),
                    { concurrency: "unbounded", discard: true }
                ).pipe(
                    Effect.catchTags({ BudgetsError: (error) => Effect.logWarning(error.message, error.cause) }),
                    Effect.uninterruptible
                )
            )
            .pipe(Atom.withLabel("budgets:advance-starts"))
    )
);

function pendingAdvances(
    kind: StartAdvance["kind"],
    rows: readonly Pick<Budget, "dateCreated" | "id" | "startDate" | "type">[],
    now: Date,
    healDrift: boolean
): StartAdvance[] {
    const advances: StartAdvance[] = [];
    for (const row of rows) {
        if (!row.startDate) {
            continue;
        }
        const anchor = healDrift ? healSkippedMidnightStart(row.startDate, row.type, row.dateCreated) : row.startDate;
        const { start } = advanceBudgetWindow(anchor, row.type, now);
        if (start.getTime() !== row.startDate.getTime()) {
            advances.push({ id: row.id, kind, startMs: start.getTime() });
        }
    }
    return advances;
}

// The heal reads this device's clock times, which only mark ledger midnights while the ledger keeps its zone.
function useHealsDrift(db: Database): boolean {
    return useMeta(db, "timeZone") === getCalendars()[0]?.timeZone;
}

export interface CategoryBudgetView {
    amount: number;
    anchor: Date;
    /** Signed: unspent allowance inherited, or an overspend still being paid off. */
    carry: number;
    categoryId: string | null;
    color: string;
    currency: string | null;
    customName: string | null;
    emoji: string | null;
    icon: string | null;
    id: string;
    leftover: number;
    limit: number;
    name: string;
    overBudget: boolean;
    rollover: boolean;
    spent: number;
    type: number;
    window: BudgetWindow;
}

export interface MainBudgetView {
    amount: number;
    anchor: Date;
    carry: number;
    currency: string | null;
    customName: string | null;
    id: string;
    leftover: number;
    limit: number;
    name: string;
    overBudget: boolean;
    periodsBack: number;
    rollover: boolean;
    spent: number;
    type: number;
    window: BudgetWindow;
}

export function earliestDate(rows: readonly { date: Date }[]): Date | null {
    let earliest: Date | null = null;
    for (const row of rows) {
        if (earliest === null || row.date.getTime() < earliest.getTime()) {
            earliest = row.date;
        }
    }
    return earliest;
}

export function expenseContributionsFrom(
    rows: readonly (DatedValuable & { categoryId: string | null; id: string })[],
    parts: PartsByEntry,
    categoryMeta: ReadonlyMap<string, { parentId: string | null }>,
    displayCurrency: string,
    rates: RateTable
): ExpenseContribution[] {
    const values = valueDatedRowsIn(rows, displayCurrency, rates);
    return rows.flatMap((row, index) => {
        const whole = { amount: values[index] ?? 0, categoryId: row.categoryId, date: row.date, id: row.id };
        return contributionsOf(whole, allocationsFor(whole, parts.get(row.id) ?? []), (categoryId) =>
            categoryId ? (categoryMeta.get(categoryId)?.parentId ?? null) : null
        );
    });
}

// `useLiveQuery` registers a listener per call: call this once per screen and thread the result down, or one insert
// re-runs the same full scan N times.
export function useExpenseContributions(
    db: Database,
    nowMs: number,
    sinceMs: number | null = null
): ExpenseContribution[] {
    const pending = usePendingDeletes();
    const categoryMeta = useCategoryMeta(db);
    const parts = useParts(db, categoryMeta);
    const data = useLiveQuery(
        transactions,
        () => expenseContributionQuery(db, new Date(nowMs), sinceMs === null ? null : new Date(sinceMs), pending),
        [nowMs, sinceMs, pending],
        nowMs
    );

    const valuation = useValuation(db);

    return expenseContributionsFrom(data, parts, categoryMeta, valuation.displayCurrency, valuation.rates);
}

// Null means no budget is set, never "not read yet": the read runs in render. Only the current window is written
// back: browsing a closed one must not move the anchor the budget runs on.
export function useMainBudget(
    db: Database,
    nowMs: number,
    contributions: readonly ExpenseContribution[],
    periodOffset = 0
): MainBudgetView | null {
    const data = useLiveQuery(mainBudget, () =>
        db.select().from(mainBudget).where(isNull(mainBudget.deletedAt)).limit(1)
    );
    const row = data[0] ?? null;
    const { displayCurrency, rates } = useValuation(db);

    const healsDrift = useHealsDrift(db);
    useAtomMount(startAdvancesAtom(db)(pendingAdvances("main", row ? [row] : [], new Date(nowMs), healsDrift)));

    if (!row) {
        return null;
    }
    const now = new Date(nowMs);
    const current = advanceBudgetWindow(row.startDate ?? now, row.type, now);
    const figures = overallBudgetFigures(row, contributions, { displayCurrency, now, periodOffset, rates });
    return {
        ...figures,
        anchor: row.startDate ?? figures.window.start,
        currency: row.currency,
        customName: row.name?.trim() ? row.name.trim() : null,
        id: row.id,
        name: row.name?.trim() ? row.name.trim() : translateNow("budgets.scope.everything"),
        periodsBack: periodsBackTo(current.start, row.type, earliestDate(contributions)),
        rollover: row.rollover,
        type: row.type,
    };
}

export function useBurndown(
    contributions: readonly ExpenseContribution[],
    nowMs: number,
    budget: { amount: number; window: BudgetWindow } | null,
    categoryId: string | null = null
): Burndown | null {
    return useMemo(() => {
        if (!budget) {
            return null;
        }
        return buildBurndown(contributions, {
            categoryId,
            limit: budget.amount,
            now: new Date(nowMs),
            window: budget.window,
        });
    }, [contributions, budget, nowMs, categoryId]);
}

export function useBurndowns(
    contributions: readonly ExpenseContribution[],
    nowMs: number,
    budgetList: readonly CategoryBudgetView[]
): Map<string, Burndown> {
    return useMemo(() => {
        const now = new Date(nowMs);
        const series = new Map<string, Burndown>();
        for (const budget of budgetList) {
            series.set(
                budget.id,
                buildBurndown(contributions, {
                    categoryId: budget.categoryId,
                    limit: budget.amount,
                    now,
                    window: budget.window,
                })
            );
        }
        return series;
    }, [contributions, budgetList, nowMs]);
}

export function useCategoryBudgetCount(db: Database): number {
    return useLiveQuery(budgets, () => db.select({ id: budgets.id }).from(budgets).where(isNull(budgets.deletedAt)))
        .length;
}

/** Reads no row before {@link overBudgetReadStart}. */
export function usePerCategoryBudgets(
    db: Database,
    nowMs: number,
    contributions: readonly ExpenseContribution[]
): CategoryBudgetView[] {
    const rows = useLiveQuery(budgets, () =>
        db
            .select(getTableColumns(budgets))
            .from(budgets)
            .where(isNull(budgets.deletedAt))
            .orderBy(asc(budgets.dateCreated))
    );
    const categoryMeta = useCategoryMeta(db);
    const { displayCurrency, rates } = useValuation(db);

    const healsDrift = useHealsDrift(db);
    useAtomMount(startAdvancesAtom(db)(pendingAdvances("budget", rows, new Date(nowMs), healsDrift)));

    const now = new Date(nowMs);
    return rows.map((row) => {
        const figures = categoryBudgetFigures(row, contributions, { displayCurrency, now, rates });
        const meta = row.categoryId ? categoryMeta.get(row.categoryId) : undefined;
        return {
            ...figures,
            anchor: row.startDate ?? figures.window.start,
            categoryId: row.categoryId,
            color: meta?.color ?? "#767676",
            currency: row.currency,
            customName: row.name?.trim() ? row.name.trim() : null,
            emoji: meta?.emoji ?? null,
            icon: meta?.icon ?? null,
            id: row.id,
            name: row.name?.trim() ? row.name.trim() : (meta?.name ?? "Budget"),
            rollover: row.rollover,
            type: row.type,
        };
    });
}

// Moved back to its UTC midnight: valuation converts a currency's rows a UTC day at a time, and a row's value depends
// on that day's earlier rows.
export function overBudgetReadStart(rows: readonly Budget[], now: Date): number | null {
    let earliest: number | null = null;
    for (const row of rows) {
        if (!row.categoryId) {
            continue;
        }
        const from = budgetReadStart(row, now);
        earliest = earliest === null ? from : Math.min(earliest, from);
    }
    return earliest === null ? null : Date.parse(utcDateString(earliest));
}

/** The current window's start, or the oldest window a rollover carries from. */
function budgetReadStart(row: Pick<Budget, "dateCreated" | "rollover" | "startDate" | "type">, now: Date): number {
    const window = advanceBudgetWindow(row.startDate ?? now, row.type, now);
    const carried = row.rollover
        ? carryWindows({ anchor: row.dateCreated ?? window.start, current: window, type: row.type }).windows.at(-1)
        : undefined;
    return (carried ?? window).start.getTime();
}

/** The overall budget with only the expenses its current window and carry read, for screens that show just that. */
export function useCurrentMainBudget(db: Database, nowMs: number, enabled = true): MainBudgetView | null {
    const rows = useLiveQuery(mainBudget, () =>
        db.select().from(mainBudget).where(isNull(mainBudget.deletedAt)).limit(1)
    );
    const [row] = rows;
    const sinceMs = row && enabled ? Date.parse(utcDateString(budgetReadStart(row, new Date(nowMs)))) : nowMs + 1;
    const contributions = useExpenseContributions(db, nowMs, sinceMs);
    return useMainBudget(db, nowMs, contributions);
}

export function useOverBudgetCount(db: Database, nowMs: number): number {
    const seen = useSeenOverBudgetMoments();
    const rows = useLiveQuery(budgets, () =>
        db.select(getTableColumns(budgets)).from(budgets).where(isNull(budgets.deletedAt))
    );
    const sinceMs = overBudgetReadStart(rows, new Date(nowMs)) ?? nowMs + 1;
    const contributions = useExpenseContributions(db, nowMs, sinceMs);
    const perCategory = usePerCategoryBudgets(db, nowMs, contributions);
    if (seen === null) {
        return 0;
    }
    return perCategory.filter(
        (budget) => budget.overBudget && !seen.includes(overBudgetMomentKey(budget.id, budget.window.start))
    ).length;
}

export interface CategoryBudgetDetail {
    budget: CategoryBudgetView | null;
    contributions: readonly ExpenseContribution[];
    periodsBack: number;
    transactions: TransactionWithCategory[];
}

export function useCategoryBudget(db: Database, id: string, nowMs: number, periodOffset = 0): CategoryBudgetDetail {
    const data = useLiveQuery(
        budgets,
        () =>
            db
                .select(getTableColumns(budgets))
                .from(budgets)
                .where(and(eq(budgets.id, id), isNull(budgets.deletedAt)))
                .limit(1),
        [id]
    );
    const row = data[0] ?? null;
    const categoryMeta = useCategoryMeta(db);
    const { displayCurrency, rates } = useValuation(db);

    const windows = viewedWindows(row, nowMs, periodOffset);

    const healsDrift = useHealsDrift(db);
    useAtomMount(startAdvancesAtom(db)(pendingAdvances("budget", row ? [row] : [], new Date(nowMs), healsDrift)));

    const { current, window, windowEnd } = windows;
    const windowTransactions = useBudgetContributions(
        db,
        row?.categoryId ?? null,
        window ? window.start : null,
        windowEnd
    );

    const earliest = useEarliestContribution(db, row?.categoryId ?? null);
    // The same read the list uses, so the list and its detail can't disagree on what a window inherited.
    const contributions = useExpenseContributions(db, nowMs);

    let budget: CategoryBudgetView | null = null;
    if (row && window) {
        const figures = categoryBudgetFigures(row, contributions, {
            displayCurrency,
            now: new Date(nowMs),
            periodOffset,
            rates,
            spent: sumValuedIn(windowTransactions, displayCurrency, rates),
        });
        const meta = row.categoryId ? categoryMeta.get(row.categoryId) : undefined;
        budget = {
            ...figures,
            anchor: row.startDate ?? figures.window.start,
            categoryId: row.categoryId,
            color: meta?.color ?? "#767676",
            currency: row.currency,
            customName: row.name?.trim() ? row.name.trim() : null,
            emoji: meta?.emoji ?? null,
            icon: meta?.icon ?? null,
            id: row.id,
            name: row.name?.trim() ? row.name.trim() : (meta?.name ?? "Budget"),
            rollover: row.rollover,
            type: row.type,
        };
    }

    const periodsBack = current && row ? periodsBackTo(current.start, row.type, earliest) : 0;

    return { budget, contributions, periodsBack, transactions: windowTransactions };
}

function viewedWindows(row: Budget | null, nowMs: number, periodOffset: number) {
    const now = new Date(nowMs);
    const current = row ? advanceBudgetWindow(row.startDate ?? now, row.type, now) : null;
    const window = current && row ? shiftWindow(current.start, row.type, periodOffset) : null;
    return { current, window, windowEnd: window ? windowEndMs(window, nowMs) : nowMs };
}

// A sorted fetch's first row, not `min()`: the aggregate comes back as a raw column the driver doesn't map to a Date.
function useEarliestContribution(db: Database, categoryId: string | null): Date | null {
    const categoryMeta = useCategoryMeta(db);

    const contributingIds = contributingCategoryIds(categoryId, categoryMeta);
    const contributingKey = contributingIds?.join(",") ?? "";

    const rows = useLiveQuery(
        [transactions, transactionSplits],
        () =>
            db
                .select({ date: transactions.date })
                .from(transactions)
                .where(
                    and(
                        eq(transactions.income, false),
                        isNull(transactions.deletedAt),
                        contributingIds
                            ? or(inArray(transactions.categoryId, contributingIds), partInScope(db, contributingIds))
                            : undefined
                    )
                )
                .orderBy(asc(transactions.date))
                .limit(1),
        [contributingKey]
    );

    return rows[0]?.date ?? null;
}

function contributingCategoryIds(
    categoryId: string | null,
    categoryMeta: ReadonlyMap<string, { parentId: string | null }>
): string[] | null {
    if (!categoryId) {
        return null;
    }
    const ids = [categoryId];
    for (const [id, meta] of categoryMeta) {
        if (meta.parentId === categoryId) {
            ids.push(id);
        }
    }
    return ids;
}

// Children are resolved in JS and matched with `inArray`, not joined: a join on `categories.parentId` makes the row
// set depend on a table the subscription doesn't watch, so re-parenting a subcategory silently goes stale.
export function useBudgetContributions(
    db: Database,
    categoryId: string | null,
    start: Date | null,
    endMs: number
): TransactionWithCategory[] {
    const startMs = start ? start.getTime() : endMs + 1;
    const categoryMeta = useCategoryMeta(db);

    const contributingIds = contributingCategoryIds(categoryId, categoryMeta);

    const contributingKey = contributingIds?.join(",") ?? "";

    const parts = useParts(db, categoryMeta);

    const data = useLiveQuery(
        [transactions, transactionSplits, transfers],
        () =>
            db
                .select({
                    ...getTableColumns(transactions),
                    lent: lentInTransfers(transactions.id),
                    unsent: unsentInOutbox("transactions", transactions.id),
                })
                .from(transactions)
                .where(
                    and(
                        eq(transactions.income, false),
                        isNull(transactions.deletedAt),
                        gte(transactions.date, new Date(startMs)),
                        lte(transactions.date, new Date(endMs)),
                        contributingIds
                            ? or(inArray(transactions.categoryId, contributingIds), partInScope(db, contributingIds))
                            : undefined
                    )
                )
                .orderBy(desc(transactions.date), asc(transactions.feeForId)),
        [contributingKey, startMs, endMs]
    );

    return useDecoratedRows(db, contributingIds ? categoryScopedRows(data, parts, contributingIds) : data);
}
