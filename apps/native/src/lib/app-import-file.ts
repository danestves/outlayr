import type { ImportApp } from "@outlayr/importer/import-app";
import { isSqliteFile, readBluecoinsSnapshot } from "@outlayr/importer/sources/bluecoins";
import type { BluecoinsReadError } from "@outlayr/importer/sources/bluecoins";
import { readMoneyManagerArchive } from "@outlayr/importer/sources/money-manager/archive";
import type { MoneyManagerArchiveError } from "@outlayr/importer/sources/money-manager/archive";
import { readMoneyManagerSnapshot } from "@outlayr/importer/sources/money-manager/snapshot";
import { readMoneyProReport } from "@outlayr/importer/sources/money-pro";
import type { MoneyProReadError } from "@outlayr/importer/sources/money-pro";
import { readRialExport } from "@outlayr/importer/sources/rial";
import type { RialReadError } from "@outlayr/importer/sources/rial";
import { readTuCajaExport } from "@outlayr/importer/sources/tu-caja";
import type { TuCajaReadError } from "@outlayr/importer/sources/tu-caja";
import type { ImportSnapshot } from "@outlayr/importer/types";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import { deserializeDatabaseSync } from "expo-sqlite";

import { duringHandoff } from "@/lib/app-handoff";

export class AppImportFileError extends Schema.TaggedError<AppImportFileError>()("AppImportFileError", {
    cause: Schema.Defect(),
    operation: Schema.Literals(["pick", "read"]),
}) {
    override get message(): string {
        return `Import file ${this.operation} failed`;
    }
}

export interface BackupSource {
    app: ImportApp;
    name: string;
    uri: string;
}

export type AppImportReadError =
    | MoneyManagerArchiveError
    | RialReadError
    | TuCajaReadError
    | BluecoinsReadError
    | MoneyProReadError;

/** `currencyGuesses` is empty for the sources whose accounts already name their currency. */
export type BackupReading =
    | { ok: true; currencyGuesses: Record<string, string | null>; snapshot: ImportSnapshot }
    | { ok: false; error: AppImportReadError };

/** Any type: the picker cannot know which app's file it is, so the chosen source app decides the read. */
export const pickBackupFile = Effect.fn("AppImportFile.pick")(function* pickBackupFile(app: ImportApp) {
    const result = yield* duringHandoff(
        Effect.tryPromise({
            catch: (cause) => new AppImportFileError({ cause, operation: "pick" }),
            try: () => getDocumentAsync({ copyToCacheDirectory: true, multiple: false, type: "*/*" }),
        })
    );
    const asset = result.canceled ? null : result.assets[0];
    return asset == null ? null : ({ app, name: asset.name, uri: asset.uri } satisfies BackupSource);
});

export const readBackupFile = Effect.fn("AppImportFile.read")(function* readBackupFile(
    source: BackupSource,
    fallbackCurrency: string
) {
    if (source.app === "rial") {
        const text = yield* Effect.tryPromise({
            catch: (cause) => new AppImportFileError({ cause, operation: "read" }),
            try: () => new File(source.uri).text(),
        });
        const reading = readRialExport(text);
        return reading.ok ? ({ ...reading, currencyGuesses: {} } satisfies BackupReading) : reading;
    }
    const bytes = yield* Effect.tryPromise({
        catch: (cause) => new AppImportFileError({ cause, operation: "read" }),
        try: () => new File(source.uri).bytes(),
    });
    if (source.app === "tuCaja") {
        const reading = readTuCajaExport(bytes, fallbackCurrency);
        return reading.ok
            ? ({
                  currencyGuesses: reading.reading.currencyGuesses,
                  ok: true,
                  snapshot: reading.reading.snapshot,
              } satisfies BackupReading)
            : reading;
    }
    if (source.app === "bluecoins") {
        if (!isSqliteFile(bytes)) {
            return { error: { kind: "notExport" }, ok: false } satisfies BackupReading;
        }
        return yield* Effect.sync((): BackupReading => {
            let database: ReturnType<typeof deserializeDatabaseSync> | null = null;
            try {
                database = deserializeDatabaseSync(bytes);
                const opened = database;
                const reading = readBluecoinsSnapshot((sql) => opened.getAllSync<object>(sql));
                return reading.ok
                    ? ({ currencyGuesses: {}, ok: true, snapshot: reading.snapshot } satisfies BackupReading)
                    : reading;
            } catch {
                return { error: { kind: "damaged" }, ok: false };
            } finally {
                database?.closeSync();
            }
        });
    }
    if (source.app === "moneyPro") {
        const reading = readMoneyProReport(bytes, fallbackCurrency);
        return reading.ok
            ? ({ currencyGuesses: {}, ok: true, snapshot: reading.snapshot } satisfies BackupReading)
            : reading;
    }
    const archive = readMoneyManagerArchive(bytes);
    if (!archive.ok) {
        return { error: archive.error, ok: false } satisfies BackupReading;
    }
    return yield* Effect.sync((): BackupReading => {
        let database: ReturnType<typeof deserializeDatabaseSync> | null = null;
        try {
            database = deserializeDatabaseSync(archive.database);
            const opened = database;
            return {
                currencyGuesses: {},
                ok: true,
                snapshot: readMoneyManagerSnapshot((sql) => opened.getAllSync<object>(sql), archive.version),
            };
        } catch {
            return { error: { kind: "damaged" }, ok: false };
        } finally {
            database?.closeSync();
        }
    });
});
