import { analyzeSnapshot } from "@outlayr/money/money-manager/analysis";
import type { MmAccount } from "@outlayr/money/money-manager/types";

import { decimalPadEntry } from "@/domain/numpad";
import type { MoneyManagerDraft } from "@/lib/money-manager-session";

const SEPARATOR = /[.,]/g;
const GROUPING_SEPARATOR = /[.,](?=.*[.,])/g;

/** The field text after an edit, from the text before it, so a paste and a keystroke read separators differently. */
export function typedBalance(previous: string, text: string, minorUnits: number): string {
    if ((text.match(SEPARATOR)?.length ?? 0) <= 1) {
        return decimalPadEntry(text, minorUnits, "explicitSeparator");
    }
    // The stored text holds one separator at most, so a one-character insertion that makes two only adds a
    // separator: a second "." after "12.34", or "1,234.56" pasted over "1234.56". Neither changes the value.
    const oneInsertion = [...text].some((_, index) => text.slice(0, index) + text.slice(index + 1) === previous);
    if (oneInsertion) {
        return previous;
    }
    // A pasted amount can carry thousands and decimal separators, so only its last one is decimal.
    return decimalPadEntry(text.replaceAll(GROUPING_SEPARATOR, ""), minorUnits, "explicitSeparator");
}

/**
 * Accounts a typed balance reaches: `planAccounts` ignores `storedBalance` for an `existing` target, and a merge
 * source folds into its own target, which is itself `new`. An unresolved account has no currency to type it in yet.
 */
export function balanceAccounts(draft: MoneyManagerDraft): MmAccount[] {
    return draft.snapshot.accounts.filter(
        (account) =>
            draft.choices.accounts[account.uid]?.kind === "new" && !draft.unresolvedAccounts.includes(account.uid)
    );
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
    return { ...draft, analysis: analyzeSnapshot(snapshot, draft.ledger), snapshot };
}
