import { analyzeSnapshot } from "@outlayr/importer/analysis";
import { defaultChoices } from "@outlayr/importer/defaults";
import type { ImportApp } from "@outlayr/importer/import-app";
import { buildImportPlan } from "@outlayr/importer/plan";
import { countBucket } from "@outlayr/money/count-bucket";
import * as Effect from "effect/Effect";

import { applyAppImport, readLedgerState, undoAppImport, verifyImportedBalances } from "@/data/app-import-core";
import type { Database } from "@/db/client";
import { pickBackupFile, readBackupFile } from "@/lib/app-import-file";
import type { BackupSource, AppImportReadError } from "@/lib/app-import-file";
import { appImportSession } from "@/lib/app-import-session";
import type { AppImportDraft } from "@/lib/app-import-session";
import { posthog } from "@/lib/posthog";

import { createCommand } from "./atom-command";

export type BackupLoad =
    | { kind: "cancelled" }
    | { kind: "failed"; error: AppImportReadError; fileName: string }
    | { kind: "ready" };

const IMPORT_SOURCE = {
    moneyManager: "money_manager",
    rial: "rial",
    tuCaja: "tu_caja",
    bluecoins: "bluecoins",
    moneyPro: "money_pro",
} as const satisfies Record<ImportApp, string>;

/** Without a `source` it asks for a file first; "Open in" and the share sheet hand one over. */
export const loadAppImportBackupCommand = createCommand({
    execute: Effect.fn("AppImport.loadBackup")(function* loadBackup(input: {
        db: Database;
        source: BackupSource | null;
    }) {
        const source = input.source ?? (yield* pickBackupFile(appImportSession.getSnapshot().app));
        if (source === null) {
            return { kind: "cancelled" } satisfies BackupLoad;
        }
        const ledger = yield* readLedgerState(input.db);
        const reading = yield* readBackupFile(source, ledger.currency);
        if (!reading.ok) {
            appImportSession.fail({ error: reading.error, fileName: source.name });
            return { error: reading.error, fileName: source.name, kind: "failed" } satisfies BackupLoad;
        }
        const analysis = analyzeSnapshot(reading.snapshot, ledger);
        appImportSession.begin({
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
    label: "app-import:load-backup",
});

export const applyAppImportCommand = createCommand({
    execute: Effect.fn("AppImport.apply")(function* apply(input: { db: Database; draft: AppImportDraft }) {
        const { analysis, choices, ledger, snapshot } = input.draft;
        const plan = buildImportPlan(snapshot, analysis, choices, ledger);
        appImportSession.setProgress({ done: 0, total: plan.entries.length + plan.transfers.length });
        const record = yield* applyAppImport(input.db, input.draft.source.app, plan, (done, total) =>
            appImportSession.setProgress({ done, total })
        );
        // The rows are committed by now; a failed check only hides the balances, a retry would import twice.
        const checks = yield* verifyImportedBalances(input.db, record).pipe(Effect.orElseSucceed(() => []));
        appImportSession.finish({ checks, record });
        posthog?.capture("import_finished", {
            rows: countBucket(plan.entries.length + plan.transfers.length),
            source: IMPORT_SOURCE[input.draft.source.app],
        });
        return record;
    }),
    label: "app-import:apply",
});

export const undoAppImportCommand = createCommand({
    execute: Effect.fn("AppImport.undo")(function* undo(input: { db: Database }) {
        return yield* undoAppImport(input.db);
    }),
    label: "app-import:undo",
});
