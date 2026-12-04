import { deletionPlan } from "@outlayr/money/entry-deletion";

import { balanceRows } from "@/components/dashboard/accounts/model";
import { planBooks } from "@/lib/account-writes";
import type { Ledger } from "@/lib/dashboard-series-ledger";

/**
 * What the account balance loses when the undo removes these rows and everything their deletion plan takes with
 * them, such as a linked fee or transfer leg. It reads the same rows `accountBalances` counts, so a future-dated row
 * was never there and a foreign row leaves at the day's rate, not face value.
 */
export function removedValue(ledger: Ledger, accountId: string, ids: Iterable<string>): number {
    const gone = deletionPlan(planBooks(ledger.books), ids);
    const removed = new Set([...gone.transactions, ...gone.transfers, ...gone.outsidePayments]);
    return balanceRows(ledger, accountId)
        .filter((row) => removed.has(row.localId))
        .reduce((sum, row) => sum + (row.signed ?? 0), 0);
}

export const balanceAfterRemoval = (balance: number, removed: number) => balance - removed;
