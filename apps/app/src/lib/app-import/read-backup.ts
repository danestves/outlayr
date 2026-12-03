import { readMoneyManagerArchive } from "@outlayr/importer/sources/money-manager/archive";
import type { MoneyManagerArchiveError } from "@outlayr/importer/sources/money-manager/archive";
import { readMoneyManagerSnapshot } from "@outlayr/importer/sources/money-manager/snapshot";
import type { SqlAll } from "@outlayr/importer/sources/money-manager/snapshot";
import { readTuCajaExport } from "@outlayr/importer/sources/tu-caja";
import type { TuCajaReadError } from "@outlayr/importer/sources/tu-caja";
import type { ImportSnapshot } from "@outlayr/importer/types";

import type { WebImportApp } from "@/components/dashboard/import/app/model";

export type AppImportReadError = MoneyManagerArchiveError | TuCajaReadError;

/** `currencyGuesses` is empty for the sources whose accounts already name their currency. */
export type BackupReading =
    | { ok: true; currencyGuesses: Record<string, string | null>; snapshot: ImportSnapshot }
    | { ok: false; error: AppImportReadError };

const DAMAGED: BackupReading = { error: { kind: "damaged" }, ok: false };

/** Lets the "Reading" screen paint before a synchronous unzip or query holds the thread. */
const paint = () =>
    new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
    });

async function openDatabase(bytes: Uint8Array) {
    const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([
        import("sql.js"),
        import("sql.js/dist/sql-wasm.wasm?url"),
    ]);
    const sql = await initSqlJs({ locateFile: () => wasmUrl });
    return new sql.Database(bytes);
}

async function readMoneyManager(bytes: Uint8Array): Promise<BackupReading> {
    await paint();
    const archive = readMoneyManagerArchive(bytes);
    if (!archive.ok) {
        return archive;
    }
    await paint();
    try {
        const database = await openDatabase(archive.database);
        const all: SqlAll = (sql) => {
            const statement = database.prepare(sql);
            const rows: object[] = [];
            try {
                while (statement.step()) {
                    rows.push(statement.getAsObject());
                }
            } finally {
                statement.free();
            }
            return rows;
        };
        try {
            return {
                currencyGuesses: {},
                ok: true,
                snapshot: readMoneyManagerSnapshot(all, archive.version),
            };
        } finally {
            database.close();
        }
    } catch {
        return DAMAGED;
    }
}

async function readTuCaja(bytes: Uint8Array, fallbackCurrency: string): Promise<BackupReading> {
    await paint();
    const reading = readTuCajaExport(bytes, fallbackCurrency);
    return reading.ok
        ? {
              currencyGuesses: reading.reading.currencyGuesses,
              ok: true,
              snapshot: reading.reading.snapshot,
          }
        : reading;
}

export async function readBackupFile(file: File, app: WebImportApp, fallbackCurrency: string): Promise<BackupReading> {
    let bytes: Uint8Array;
    try {
        bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
        return DAMAGED;
    }
    return app === "tuCaja" ? readTuCaja(bytes, fallbackCurrency) : readMoneyManager(bytes);
}
