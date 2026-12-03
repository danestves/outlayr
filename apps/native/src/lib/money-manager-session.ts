import { analyzeSnapshot } from "@outlayr/money/money-manager/analysis";
import type { ImportApp } from "@outlayr/money/money-manager/import-app";
import { withAccountCurrency, withAccountTarget } from "@outlayr/money/money-manager/tu-caja";
import type {
    AccountTarget,
    MmAnalysis,
    MmBalanceCheck,
    MmChoices,
    MmImportRecord,
    MmSnapshot,
    OutlayrLedgerState,
} from "@outlayr/money/money-manager/types";
import { useSyncExternalStore } from "react";

import { withStatedBalance } from "@/domain/money-manager/stated-balance";

import type { BackupSource, MoneyManagerReadError } from "./money-manager-file";

export interface MoneyManagerDraft {
    analysis: MmAnalysis;
    choices: MmChoices;
    fileName: string;
    ledger: OutlayrLedgerState;
    source: BackupSource;
    snapshot: MmSnapshot;
    /** Uids whose currency the source did not say, so the import can't land them yet. */
    unresolvedAccounts: readonly string[];
}

export interface MoneyManagerResult {
    checks: readonly MmBalanceCheck[];
    record: MmImportRecord;
}

export interface MoneyManagerSession {
    /** The source app picked for the intro; follows the draft once a file is read. */
    app: ImportApp;
    draft: MoneyManagerDraft | null;
    /** The last write rolled back; nothing landed. */
    failed: boolean;
    /** The last file that could not be read, for the wrong-file screen. */
    failure: { error: MoneyManagerReadError; fileName: string } | null;
    /** A backup handed over by "Open in" or the share sheet, waiting for a screen to read it. */
    pending: BackupSource | null;
    progress: { done: number; total: number } | null;
    result: MoneyManagerResult | null;
    /** A backup first run set aside until the ledger, where Pro can be bought. */
    resume: BackupSource | null;
}

const EMPTY: MoneyManagerSession = {
    app: "moneyManager",
    draft: null,
    failed: false,
    failure: null,
    pending: null,
    progress: null,
    result: null,
    resume: null,
};

/**
 * Module state, not context: the flow spans pushed screens in two route groups, and the native intent that hands
 * over a backup runs outside React.
 */
function createSession() {
    let state = EMPTY;
    const listeners = new Set<() => void>();

    const commit = (next: MoneyManagerSession) => {
        state = next;
        for (const listener of listeners) {
            listener();
        }
    };

    return {
        begin: (draft: MoneyManagerDraft) => commit({ ...EMPTY, app: draft.source.app, draft }),
        /** False when an import is already running or done: a second tap would write the backup twice. */
        claimApply: (total: number) => {
            if (state.progress !== null || state.result !== null) {
                return false;
            }
            commit({ ...state, failed: false, progress: { done: 0, total } });
            return true;
        },
        /** `currency` null keeps the account's currency: card and leave out are offered only once it is settled. */
        chooseAccountDestination: (uid: string, currency: string | null, target: AccountTarget) => {
            if (state.draft === null) {
                return;
            }
            const current = state.draft.snapshot.accounts.find((account) => account.uid === uid)?.currency;
            // A balance typed in the old currency would carry over as the same number in the new one.
            const draft =
                currency === null || currency === current ? state.draft : withStatedBalance(state.draft, uid, null);
            const snapshot = currency === null ? draft.snapshot : withAccountCurrency(draft.snapshot, uid, currency);
            commit({
                ...state,
                draft: {
                    ...draft,
                    analysis: analyzeSnapshot(snapshot, draft.ledger),
                    choices: {
                        ...draft.choices,
                        accounts: withAccountTarget(draft.choices.accounts, uid, target, currency, draft.analysis),
                    },
                    snapshot,
                    unresolvedAccounts:
                        currency === null
                            ? draft.unresolvedAccounts
                            : draft.unresolvedAccounts.filter((other) => other !== uid),
                },
            });
        },
        fail: (failure: NonNullable<MoneyManagerSession["failure"]>) => commit({ ...state, failure }),
        finish: (result: MoneyManagerResult) => commit({ ...state, progress: null, result }),
        getSnapshot: () => state,
        handOver: (pending: BackupSource) => commit({ ...state, app: pending.app, pending }),
        markFailed: () => commit({ ...state, failed: true, progress: null }),
        /** Buying Pro needs an account, which first run only offers at its end, so the ledger reopens the backup. */
        resumeInLedger: (source: BackupSource) => commit({ ...state, resume: source }),
        reset: () => commit(EMPTY),
        selectApp: (app: ImportApp) => commit({ ...state, app }),
        setProgress: (progress: MoneyManagerSession["progress"]) => commit({ ...state, failed: false, progress }),
        setStatedBalance: (accountUid: string, balance: number | null) => {
            if (state.draft === null) {
                return;
            }
            commit({ ...state, draft: withStatedBalance(state.draft, accountUid, balance) });
        },
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        /** Moves a backup first run set aside into `pending`, where the open screen reads it. */
        takeResume: () => {
            const { resume } = state;
            if (resume !== null) {
                commit({ ...state, app: resume.app, pending: resume, resume: null });
            }
            return resume !== null;
        },
        takePending: () => {
            const { pending } = state;
            if (pending !== null) {
                commit({ ...state, app: pending.app, pending: null });
            }
            return pending;
        },
        updateChoices: (update: (choices: MmChoices) => MmChoices) => {
            if (state.draft === null) {
                return;
            }
            commit({ ...state, draft: { ...state.draft, choices: update(state.draft.choices) } });
        },
    };
}

export const moneyManagerSession = createSession();

export function useMoneyManagerSession(): MoneyManagerSession {
    return useSyncExternalStore(moneyManagerSession.subscribe, moneyManagerSession.getSnapshot);
}
