import { freeLimitUsage } from "@outlayr/money/free-limits";

import type { LedgerBooks } from "@/lib/ledger-books";

type UsageBooks = Pick<LedgerBooks, "accounts" | "budgets" | "savingsGoals">;

export interface CaptureBucket {
    readonly capacity: number;
    readonly value: number;
}

export function planUsage({ accounts, budgets, savingsGoals }: UsageBooks) {
    const live = accounts.filter((account) => account.deletedAt === null);
    // Archived accounts still hold a slot, so the plan page counts the same rows the server refuses.
    const usage = freeLimitUsage(live);
    const openIds = new Set(
        live.filter((account) => (account.archivedAt ?? null) === null).map((account) => account.localId)
    );
    return {
        accounts: usage.accounts,
        budgets: budgets.filter((budget) => budget.deletedAt === null && budget.categoryId !== null).length,
        currencies: usage.currencies,
        installmentApps: usage.installmentApps,
        payoffPlans: savingsGoals.filter(
            (goal) => goal.deletedAt === null && goal.targetAmount === 0 && openIds.has(goal.accountId)
        ).length,
    };
}

export type PlanUsage = ReturnType<typeof planUsage>;

/** The table's counts plus whether the visit was refused a capture, which only the limits answer knows. */
export function planCounts(books: UsageBooks, limits: { captures: CaptureBucket; pro: boolean } | null | undefined) {
    const captures =
        limits && !limits.pro ? Math.max(0, Math.round(limits.captures.capacity - limits.captures.value)) : null;
    return { ...planUsage(books), captures };
}

export type PlanCounts = ReturnType<typeof planCounts>;
