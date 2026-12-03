import { analyzeSnapshot } from "@outlayr/money/money-manager/analysis";
import type { MmAccount } from "@outlayr/money/money-manager/types";

import type { MoneyManagerDraft } from "@/lib/money-manager-session";

/**
 * Accounts a typed balance reaches: `planAccounts` ignores `storedBalance` for an `existing` target, and a merge
 * source folds into its own target, which is itself `new`.
 */
export function balanceAccounts(draft: MoneyManagerDraft): MmAccount[] {
    return draft.snapshot.accounts.filter((account) => draft.choices.accounts[account.uid]?.kind === "new");
}

/**
 * A stated balance lands in the snapshot as `storedBalance`, so the plan and the done check see it without knowing
 * where it came from.
 */
export function withStatedBalance(
    draft: MoneyManagerDraft,
    accountUid: string,
    balance: number | null
): MoneyManagerDraft {
    const snapshot = {
        ...draft.snapshot,
        accounts: draft.snapshot.accounts.map((account) =>
            account.uid === accountUid ? { ...account, storedBalance: balance } : account
        ),
    };
    const matchBalances = Object.fromEntries(
        Object.entries(draft.choices.matchBalances).filter(([uid]) => uid !== accountUid)
    );
    if (balance !== null) {
        matchBalances[accountUid] = true;
    }
    return {
        ...draft,
        analysis: analyzeSnapshot(snapshot, draft.ledger),
        choices: { ...draft.choices, matchBalances },
        snapshot,
    };
}
