import { readMoneyManagerArchive } from "@outlayr/money/money-manager/archive";
import type { ImportApp } from "@outlayr/money/money-manager/import-app";
import { readRialExport } from "@outlayr/money/money-manager/rial";
import type { RialReadError } from "@outlayr/money/money-manager/rial";
import { readMoneyManagerSnapshot } from "@outlayr/money/money-manager/snapshot";
import { readTuCajaExport } from "@outlayr/money/money-manager/tu-caja";
import type { TuCajaReadError } from "@outlayr/money/money-manager/tu-caja";
import type { MmArchiveError, MmSnapshot } from "@outlayr/money/money-manager/types";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import { deserializeDatabaseSync } from "expo-sqlite";

import { duringHandoff } from "@/lib/app-handoff";

export class MoneyManagerFileError extends Schema.TaggedError<MoneyManagerFileError>()("MoneyManagerFileError", {
    cause: Schema.Defect(),
    operation: Schema.Literals(["pick", "read"]),
}) {
    override get message(): string {
        return `Money Manager backup ${this.operation} failed`;
    }
}

export interface BackupSource {
    app: ImportApp;
    name: string;
    uri: string;
}

export type MoneyManagerReadError = MmArchiveError | RialReadError | TuCajaReadError;

/** `currencyGuesses` is empty for the sources whose accounts already name their currency. */
export type BackupReading =
    | { ok: true; currencyGuesses: Record<string, string | null>; snapshot: MmSnapshot }
    | { ok: false; error: MoneyManagerReadError };

/** Any type: the picker cannot know which app's file it is, so the chosen source app decides the read. */
export const pickBackupFile = Effect.fn("MoneyManagerFile.pick")(function* pickBackupFile(app: ImportApp) {
    const result = yield* duringHandoff(
        Effect.tryPromise({
            catch: (cause) => new MoneyManagerFileError({ cause, operation: "pick" }),
            try: () => getDocumentAsync({ copyToCacheDirectory: true, multiple: false, type: "*/*" }),
        })
    );
    const asset = result.canceled ? null : result.assets[0];
    return asset == null ? null : ({ app, name: asset.name, uri: asset.uri } satisfies BackupSource);
});

export const readBackupFile = Effect.fn("MoneyManagerFile.read")(function* readBackupFile(
    source: BackupSource,
    fallbackCurrency: string
) {
    if (source.app === "rial") {
        const text = yield* Effect.tryPromise({
            catch: (cause) => new MoneyManagerFileError({ cause, operation: "read" }),
            try: () => new File(source.uri).text(),
        });
        const reading = readRialExport(text);
        return reading.ok ? ({ ...reading, currencyGuesses: {} } satisfies BackupReading) : reading;
    }
    const bytes = yield* Effect.tryPromise({
        catch: (cause) => new MoneyManagerFileError({ cause, operation: "read" }),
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
