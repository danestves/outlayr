import { isMatchableKey, merchantKey } from "@outlayr/money/merchant-key";

import type { Database } from "@/db/client";
import { transactions } from "@/db/schema";

import type { PendingDeleteRow } from "./card-fees-core";
import { NO_READ, NO_ROWS, useLiveQuery } from "./live-query";
import {
    merchantDetailQuery,
    merchantDetailRows,
    recentMerchantNotesQuery,
    recentMerchants,
} from "./merchant-history-core";
import { useDecoratedRows } from "./transactions";
import type { TransactionWithCategory } from "./transactions";

const RECENT_MERCHANT_LIMIT = 6;

export function useRecentMerchants(db: Database, income: boolean): string[] {
    const rows = useLiveQuery(transactions, () => recentMerchantNotesQuery(db, income), [income]);
    return recentMerchants(rows, RECENT_MERCHANT_LIMIT);
}

interface MerchantHistoryCriteria {
    /** The entry the history belongs to; null reads nothing. */
    excludeId: string | null;
    income: boolean;
    /** Left out: deleted, with Undo still on screen. */
    isPending: (row: PendingDeleteRow) => boolean;
    merchant: string;
    nowMs: number;
}

/** Other entries from the same merchant on the same side, newest first, for a selected entry's history. */
export function useMerchantHistory(
    db: Database,
    { excludeId: id, income, isPending, merchant, nowMs }: MerchantHistoryCriteria
): TransactionWithCategory[] {
    const key = merchantKey(merchant);
    const matchable = id !== null && isMatchableKey(key);
    const rows = useLiveQuery(
        transactions,
        () => (id === null || !matchable ? NO_READ : merchantDetailQuery(db, { excludeId: id, income, nowMs })),
        [id, income, matchable, nowMs],
        nowMs
    );
    const kept = rows.filter((row) => !isPending(row));
    const matches = id === null || !matchable ? NO_ROWS : merchantDetailRows(kept, key, id);
    return useDecoratedRows(db, matches);
}
