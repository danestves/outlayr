import { useMirror } from "@outlayr/shared/lifecycle";
import { useMatch } from "@tanstack/react-router";
import { AlertDialog } from "panelui-web/alert-dialog";
import { useMemo } from "react";
import type { ReactElement } from "react";
import { useIntlayer } from "react-intlayer";

import { Fact } from "@/components/dashboard/accounts/fields";
import { accountRows } from "@/components/dashboard/accounts/model";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { keptImported } from "@/lib/app-import/extras";
import { undoAppImportRows } from "@/lib/app-import/writes";
import { undoRows } from "@/lib/import-writes";
import { useLanded } from "@/lib/ledger-db";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { draftStore } from "./draft";
import { isInFlight, markInFlight, reconciledRepair, reconciledUndo, syncedIds } from "./repair";
import { importStore, undoable } from "./store";
import type { ImportRecord, ImportStore } from "./store";
import { importToasts } from "./toasts";
import { balanceAfterRemoval, removedValue } from "./undo-value";

export function useUserId() {
    return useMatch({ from: "/_account/_app", select: (match) => match.loaderData?.userId });
}

export function useImportStore() {
    const userId = useUserId();
    return useMemo(() => (userId ? importStore(userId) : null), [userId]);
}

export function useDraftStore() {
    const userId = useUserId();
    return useMemo(() => (userId ? draftStore(userId) : null), [userId]);
}

/** The one account an import went into, with its balance now: the undo dialog shows where it lands after. */
export function useImportAccount(record: Pick<ImportRecord, "accountIds"> | null) {
    const { ledger, overview } = useDashboard();
    return useMemo(() => {
        if (record?.accountIds.length !== 1) {
            return null;
        }
        const [id] = record.accountIds;
        return accountRows(ledger, overview).find((row) => row.id === id) ?? null;
    }, [ledger, overview, record]);
}

export function useUndoImport() {
    const store = useImportStore();
    const committer = useLedgerCommitter();
    const { ledger } = useDashboard();
    const { history } = useIntlayer("dashboard-import");
    return (record: ImportRecord) => {
        if (!store) {
            return;
        }
        const latest = store.snapshot().find((row) => row.id === record.id) ?? record;
        if (latest.repairPending) {
            importToasts.add({ title: history.undoRepairPending.value, type: "destructive" });
            return;
        }
        const target = undoable(store.snapshot());
        if (target?.id !== latest.id) {
            importToasts.add({ title: history.onlyLast.value, type: "destructive" });
            return;
        }
        const now = Date.now();
        const kept =
            target.source === "moneyManager" ||
            target.source === "tuCaja" ||
            target.source === "bluecoins" ||
            target.source === "moneyPro"
                ? keptImported(target.id)
                : null;
        const { rows } = kept
            ? undoAppImportRows(ledger, kept, now)
            : undoRows(
                  ledger.books,
                  {
                      accountIds: target.createdAccountIds,
                      categoryIds: target.createdCategoryIds,
                      entryIds: target.entryIds,
                  },
                  now
              );
        store.change(target.id, { undoPending: true, undoneAt: now });
        const toastId = importToasts.add({
            actionProps: { children: history.dismiss.value, onClick: () => importToasts.close(toastId) },
            title: history.importUndone.value,
        });
        const release = markInFlight(target.id);
        void committer
            .commit(rows)
            .then((saved) => {
                if (saved) {
                    store.change(target.id, { undoPending: false });
                    return;
                }
                store.change(target.id, { undoPending: false, undoneAt: null });
                importToasts.close(toastId);
                importToasts.add({ title: history.undoFailed.value, type: "destructive" });
            })
            .finally(release);
    };
}

/**
 * A repair or an undo whose commit never settled keeps its flag, which hides Undo. Once the ledger has synced
 * and nothing can still be replayed, the ledger is the truth and the record can let go.
 */
export function useImportReconcile(store: ImportStore | null, records: readonly ImportRecord[]) {
    const committer = useLedgerCommitter();
    const { ledger } = useDashboard();
    const landed = useLanded();
    const present = useMemo(() => syncedIds(ledger.books), [ledger.books]);
    const replayable = committer.replayable();
    useMirror([landed, present, records, replayable], () => {
        if (!(landed && store) || committer.replayable() !== 0) {
            return;
        }
        for (const record of records) {
            if (isInFlight(record.id)) {
                continue;
            }
            if (record.repairPending) {
                store.change(record.id, reconciledRepair(record));
            } else if (record.undoPending) {
                store.change(record.id, reconciledUndo(record, present));
            }
        }
    });
}

export function UndoDialog({ record, trigger }: { record: ImportRecord; trigger: ReactElement }) {
    const { cancel, flow, undoDialog } = useIntlayer("dashboard-import");
    const undo = useUndoImport();
    const account = useImportAccount(record);
    const { ledger } = useDashboard();
    const { money } = useDisplayFormat();
    const kept = keptImported(record.id);
    const entryIds = new Set(kept?.entryIds ?? record.entryIds);
    const transferIds = new Set(kept?.transferIds);
    // Attempted repairs keep their ids, but only rows the ledger actually holds are removed, as in `undoRows`.
    const liveEntryIds = ledger.books.transactions
        .filter((row) => row.deletedAt === null && entryIds.has(row.localId))
        .map((row) => row.localId);
    const removed = account ? removedValue(ledger, account.id, [...liveEntryIds, ...transferIds]) : 0;
    const removedCount = liveEntryIds.length;
    return (
        <AlertDialog>
            <AlertDialog.Trigger render={trigger} />
            <AlertDialog.Content className="app-shell max-w-[448px]" tone="destructive">
                <AlertDialog.Title>{undoDialog.title}</AlertDialog.Title>
                <AlertDialog.Description className="text-app-label! leading-5">
                    {flow.undoBody({ count: removedCount.toLocaleString(), file: record.name })}
                </AlertDialog.Description>
                <div className="border-t">
                    <Fact label={undoDialog.entriesRemoved}>{removedCount.toLocaleString()}</Fact>
                    {account ? (
                        <Fact label={undoDialog.balanceAfter({ account: account.name })}>
                            {money(balanceAfterRemoval(account.balance, removed), account.currency)}
                        </Fact>
                    ) : null}
                </div>
                <p className="text-muted-foreground text-app-label px-1 pt-3 leading-5">{flow.reimport}</p>
                <AlertDialog.Footer>
                    <AlertDialog.Cancel>{cancel}</AlertDialog.Cancel>
                    <AlertDialog.Action onClick={() => undo(record)}>{undoDialog.confirm}</AlertDialog.Action>
                </AlertDialog.Footer>
            </AlertDialog.Content>
        </AlertDialog>
    );
}
