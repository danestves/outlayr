import { countBucket } from "@outlayr/money/count-bucket";
import { analyzeSnapshot } from "@outlayr/money/money-manager/analysis";
import { defaultChoices } from "@outlayr/money/money-manager/defaults";
import type { ImportApp } from "@outlayr/money/money-manager/import-app";
import { buildImportPlan } from "@outlayr/money/money-manager/plan";
import * as Effect from "effect/Effect";

import {
    applyMoneyManagerImport,
    readLedgerState,
    undoMoneyManagerImport,
    verifyImportedBalances,
} from "@/data/money-manager-import-core";
import type { Database } from "@/db/client";
import { pickBackupFile, readBackupFile } from "@/lib/money-manager-file";
import type { BackupSource, MoneyManagerReadError } from "@/lib/money-manager-file";
import { moneyManagerSession } from "@/lib/money-manager-session";
import type { MoneyManagerDraft } from "@/lib/money-manager-session";
import { posthog } from "@/lib/posthog";

import { createCommand } from "./atom-command";

export type BackupLoad =
    | { kind: "cancelled" }
    | { kind: "failed"; error: MoneyManagerReadError; fileName: string }
    | { kind: "ready" };

const IMPORT_SOURCE = {
    moneyManager: "money_manager",
    rial: "rial",
    tuCaja: "tu_caja",
} as const satisfies Record<ImportApp, string>;

/** Without a `source` it asks for a file first; "Open in" and the share sheet hand one over. */
export const loadMoneyManagerBackupCommand = createCommand({
    execute: Effect.fn("MoneyManager.loadBackup")(function* loadBackup(input: {
        db: Database;
        source: BackupSource | null;
    }) {
        const source = input.source ?? (yield* pickBackupFile(moneyManagerSession.getSnapshot().app));
        if (source === null) {
            return { kind: "cancelled" } satisfies BackupLoad;
        }
        const ledger = yield* readLedgerState(input.db);
        const reading = yield* readBackupFile(source, ledger.currency);
        if (!reading.ok) {
            moneyManagerSession.fail({ error: reading.error, fileName: source.name });
            return { error: reading.error, fileName: source.name, kind: "failed" } satisfies BackupLoad;
        }
        const analysis = analyzeSnapshot(reading.snapshot, ledger);
        moneyManagerSession.begin({
            analysis,
            choices: defaultChoices(reading.snapshot, analysis, ledger),
            fileName: source.name,
            ledger,
            snapshot: reading.snapshot,
            source,
            unresolvedAccounts: Object.entries(reading.currencyGuesses).flatMap(([uid, guess]) =>
                guess === null ? [uid] : []
            ),
        });
        return { kind: "ready" } satisfies BackupLoad;
    }),
    label: "money-manager:load-backup",
});

export const applyMoneyManagerImportCommand = createCommand({
    execute: Effect.fn("MoneyManager.apply")(function* apply(input: { db: Database; draft: MoneyManagerDraft }) {
        const { analysis, choices, ledger, snapshot } = input.draft;
        const plan = buildImportPlan(snapshot, analysis, choices, ledger);
        moneyManagerSession.setProgress({ done: 0, total: plan.entries.length + plan.transfers.length });
        const record = yield* applyMoneyManagerImport(input.db, input.draft.source.app, plan, (done, total) =>
            moneyManagerSession.setProgress({ done, total })
        );
        // The rows are committed by now; a failed check only hides the balances, a retry would import twice.
        const checks = yield* verifyImportedBalances(input.db, record).pipe(Effect.orElseSucceed(() => []));
        moneyManagerSession.finish({ checks, record });
        posthog?.capture("import_finished", {
            rows: countBucket(plan.entries.length + plan.transfers.length),
            source: IMPORT_SOURCE[input.draft.source.app],
        });
        return record;
    }),
    label: "money-manager:apply",
});

export const undoMoneyManagerImportCommand = createCommand({
    execute: Effect.fn("MoneyManager.undo")(function* undo(input: { db: Database }) {
        return yield* undoMoneyManagerImport(input.db);
    }),
    label: "money-manager:undo",
});
