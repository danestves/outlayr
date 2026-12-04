import { balanceRows } from "@/components/dashboard/accounts/model";
import type { Ledger } from "@/lib/dashboard-series-ledger";

/**
 * What the account balance loses when the undo removes these rows. It reads the same rows `accountBalances`
 * counts, so a future-dated row was never there and a foreign row leaves at the day's rate, not face value.
 */
export function removedValue(ledger: Ledger, accountId: string, ids: ReadonlySet<string>): number {
    return balanceRows(ledger, accountId)
        .filter((row) => ids.has(row.localId))
        .reduce((sum, row) => sum + (row.signed ?? 0), 0);
}

export const balanceAfterRemoval = (balance: number, removed: number) => balance - removed;
