import { occurrenceId } from "@outlayr/money/occurrence";
import {
    and,
    asc,
    eq,
    exists,
    extractExtendedColumnType,
    getTableColumns,
    inArray,
    isNotNull,
    isNull,
    ne,
    sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { createInsertSchema } from "drizzle-orm/effect-schema";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { Database } from "@/db/client";
import {
    budgets,
    installmentAllocations,
    installmentPlans,
    installments,
    mainBudget,
    outbox,
    outsidePayments,
    transactions,
    transactionTags,
    transfers,
} from "@/db/schema";
import { transaction } from "@/db/transaction";
import { usdAtEntryRate } from "@/domain/fee-purchase";
import { freeLimitOf } from "@/domain/sync-limit";
import type { SyncLimit } from "@/domain/sync-limit";
import { chunkRows } from "@/lib/chunk";
import type { CloudError } from "@/lib/cloud-error";

import { Meta } from "./app-meta-core";
import { needsUpload } from "./photo-sync-core";
import { getOrCreateDeviceId, getSyncCursor, isSyncEnabled, setSyncCursor } from "./sync-outbox-core";
import { SYNCED_SPECS, SYNCED_TABLES } from "./sync-tables";
import type { SyncedTable, SyncedTableSpec } from "./sync-tables";

const SyncCoreStage = Schema.Literals(["read", "write", "push", "pull", "foreignKeys", "transaction"]);

export class SyncCoreError extends Schema.TaggedError<SyncCoreError>()("SyncCoreError", {
    cause: Schema.Defect(),
    message: Schema.String,
    stage: SyncCoreStage,
}) {}

/** The server answered null: the account's session is gone, so this pass must change nothing. */
export class SyncSignedOut extends Schema.TaggedError<SyncSignedOut>()("SyncSignedOut", {}) {}

const failedAt = (stage: typeof SyncCoreStage.Type) => (cause: unknown) =>
    new SyncCoreError({ cause, message: `Sync ${stage} failed`, stage });

const rowSchemas = new Map<SyncedTable, Schema.Codec<unknown, unknown>>();

const finiteNumbers = (table: SQLiteTable) =>
    Object.fromEntries(
        Object.entries(getTableColumns(table))
            .filter(([, column]) => extractExtendedColumnType(column).type === "number")
            .map(([key]) => [key, () => Schema.Finite])
    );

const rowSchemaFor = (table: SyncedTable): Schema.Codec<unknown, unknown> => {
    const known = rowSchemas.get(table);
    if (known) {
        return known;
    }
    const synced: SQLiteTable = SYNCED_SPECS[table].table;
    const built = createInsertSchema(synced, finiteNumbers(synced));
    rowSchemas.set(table, built);
    return built;
};

const query = <A>(stage: typeof SyncCoreStage.Type, run: () => PromiseLike<A>) =>
    Effect.tryPromise({ catch: failedAt(stage), try: run });

/** Mirrors `PUSH_BATCH_LIMIT` in `packages/backend/confect/sync.ts`. */
export const PUSH_BATCH_LIMIT = 500;

/** Mirrors `PULL_PAGE_LIMIT` in `packages/backend/confect/sync.ts`. */
export const PULL_PAGE_LIMIT = 1000;

/** Chunked against SQLite's bound-variable limit; `outboxPending`'s lookups share it with `rowsById`. */
export const ID_CHUNK = 300;

/** No `Date`: `toWireFields` encodes `dates` to epoch ms, and a stray `Date` would come back as text. */
type WireValue = boolean | number | string | null;

type WireFields = Record<string, WireValue>;

export interface WireRow {
    deletedAt: number | null;
    fields: WireFields;
    localId: string;
    restoredAt?: number | null;
    table: SyncedTable;
    updatedAt: number;
}

export interface PulledRow extends WireRow {
    deviceId: string;
    seq: number;
}

export type PushFn = (args: {
    deviceId: string;
    rows: WireRow[];
}) => Effect.Effect<{ accepted: number; skipped: number; nextSeq: number } | null, CloudError>;

export type PullFn = (args: {
    cursor: number;
    limit: number;
    tables?: readonly SyncedTable[];
}) => Effect.Effect<{ rows: PulledRow[]; cursor: number; hasMore: boolean } | null, CloudError>;

export type LocalValue = Date | WireValue;

type Row = Record<string, LocalValue>;
interface AnyWriter {
    insert: (table: SQLiteTable) => {
        values: (row: Row) => {
            onConflictDoUpdate: (config: { target: SQLiteColumn; set: Row }) => Promise<void>;
        };
    };
    select: () => {
        from: (table: SQLiteTable) => {
            where: (clause: SQL) => Promise<Row[]>;
        };
    };
}

function anyWriter(db: Database): AnyWriter {
    // SAFETY: drizzle's per-table generics share no type; only insert/select run, on tables from `SYNCED_SPECS`.
    return db as unknown as AnyWriter;
}

function toEpoch(value: LocalValue | undefined): number | null {
    return value instanceof Date ? value.getTime() : null;
}

function toWireValue(value: LocalValue | undefined): WireValue {
    return value instanceof Date ? value.getTime() : (value ?? null);
}

function toWireFields(spec: SyncedTableSpec, row: Row): WireFields {
    return Object.fromEntries(
        spec.pushed.map((name) => {
            const value = row[name];
            return [name, spec.dates.includes(name) ? toEpoch(value) : toWireValue(value)];
        })
    );
}

const isWireEpoch = Schema.is(Schema.Finite);
const isWireString = Schema.is(Schema.String);

function toLocalDate(value: WireValue): Date | null {
    return isWireEpoch(value) ? new Date(value) : null;
}

function toLocalFields(spec: SyncedTableSpec, fields: WireFields): Row {
    const columns = getTableColumns(spec.table);
    return Object.fromEntries(
        spec.fields.map((name) => {
            const carried = Object.hasOwn(fields, name) && (fields[name] !== null || columns[name]?.notNull === false);
            const value = (carried ? fields[name] : spec.defaults[name]) ?? null;
            return [name, spec.dates.includes(name) ? toLocalDate(value) : value];
        })
    );
}

const rowsById = Effect.fn("SyncCore.rowsById")(function* rowsById(
    db: Database,
    table: SyncedTable,
    ids: readonly string[]
) {
    const spec = SYNCED_SPECS[table];
    const batches = yield* Effect.all(
        chunkRows(ids, ID_CHUNK).map((chunk) =>
            query("read", () =>
                anyWriter(db)
                    .select()
                    .from(spec.table)
                    .where(inArray(spec.id, [...chunk]))
            )
        ),
        { concurrency: "unbounded" }
    );
    const found = new Map<string, Row>();
    for (const rows of batches) {
        for (const row of rows) {
            found.set(String(row[spec.id.name]), row);
        }
    }
    return found;
});

function groupByTable<T extends { tableName: string; localId: string }>(entries: readonly T[]): Map<SyncedTable, T[]> {
    const grouped = new Map<SyncedTable, T[]>();
    for (const entry of entries) {
        // SAFETY: checked against `SYNCED_SPECS` on the next line.
        const table = entry.tableName as SyncedTable;
        if (!Object.hasOwn(SYNCED_SPECS, table)) {
            continue;
        }
        const bucket = grouped.get(table) ?? [];
        bucket.push(entry);
        grouped.set(table, bucket);
    }
    return grouped;
}

/**
 * Only rows of the pulled page can ask whether this device still owes them a push, so their queue entries are read
 * back through the `(tableName, localId)` index instead of copying the whole outbox inside every page's batch.
 */
const outboxPending = Effect.fn("SyncCore.outboxPending")(function* outboxPending(
    db: Database,
    grouped: ReadonlyMap<SyncedTable, PulledRow[]>
) {
    const batches = yield* Effect.all(
        [...grouped].flatMap(([table, rows]) =>
            chunkRows([...new Set(rows.map((row) => row.localId))], ID_CHUNK).map((chunk) =>
                query("read", () =>
                    db
                        .select({ localId: outbox.localId })
                        .from(outbox)
                        .where(and(eq(outbox.tableName, table), inArray(outbox.localId, chunk)))
                ).pipe(Effect.map((entries) => entries.map((entry) => `${table}\0${entry.localId}`)))
            )
        ),
        { concurrency: "unbounded" }
    );
    return new Set(batches.flat());
});

interface PushAttempt {
    readonly accepted: boolean;
    readonly held: SyncLimit | null;
}

/**
 * A free plan over its cap refuses the whole batch server side, so its rows stay queued and the pass must not look
 * like a transient failure that a retry loop can spin on.
 */
const pushAttempt = (push: PushFn, args: { deviceId: string; rows: WireRow[] }) =>
    push(args).pipe(
        Effect.map((answer): PushAttempt => ({ accepted: answer !== null, held: null })),
        Effect.catchTags({
            CloudError: (error): Effect.Effect<PushAttempt, CloudError> => {
                const limit = freeLimitOf(error.cause);
                return limit === null ? Effect.fail(error) : Effect.succeed({ accepted: false, held: limit });
            },
        })
    );

/**
 * Clears queue entries by `seq`, never by `(table, localId)`: an edit that lands mid-push re-queues the row
 * under a new seq, and deleting by identity would drop it.
 */
export const drainOutbox = Effect.fn("SyncCore.drainOutbox")(function* drainOutbox(db: Database, push: PushFn) {
    if (!(yield* isSyncEnabled(db))) {
        return 0;
    }
    const deviceId = yield* getOrCreateDeviceId(db);
    let held = yield* Meta.get(db, "syncHeldByLimit").pipe(Effect.mapError(failedAt("read")));
    let pushed = 0;

    // Each pass reads the outbox left behind by the previous pass's push and delete, so the batches cannot overlap.
    for (;;) {
        const queued = yield* query("read", () =>
            db.select().from(outbox).orderBy(asc(outbox.seq)).limit(PUSH_BATCH_LIMIT)
        );
        if (queued.length === 0) {
            return pushed;
        }

        const grouped = groupByTable(queued);
        const loaded = new Map<SyncedTable, Map<string, Row>>(
            yield* Effect.all(
                [...grouped].map(([table, entries]) =>
                    rowsById(
                        db,
                        table,
                        entries.map((entry) => entry.localId)
                    ).pipe(Effect.map((found) => [table, found] as const))
                ),
                { concurrency: "unbounded" }
            )
        );

        const rows: WireRow[] = [];
        for (const entry of queued) {
            // SAFETY: an unknown table misses `loaded`, which `groupByTable` keyed by `SYNCED_SPECS` names.
            const table = entry.tableName as SyncedTable;
            const row = loaded.get(table)?.get(entry.localId);
            if (!row) {
                continue;
            }
            const spec = SYNCED_SPECS[table];
            const restoredAt = toEpoch(row.restoredAt);
            rows.push({
                deletedAt: toEpoch(row.deletedAt),
                fields: toWireFields(spec, row),
                localId: entry.localId,
                ...(restoredAt !== null && { restoredAt }),
                table,
                updatedAt: toEpoch(spec.clock === "row" ? row.updatedAt : entry.enqueuedAt) ?? 0,
            });
        }

        if (rows.length > 0) {
            const attempt = yield* pushAttempt(push, { deviceId, rows }).pipe(Effect.mapError(failedAt("push")));
            // The server rolled the batch back, so every queued row stays where it is until the next accepted push.
            if (attempt.held !== null) {
                // An appMeta write wakes the engine while rows wait, so rewriting the same limit would retry forever.
                if (held !== attempt.held) {
                    yield* Meta.set(db, "syncHeldByLimit", attempt.held).pipe(Effect.mapError(failedAt("write")));
                }
                // The refusal proves the session is alive, so a stale sign-out flag must not mask the limit.
                if (yield* Meta.get(db, "syncSignedOut").pipe(Effect.mapError(failedAt("read")))) {
                    yield* Meta.set(db, "syncSignedOut", false).pipe(Effect.mapError(failedAt("write")));
                }
                return pushed;
            }
            // Before the delete loop: a dead session must leave every queued row where it is.
            if (!attempt.accepted) {
                return yield* new SyncSignedOut();
            }
            if (held !== null) {
                yield* Meta.remove(db, ["syncHeldByLimit"]).pipe(Effect.mapError(failedAt("write")));
                held = null;
            }
            pushed += rows.length;
        }

        // Chunking only exists to stay under SQLite's bound-parameter limit, and one connection serialises writers
        // anyway, so overlapping these deletes buys contention rather than parallelism.
        for (const chunk of chunkRows(
            queued.map((entry) => entry.seq),
            ID_CHUNK
        )) {
            yield* query("write", () => db.delete(outbox).where(inArray(outbox.seq, chunk)));
        }

        if (queued.length < PUSH_BATCH_LIMIT) {
            return pushed;
        }
    }
});

interface LocalVersion {
    deletedAt: number | null;
    restoredAt?: number | null;
    updatedAt: number | null;
}

/** Mirrors `era` in `packages/backend/confect/lib/syncTables.ts`. */
function era(version: { deletedAt: number | null; restoredAt?: number | null }): number {
    const restoredAt = version.restoredAt ?? 0;
    return version.deletedAt === null ? restoredAt : Math.max(version.deletedAt, restoredAt);
}

/** Just past the tombstone's era when this clock lags the deleter's, so a restore beats the delete it undoes. */
export function restoreStamp(row: { deletedAt: Date | null; restoredAt: Date | null }, now: Date): Date {
    const lifted = era({ deletedAt: toEpoch(row.deletedAt), restoredAt: toEpoch(row.restoredAt) });
    return new Date(Math.max(now.getTime(), lifted + 1));
}

/**
 * R1 then R2 from `docs/internals/convex-sync.md` §4. An exact `updatedAt` tie breaks on whether this device
 * still owes the row a push: overwriting an unsent edit would push the peer's value back under the local id.
 */
export function incomingWinsLocally(
    incoming: { updatedAt: number; deletedAt: number | null; restoredAt?: number | null },
    local: LocalVersion | null,
    localIsPending: boolean
): boolean {
    if (local === null) {
        return true;
    }
    // `appMeta` has no clock, so whether the key is still owed a push is the only signal.
    if (local.updatedAt === null) {
        return !localIsPending;
    }
    if (era(incoming) !== era(local)) {
        return era(incoming) > era(local);
    }
    const incomingDeleted = incoming.deletedAt !== null;
    const localDeleted = local.deletedAt !== null;
    if (incomingDeleted !== localDeleted) {
        return incomingDeleted;
    }
    if (incoming.updatedAt !== local.updatedAt) {
        return incoming.updatedAt > local.updatedAt;
    }
    return !localIsPending;
}

/** Breaks R3 ties on the id (no local `deviceId`); both devices hold the same pair and pick the same survivor. */
function keepsTheSlot(
    incoming: { updatedAt: number; localId: string },
    rival: { updatedAt: number; id: string }
): boolean {
    if (incoming.updatedAt !== rival.updatedAt) {
        return incoming.updatedAt > rival.updatedAt;
    }
    return incoming.localId > rival.id;
}

export interface ApplyResult {
    applied: number;
    tables: SyncedTable[];
}

const nothingApplied = (): ApplyResult => ({ applied: 0, tables: [] });

/** A meta key this build no longer syncs is not applied, or a peer could reverse this device's choice. */
function isReplicated(row: PulledRow): boolean {
    if (!Object.hasOwn(SYNCED_SPECS, row.table)) {
        return false;
    }
    const { syncedIds } = SYNCED_SPECS[row.table];
    return syncedIds === undefined || syncedIds.includes(row.localId);
}

const isMetaText = Schema.is(Schema.NullOr(Schema.String));

function holdsCorruptMeta(row: PulledRow): boolean {
    if (row.table !== "appMeta") {
        return false;
    }
    const value = row.fields.value ?? null;
    return !(isMetaText(value) && Meta.check(row.localId, value));
}

export const writePulledRows = Effect.fn("SyncCore.writePulledRows")(function* writePulledRows(
    db: Database,
    page: { rows: readonly PulledRow[]; cursor: number },
    now: Date,
    keepCursor: boolean
) {
    const touched = new Set<SyncedTable>();

    const replicated = page.rows.filter(isReplicated);
    const corrupt = replicated.filter(holdsCorruptMeta);
    if (corrupt.length > 0) {
        const keys = corrupt.map((row) => row.localId);
        yield* Effect.logWarning("[outlayr] app meta: pulled corrupt values skipped", { keys });
    }
    const usable = replicated.filter((row) => !corrupt.includes(row));

    const byTable = new Map<SyncedTable, PulledRow[]>();
    for (const row of usable) {
        const bucket = byTable.get(row.table) ?? [];
        bucket.push(row);
        byTable.set(row.table, bucket);
    }
    const pending = yield* outboxPending(db, byTable);

    const existing = new Map<SyncedTable, Map<string, Row>>(
        yield* Effect.all(
            [...byTable].map(([table, rows]) =>
                rowsById(
                    db,
                    table,
                    rows.map((row) => row.localId)
                ).pipe(Effect.map((found) => [table, found] as const))
            ),
            { concurrency: "unbounded" }
        )
    );

    const winners: PulledRow[] = [];
    for (const row of usable) {
        const local = existing.get(row.table)?.get(row.localId);
        const localVersion =
            local === undefined
                ? null
                : {
                      deletedAt: toEpoch(local.deletedAt),
                      restoredAt: toEpoch(local.restoredAt),
                      updatedAt: SYNCED_SPECS[row.table].clock === "row" ? (toEpoch(local.updatedAt) ?? 0) : null,
                  };
        const isPending = pending.has(`${row.table}\0${row.localId}`);
        if (incomingWinsLocally(row, localVersion, isPending)) {
            winners.push(row);
        }
    }

    const carriedLeads = new Map<string, number>();
    const retiring = winners.filter(
        (row) => row.table === "transactions" && (row.deletedAt !== null || row.fields.recurringType === 0)
    );
    if (retiring.length > 0) {
        const transactionWinners = winners.filter((row) => row.table === "transactions");
        for (const carrier of retiring) {
            const local = existing.get("transactions")?.get(carrier.localId);
            const lead = local?.reminderLeadDays;
            if (local === undefined || local.deletedAt != null || local.recurringType === 0 || !isWireEpoch(lead)) {
                continue;
            }
            for (const successor of transactionWinners) {
                const { date, recurringType } = successor.fields;
                if (
                    successor.deletedAt === null &&
                    isWireEpoch(recurringType) &&
                    recurringType > 0 &&
                    isWireEpoch(date) &&
                    successor.localId === occurrenceId(carrier.localId, DateTime.toDate(DateTime.makeUnsafe(date)))
                ) {
                    carriedLeads.set(successor.localId, lead);
                }
            }
        }
    }

    const replicatedVerbatim: PulledRow[] = [];
    // R3 resolution inside writeRow reads the budgets an earlier winner left live, so the winners must be
    // written one at a time.
    for (const row of winners) {
        const outcome = yield* writeRow(
            db,
            row,
            existing.get(row.table)?.get(row.localId),
            now,
            carriedLeads.get(row.localId)
        );
        if (outcome === "unchanged") {
            continue;
        }
        // An R3 rewrite is not what the server holds, so it stays queued and pushes the correction.
        if (outcome === "verbatim") {
            replicatedVerbatim.push(row);
        }
        touched.add(row.table);
    }

    // Cleared in the same transaction, so a pulled row is never queued to echo back to the server.
    const cleared = groupByTable(
        replicatedVerbatim.map((row) => ({
            localId: row.localId,
            tableName: row.table,
        }))
    );
    for (const [table, entries] of cleared) {
        for (const chunk of chunkRows(
            entries.map((entry) => entry.localId),
            ID_CHUNK
        )) {
            yield* query("write", () =>
                db.delete(outbox).where(and(eq(outbox.tableName, table), inArray(outbox.localId, chunk)))
            );
        }
    }

    // After the outbox clear, so these tombstones stay queued and reach the other device.
    if (yield* reconcileMainBudget(db, now)) {
        touched.add("mainBudget");
    }

    if (!keepCursor) {
        yield* setSyncCursor(db, page.cursor);
    }
    return { applied: winners.length, tables: [...touched] };
});

/**
 * `budgets.categoryId` is UNIQUE locally but not on the server, so R3 resolves at the write: both devices
 * tombstone the same loser, and R1 converges the account on one live budget per category.
 */
const resolveBudgetCategory = Effect.fn("SyncCore.resolveBudgetCategory")(function* resolveBudgetCategory(
    db: Database,
    row: PulledRow,
    now: Date
) {
    const { categoryId } = row.fields;
    if (row.deletedAt !== null || !isWireString(categoryId)) {
        return false;
    }

    const rivals = yield* query("read", () =>
        db
            .select({ id: budgets.id, updatedAt: budgets.updatedAt })
            .from(budgets)
            .where(and(eq(budgets.categoryId, categoryId), isNull(budgets.deletedAt)))
    );

    let incomingLoses = false;
    for (const rival of rivals) {
        if (rival.id === row.localId) {
            continue;
        }
        if (keepsTheSlot(row, { id: rival.id, updatedAt: rival.updatedAt.getTime() })) {
            yield* query("write", () =>
                db
                    .update(budgets)
                    .set({ categoryId: null, deletedAt: now, updatedAt: now })
                    .where(eq(budgets.id, rival.id))
            );
        } else {
            incomingLoses = true;
        }
    }
    return incomingLoses;
});

const resolveTagLink = Effect.fn("SyncCore.resolveTagLink")(function* resolveTagLink(
    db: Database,
    row: PulledRow,
    now: Date
) {
    const { tagId, transactionId } = row.fields;
    if (row.deletedAt !== null || !(isWireString(tagId) && isWireString(transactionId))) {
        return false;
    }

    const rivals = yield* query("read", () =>
        db
            .select({ id: transactionTags.id, updatedAt: transactionTags.updatedAt })
            .from(transactionTags)
            .where(
                and(
                    eq(transactionTags.transactionId, transactionId),
                    eq(transactionTags.tagId, tagId),
                    isNull(transactionTags.deletedAt)
                )
            )
    );

    let incomingLoses = false;
    for (const rival of rivals) {
        if (rival.id === row.localId) {
            continue;
        }
        if (keepsTheSlot(row, { id: rival.id, updatedAt: rival.updatedAt.getTime() })) {
            yield* query("write", () =>
                db
                    .update(transactionTags)
                    .set({ deletedAt: now, updatedAt: now })
                    .where(eq(transactionTags.id, rival.id))
            );
        } else {
            incomingLoses = true;
        }
    }
    return incomingLoses;
});

function retiresSchedule(values: Row): boolean {
    return values.deletedAt != null || values.recurringType === 0;
}

function changesNothing(local: Row | undefined, values: Row): boolean {
    return (
        local !== undefined &&
        Object.entries(values).every(([name, value]) => Object.is(toWireValue(value), toWireValue(local[name])))
    );
}

const writeRow = Effect.fn("SyncCore.writeRow")(function* writeRow(
    db: Database,
    row: PulledRow,
    local: Row | undefined,
    now: Date,
    carriedLead?: number
) {
    const spec = SYNCED_SPECS[row.table];

    const lostCategory = row.table === "budgets" && (yield* resolveBudgetCategory(db, row, now));
    // A NOT NULL `targetDate` an older peer cleared is written as a queued tombstone, converging both on deleted.
    const datelessGoal = row.table === "savingsGoals" && row.deletedAt === null && row.fields.targetDate == null;
    const lostTagPair = row.table === "transactionTags" && (yield* resolveTagLink(db, row, now));
    const rewritten = lostCategory || datelessGoal || lostTagPair;

    const values = {
        ...toLocalFields(spec, row.fields),
        [spec.id.name]: row.localId,
    } satisfies Row;
    if (spec.clock === "row") {
        values.deletedAt = rewritten ? now : toLocalDate(row.deletedAt);
        // Dropped by drizzle on a table without the column.
        values.restoredAt = toLocalDate(row.restoredAt ?? null);
        values.updatedAt = rewritten ? now : DateTime.toDate(DateTime.makeUnsafe(row.updatedAt));
    }
    if (lostCategory) {
        values.categoryId = null;
    }
    // Only detach the old key's file. A different file is a local replacement still waiting to upload.
    if (
        spec.photos?.dormant === false &&
        isWireString(local?.imageUri) &&
        isWireString(local.imageKey) &&
        local.imageKey !== values.imageKey &&
        !needsUpload(local.imageUri, local.imageKey)
    ) {
        values.imageUri = null;
    }
    if (row.table === "transactions" && retiresSchedule(values)) {
        // Device-local and absent from the wire, so the upsert would keep a reminder on a charge a peer settled.
        values.reminderLeadDays = null;
    }
    // The successor inherits the lead the retiring carrier held here, unless it already chose one.
    if (carriedLead !== undefined && (local === undefined || local.reminderLeadDays == null)) {
        values.reminderLeadDays = carriedLead;
    }
    if (!rewritten && changesNothing(local, values)) {
        return "unchanged" as const;
    }

    yield* Schema.decodeUnknownEffect(rowSchemaFor(row.table))(values).pipe(Effect.mapError(failedAt("write")));
    yield* query("write", () =>
        anyWriter(db).insert(spec.table).values(values).onConflictDoUpdate({ set: values, target: spec.id })
    );
    return rewritten ? ("rewritten" as const) : ("verbatim" as const);
});

/** A singleton by convention, not constraint, so unlike `budgets` it can hold two live rows. */
const reconcileMainBudget = Effect.fn("SyncCore.reconcileMainBudget")(function* reconcileMainBudget(
    db: Database,
    now: Date
) {
    const live = yield* query("read", () =>
        db
            .select({ id: mainBudget.id, updatedAt: mainBudget.updatedAt })
            .from(mainBudget)
            .where(isNull(mainBudget.deletedAt))
    );
    if (live.length < 2) {
        return false;
    }

    const survivor = live.reduce((best, row) =>
        keepsTheSlot(
            { localId: row.id, updatedAt: row.updatedAt.getTime() },
            { id: best.id, updatedAt: best.updatedAt.getTime() }
        )
            ? row
            : best
    );

    for (const row of live) {
        if (row.id === survivor.id) {
            continue;
        }
        yield* query("write", () =>
            db.update(mainBudget).set({ deletedAt: now, updatedAt: now }).where(eq(mainBudget.id, row.id))
        );
    }
    return true;
});

/**
 * A loan stays live when the writer that tombstoned its entry never knew about loans (bank void, web, MCP, an older
 * build). The entry's own stamp lets its undo lift both together. Only after the whole pull: a restored loan can
 * arrive a page before its restored entry.
 */
const sweepOrphanedLoans = Effect.fn("SyncCore.sweepOrphanedLoans")(function* sweepOrphanedLoans(
    db: Database,
    pulled: ApplyResult,
    now: Date
) {
    const dead = db
        .select({ id: transactions.id })
        .from(transactions)
        .where(and(eq(transactions.id, transfers.splitForId), isNotNull(transactions.deletedAt)));
    const swept = yield* query("write", () =>
        db
            .update(transfers)
            .set({
                deletedAt: sql`(SELECT ${transactions.deletedAt} FROM ${transactions} WHERE ${transactions.id} = ${transfers.splitForId})`,
                updatedAt: now,
            })
            .where(and(isNull(transfers.deletedAt), exists(dead)))
            .returning({ id: transfers.id })
    );
    return swept.length === 0 ? pulled : { ...pulled, tables: [...new Set([...pulled.tables, "transfers" as const])] };
});

/**
 * The entry is the authority on its date: a bank or web correction moves its live loans beside it. Each loan is
 * stamped one tick past its own `updatedAt`, so the automatic move loses to a later edit another device made.
 */
const alignLoans = Effect.fn("SyncCore.alignLoans")(function* alignLoans(db: Database, pulled: ApplyResult) {
    // A pull of loans alone realigns nothing, or two phones holding different dates would undo each other forever.
    if (!pulled.tables.includes("transactions")) {
        return pulled;
    }

    const moved = yield* transaction(
        db,
        // The read queues too: on the shared connection it would otherwise see a date from a save that rolls back.
        Effect.gen(function* write() {
            const misaligned = yield* query("read", () =>
                db
                    .select({
                        entryAmount: transactions.amount,
                        entryAmountUsd: transactions.amountUsd,
                        entryDate: transactions.date,
                        entryDay: transactions.day,
                        entryExchangeRate: transactions.exchangeRate,
                        entryMonth: transactions.month,
                        fromAmount: transfers.fromAmount,
                        fromCurrency: transfers.fromCurrency,
                        id: transfers.id,
                        toCurrency: transfers.toCurrency,
                        updatedAt: transfers.updatedAt,
                    })
                    .from(transfers)
                    .innerJoin(transactions, eq(transactions.id, transfers.splitForId))
                    .where(
                        and(
                            isNull(transfers.deletedAt),
                            isNull(transactions.deletedAt),
                            ne(transfers.date, transactions.date)
                        )
                    )
            );
            const ids: string[] = [];
            for (const loan of misaligned) {
                // Null included: any value `writeShares` would not write itself makes the next save reprice the loan.
                const fromAmountUsd = usdAtEntryRate(
                    {
                        amount: loan.entryAmount,
                        amountUsd: loan.entryAmountUsd,
                        exchangeRate: loan.entryExchangeRate,
                    },
                    loan.fromAmount
                );
                const [updated] = yield* query("write", () =>
                    db
                        .update(transfers)
                        .set({
                            date: loan.entryDate,
                            day: loan.entryDay,
                            fromAmountUsd,
                            month: loan.entryMonth,
                            updatedAt: new Date(loan.updatedAt.getTime() + 1),
                            ...(loan.toCurrency === loan.fromCurrency && { toAmountUsd: fromAmountUsd }),
                        })
                        // A save outside the transaction queue can land after the read, and keeps its whole row.
                        .where(
                            and(
                                eq(transfers.id, loan.id),
                                eq(transfers.updatedAt, loan.updatedAt),
                                isNull(transfers.deletedAt)
                            )
                        )
                        .returning({ id: transfers.id })
                );
                if (updated !== undefined) {
                    ids.push(updated.id);
                }
            }
            return ids;
        }),
        failedAt("transaction")
    );

    return moved.length === 0 ? pulled : { ...pulled, tables: [...new Set([...pulled.tables, "transfers" as const])] };
});

const settleLoans = Effect.fn("SyncCore.settleLoans")(function* settleLoans(
    db: Database,
    pulled: ApplyResult,
    now: Date
) {
    return yield* alignLoans(db, yield* sweepOrphanedLoans(db, pulled, now));
});

/**
 * Foreign keys go off for the batch: `seq` is last-modified order, so no page ordering resolves every reference.
 * Enforcement returns only if it was on, since `db/client.ts` leaves it off for a store holding orphans.
 */
export const applyPulledRows = Effect.fn("SyncCore.applyPulledRows")(function* applyPulledRows(
    db: Database,
    page: { rows: readonly PulledRow[]; cursor: number },
    now: Date = new Date(),
    { keepCursor = false }: { keepCursor?: boolean } = {}
) {
    if (page.rows.length === 0) {
        return nothingApplied();
    }

    return yield* withForeignKeysOff(
        db,
        transaction(db, writePulledRows(db, page, now, keepCursor), failedAt("transaction"))
    );
});

export const withForeignKeysOff = <A, E, R>(db: Database, body: Effect.Effect<A, E, R>) =>
    Effect.uninterruptible(
        Effect.gen(function* guarded() {
            const before = yield* Effect.try({
                catch: failedAt("foreignKeys"),
                try: () => db.all<{ foreign_keys: number }>(sql`PRAGMA foreign_keys`),
            });
            const wasOn = before[0]?.foreign_keys === 1;

            // A no-op inside a transaction, which is why it is issued out here.
            if (wasOn) {
                yield* Effect.try({
                    catch: failedAt("foreignKeys"),
                    try: () => db.run(sql`PRAGMA foreign_keys = OFF`),
                });
            }
            const running = yield* Effect.exit(body);
            if (wasOn) {
                yield* Effect.try({ catch: failedAt("foreignKeys"), try: () => db.run(sql`PRAGMA foreign_keys = ON`) });
            }
            return yield* running;
        })
    );

/** The cursor check stops a page that returns rows without advancing the watermark from replaying forever. */
const walkLog = Effect.fn("SyncCore.walkLog")(function* walkLog(
    db: Database,
    pull: PullFn,
    from: number,
    now: Date,
    scope?: RereadScope
) {
    const tables = scope?.tables;
    let cursor = from;
    let applied = 0;
    const touched = new Set<SyncedTable>();
    const fetchPage = (after: number) =>
        pull({ cursor: after, limit: PULL_PAGE_LIMIT, ...(tables && { tables }) }).pipe(
            Effect.mapError(failedAt("pull"))
        );

    for (;;) {
        const page = yield* fetchPage(cursor);
        // Not a caught-up page: returning here would let `pullAndApply` retire the re-read markers.
        if (page === null) {
            return yield* new SyncSignedOut();
        }
        if (page.rows.length === 0) {
            break;
        }
        if (scope?.repair) {
            for (const table of yield* repairUnsyncedRestores(db, page.rows)) {
                touched.add(table);
            }
        }
        const rows = page.rows.filter((row) => !scope?.markersOnly.has(row.table) || row.restoredAt != null);
        const result = yield* applyPulledRows(db, { ...page, rows }, now, { keepCursor: tables !== undefined });
        applied += result.applied;
        for (const table of result.tables) {
            touched.add(table);
        }
        if (page.cursor <= cursor) {
            break;
        }
        ({ cursor } = page);
        if (!page.hasMore) {
            break;
        }
    }
    return { applied, tables: [...touched] };
});

interface RereadScope {
    markersOnly: ReadonlySet<SyncedTable>;
    repair: boolean;
    tables: readonly SyncedTable[];
}

/** Where a build before `restoredAt` could restore, and so reject a peer's restore. */
const LEGACY_RESTORABLE = ["transactions", "transactionTags"] as const satisfies readonly SyncedTable[];

/**
 * Walks the log from this device's cursor, then any one-time re-read the migrations asked for. Never a cursor
 * reset: a full re-read would serve the server's tombstone for every row restored here before restores synced.
 */
export const pullAndApply = Effect.fn("SyncCore.pullAndApply")(function* pullAndApply(
    db: Database,
    pull: PullFn,
    now: Date = new Date()
) {
    if (!(yield* isSyncEnabled(db))) {
        return nothingApplied();
    }
    const main = yield* walkLog(db, pull, yield* getSyncCursor(db), now);
    const reread = yield* Meta.get(db, "syncReread").pipe(Effect.mapError(failedAt("read")));
    const restores = yield* Meta.get(db, "syncRestoresReread").pipe(Effect.mapError(failedAt("read")));
    if (reread === null && !restores) {
        return yield* settleLoans(db, main, now);
    }
    const named = reread?.split(",") ?? [];
    const whole = SYNCED_TABLES.filter((table) => named.includes(table));
    const markersOnly = restores ? LEGACY_RESTORABLE.filter((table) => !whole.includes(table)) : [];
    const tables = [...whole, ...markersOnly];
    const extra =
        tables.length === 0
            ? nothingApplied()
            : yield* walkLog(db, pull, 0, now, { markersOnly: new Set(markersOnly), repair: restores, tables });
    yield* Meta.remove(db, ["syncReread", "syncRestoresReread"]).pipe(Effect.mapError(failedAt("write")));
    const pulled = { applied: main.applied + extra.applied, tables: [...new Set([...main.tables, ...extra.tables])] };
    return yield* settleLoans(db, pulled, now);
});

const RESTORABLE = {
    installmentAllocations,
    installmentPlans,
    installments,
    outsidePayments,
    transactionTags,
    transactions,
    transfers,
} as const;

/**
 * Stamps restores made here before restores synced (live here, tombstoned on the server) so the next push carries
 * them. A row whose `updatedAt` never passed the delete came back via archive restore and is left alone.
 */
const repairUnsyncedRestores = Effect.fn("SyncCore.repairUnsyncedRestores")(function* repairUnsyncedRestores(
    db: Database,
    read: readonly PulledRow[]
) {
    const repaired: SyncedTable[] = [];
    yield* transaction(
        db,
        Effect.gen(function* write() {
            for (const [name, table] of Object.entries(RESTORABLE)) {
                // SAFETY: `RESTORABLE` is keyed by the synced table names it holds.
                const tableName = name as keyof typeof RESTORABLE;
                const tombstones = new Map(
                    read
                        .filter((row) => row.table === tableName && row.deletedAt !== null)
                        .map((row) => [row.localId, row])
                );
                if (tombstones.size === 0) {
                    continue;
                }
                const locals = yield* rowsById(db, tableName, [...tombstones.keys()]);
                for (const [id, served] of tombstones) {
                    const local = locals.get(id);
                    const updatedAt = toEpoch(local?.updatedAt);
                    if (
                        local === undefined ||
                        local.deletedAt != null ||
                        updatedAt === null ||
                        served.deletedAt === null ||
                        updatedAt <= served.deletedAt ||
                        era({ deletedAt: null, restoredAt: toEpoch(local.restoredAt) }) > era(served)
                    ) {
                        continue;
                    }
                    const stamp = restoreStamp(
                        {
                            deletedAt: toLocalDate(served.deletedAt),
                            restoredAt: toLocalDate(served.restoredAt ?? null),
                        },
                        DateTime.toDate(DateTime.makeUnsafe(updatedAt))
                    );
                    yield* query("write", () => db.update(table).set({ restoredAt: stamp }).where(eq(table.id, id)));
                    repaired.push(tableName);
                }
            }
        }),
        failedAt("transaction")
    );
    return repaired;
});

/** Push first, so a local edit reaches the server before the pull can hand back a peer's version of the row. */
export const runSync = Effect.fn("SyncCore.runSync")(function* runSync(
    db: Database,
    transport: { push: PushFn; pull: PullFn },
    now: Date = new Date()
) {
    const pushed = yield* drainOutbox(db, transport.push);
    // Read after the drain: a refused batch records the cap here, and a landed push clears it.
    const heldByLimit = yield* Meta.get(db, "syncHeldByLimit").pipe(Effect.mapError(failedAt("read")));
    const { applied, tables } = yield* pullAndApply(db, transport.pull, now);
    return { applied, heldByLimit, pushed, tables };
});
