import { isSqliteFile, readBluecoinsSnapshot } from "@outlayr/importer/sources/bluecoins";
import type { BluecoinsReadError } from "@outlayr/importer/sources/bluecoins";
import { readMoneyManagerArchive } from "@outlayr/importer/sources/money-manager/archive";
import type { MoneyManagerArchiveError } from "@outlayr/importer/sources/money-manager/archive";
import { readMoneyManagerSnapshot } from "@outlayr/importer/sources/money-manager/snapshot";
import type { SqlAll } from "@outlayr/importer/sources/money-manager/snapshot";
import { readMoneyProReport } from "@outlayr/importer/sources/money-pro";
import type { MoneyProReadError } from "@outlayr/importer/sources/money-pro";
import { readTuCajaExport } from "@outlayr/importer/sources/tu-caja";
import type { TuCajaReadError } from "@outlayr/importer/sources/tu-caja";
import type { ImportSnapshot } from "@outlayr/importer/types";

import type { WebImportApp } from "@/components/dashboard/import/app/model";

export type AppImportReadError = MoneyManagerArchiveError | TuCajaReadError | BluecoinsReadError | MoneyProReadError;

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

function tableReader(database: Awaited<ReturnType<typeof openDatabase>>): SqlAll {
    return (sql) => {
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
        try {
            return {
                currencyGuesses: {},
                ok: true,
                snapshot: readMoneyManagerSnapshot(tableReader(database), archive.version),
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

async function readBluecoins(bytes: Uint8Array): Promise<BackupReading> {
    // The wizard was opened for Bluecoins, so a file without the SQLite header is simply the wrong one.
    if (!isSqliteFile(bytes)) {
        return { error: { kind: "notExport" }, ok: false };
    }
    await paint();
    try {
        const database = await openDatabase(bytes);
        try {
            const reading = readBluecoinsSnapshot(tableReader(database));
            return reading.ok ? { currencyGuesses: {}, ok: true, snapshot: reading.snapshot } : reading;
        } finally {
            database.close();
        }
    } catch {
        return DAMAGED;
    }
}

export async function readBackupFile(file: File, app: WebImportApp, fallbackCurrency: string): Promise<BackupReading> {
    let bytes: Uint8Array;
    try {
        bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
        return DAMAGED;
    }
    if (app === "tuCaja") {
        return readTuCaja(bytes, fallbackCurrency);
    }
    if (app === "bluecoins") {
        return readBluecoins(bytes);
    }
    if (app === "moneyPro") {
        await paint();
        const reading = readMoneyProReport(bytes, fallbackCurrency);
        return reading.ok ? { currencyGuesses: {}, ok: true, snapshot: reading.snapshot } : reading;
    }
    return readMoneyManager(bytes);
}
