import { addDays, startOfDay } from "@outlayr/money/calendar";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { detectSubscriptions } from "@outlayr/money/subscription-detect";
import type { DetectedSubscription } from "@outlayr/money/subscription-detect";
import { and, eq, gt, gte, inArray, isNull, lte, or } from "drizzle-orm";

import type { Database } from "@/db/client";
import { transactions } from "@/db/schema";

import { useMeta } from "./app-meta";
import { NO_READ, useLiveQuery } from "./live-query";
import { useDecoratedRows } from "./transactions";
import type { TransactionWithCategory } from "./transactions";
import { LOG_COLUMNS } from "./transactions-core";

/** Two yearly charges up to 375 days apart, the newer one up to a year old while its renewal is still ahead. */
const HISTORY_DAYS = 750;

const DETECTOR_COLUMNS = {
    amount: transactions.amount,
    currency: transactions.currency,
    date: transactions.date,
    feeForId: transactions.feeForId,
    id: transactions.id,
    income: transactions.income,
    installmentId: transactions.installmentId,
    note: transactions.note,
    onceRecurring: transactions.onceRecurring,
    recurringType: transactions.recurringType,
    transferId: transactions.transferId,
} as const;

export interface SubscriptionSuggestion {
    detection: DetectedSubscription;
    /** The charge behind `detection.latestId`, decorated like any other log row. */
    row: TransactionWithCategory;
}

export function useSubscriptionSuggestions(db: Database, nowMs: number): SubscriptionSuggestion[] {
    const entries = useLiveQuery(
        transactions,
        () => {
            const now = new Date(nowMs);
            return db
                .select(DETECTOR_COLUMNS)
                .from(transactions)
                .where(
                    and(
                        isNull(transactions.deletedAt),
                        eq(transactions.income, false),
                        // A schedule set up for a future first charge still marks its merchant as tracked.
                        or(
                            and(
                                gte(transactions.date, addDays(startOfDay(now), -HISTORY_DAYS)),
                                lte(transactions.date, now)
                            ),
                            gt(transactions.recurringType, RECURRING_TYPE.none)
                        )
                    )
                );
        },
        [nowMs],
        nowMs
    );
    const dismissed = useMeta(db, "dismissedSubscriptions");
    const skipped = new Set(dismissed);
    const detections = detectSubscriptions(entries, new Date(nowMs)).filter(({ key }) => !skipped.has(key));
    const latestIds = detections.map(({ latestId }) => latestId);

    // Only the suggestions' own rows get the log columns and decoration, not the whole history the scan reads.
    const rows = useLiveQuery(
        transactions,
        () =>
            latestIds.length === 0
                ? NO_READ
                : db.select(LOG_COLUMNS).from(transactions).where(inArray(transactions.id, latestIds)),
        [latestIds.join(",")],
        nowMs
    );
    const decorated = useDecoratedRows(db, rows);
    const byId = new Map(decorated.map((row) => [row.id, row]));
    return detections.flatMap((detection) => {
        const row = byId.get(detection.latestId);
        return row === undefined ? [] : [{ detection, row }];
    });
}
