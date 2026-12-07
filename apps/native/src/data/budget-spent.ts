import { and, asc, eq, gte, isNull, lte } from "drizzle-orm";
import type { SQLiteAsyncDatabase } from "drizzle-orm/sqlite-core";

import { transactions } from "@/db/schema";

import { kept, NO_PENDING_DELETES } from "./deletion-plan";
import type { PendingDeletes } from "./deletion-plan";

// Both drivers are `"sync"`, which keeps `.all()` typed as rows so `useLiveQuery` can read in render.
export type SpendDb = SQLiteAsyncDatabase<"sync", unknown>;

// No per-budget SQL: windows and category rules apply in JS over this one result, because `useLiveQuery` adds a
// listener per call and per-budget queries would re-run the same full scan on every insert.
export function expenseContributionQuery(
    db: SpendDb,
    now: Date,
    since: Date | null = null,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({
            amount: transactions.amount,
            amountUsd: transactions.amountUsd,
            categoryId: transactions.categoryId,
            currency: transactions.currency,
            date: transactions.date,
            exchangeRate: transactions.exchangeRate,
            exchangeRateType: transactions.exchangeRateType,
            id: transactions.id,
        })
        .from(transactions)
        .where(
            and(
                eq(transactions.income, false),
                isNull(transactions.deletedAt),
                since ? gte(transactions.date, since) : undefined,
                lte(transactions.date, now),
                kept("transactions", pending)
            )
        )
        .orderBy(asc(transactions.date));
}
