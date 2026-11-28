import { addDays, startOfDay } from "@outlayr/money/calendar";
import { detectSubscriptions } from "@outlayr/money/subscription-detect";
import type { DetectedSubscription } from "@outlayr/money/subscription-detect";
import { and, eq, gte, isNull, lte } from "drizzle-orm";

import type { Database } from "@/db/client";
import { transactions } from "@/db/schema";

import { useMeta } from "./app-meta";
import { useLiveQuery } from "./live-query";
import { useDecoratedRows } from "./transactions";
import type { TransactionWithCategory } from "./transactions";
import { LOG_COLUMNS } from "./transactions-core";

/** A year plus a month: a yearly charge needs two seen dates, and the newest of them can be a month old. */
const HISTORY_DAYS = 400;

const SUGGESTION_COLUMNS = { ...LOG_COLUMNS, onceRecurring: transactions.onceRecurring } as const;

export interface SubscriptionSuggestion {
    detection: DetectedSubscription;
    /** The charge behind `detection.latestId`, decorated like any other log row. */
    row: TransactionWithCategory;
}

export function useSubscriptionSuggestions(db: Database, nowMs: number): SubscriptionSuggestion[] {
    const rows = useLiveQuery(
        transactions,
        () => {
            const now = new Date(nowMs);
            return db
                .select(SUGGESTION_COLUMNS)
                .from(transactions)
                .where(
                    and(
                        isNull(transactions.deletedAt),
                        eq(transactions.income, false),
                        gte(transactions.date, addDays(startOfDay(now), -HISTORY_DAYS)),
                        lte(transactions.date, now)
                    )
                );
        },
        [nowMs],
        nowMs
    );
    const decorated = useDecoratedRows(db, rows);
    const dismissed = useMeta(db, "dismissedSubscriptions");

    // The React Compiler memoizes this on the query's rows, so the scan runs once per read, not once per render.
    const skipped = new Set(dismissed);
    const byId = new Map(decorated.map((row) => [row.id, row]));
    return detectSubscriptions(rows, new Date(nowMs)).flatMap((detection) => {
        const row = byId.get(detection.latestId);
        return row === undefined || skipped.has(detection.key) ? [] : [{ detection, row }];
    });
}
