import { getTableColumns, inArray } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import * as EffectRecord from "effect/Record";

import {
    accounts,
    appMeta,
    budgetPlans,
    budgets,
    categories,
    installmentAllocations,
    installmentPlans,
    installments,
    mainBudget,
    outsideMoves,
    outsidePayments,
    profiles,
    savingsGoals,
    tags,
    transactionAttachments,
    transactionPhotos,
    transactionSplits,
    transactions,
    transactionTags,
    transfers,
} from "@/db/schema";

import { SYNCED_META_NAMES } from "./app-meta-registry";

type WireDefault = boolean | number | string;

type ColumnName<T extends SQLiteTable> = keyof T["_"]["columns"] & string;

interface SyncedTableOptions<T extends SQLiteTable> {
    /**
     * Fallback when the wire omits a column (added after replication began) or sends null for a NOT NULL one.
     * Without it `toLocalFields` writes null, and a NOT NULL column then fails the whole pull transaction.
     */
    defaults?: Partial<Record<ColumnName<T>, WireDefault>>;
    deviceLocal?: readonly ColumnName<T>[];
    dormantPhotos?: true;
    /** Pulled but never pushed, so a client can't send a field a server without it would reject. */
    serverStamped?: readonly ColumnName<T>[];
    syncedIds?: readonly string[];
}

export interface PhotoTable {
    readonly dormant: boolean;
    readonly id: SQLiteColumn;
    readonly imageKey: SQLiteColumn;
    readonly imageUri: SQLiteColumn;
    readonly table: SQLiteTable;
}

export interface SyncedTableSpec<T extends SQLiteTable = SQLiteTable, Id extends SQLiteColumn = SQLiteColumn> {
    readonly clock: "none" | "row";
    readonly dates: readonly string[];
    readonly defaults: Readonly<Partial<Record<string, WireDefault>>>;
    /**
     * Must name exactly the columns of the Convex table in `packages/backend/confect/lib/syncTables.ts`. A missing
     * column replicates as silently absent, so `sync-engine-core.test.ts` checks this list against the schema.
     */
    readonly fields: readonly string[];
    readonly id: Id;
    readonly photos: PhotoTable | null;
    readonly pushed: readonly string[];
    readonly scope: SQL | undefined;
    readonly syncedIds: readonly string[] | undefined;
    readonly table: T;
}

const ENVELOPE = new Set(["deletedAt", "restoredAt", "updatedAt"]);

function synced<T extends SQLiteTable, Id extends SQLiteColumn>(
    table: T,
    id: Id,
    options: SyncedTableOptions<T> = {}
): SyncedTableSpec<T, Id> {
    const columns = getTableColumns(table);
    const notReplicated = new Set<string>([id.name, ...ENVELOPE, ...(options.deviceLocal ?? [])]);
    const { imageKey, imageUri } = columns;
    const fields = Object.keys(columns).filter((name) => !notReplicated.has(name));
    const serverStamped = new Set<string>(options.serverStamped);
    return {
        clock: "updatedAt" in columns ? "row" : "none",
        dates: Object.entries(columns)
            .filter(([, column]) => column.dataType === "object date")
            .map(([name]) => name),
        defaults: options.defaults ?? {},
        fields,
        id,
        photos:
            imageKey && imageUri ? { dormant: options.dormantPhotos === true, id, imageKey, imageUri, table } : null,
        pushed: fields.filter((name) => !serverStamped.has(name)),
        scope: options.syncedIds && inArray(id, [...options.syncedIds]),
        syncedIds: options.syncedIds,
        table,
    };
}

/** In restore order: with foreign keys enforced, a row written before the one it points at fails. */
export const SYNCED_SPECS = {
    categories: synced(categories, categories.id, { defaults: { customName: false } }),
    accounts: synced(accounts, accounts.id, { defaults: { kind: "asset" }, deviceLocal: ["imageUri"] }),
    transfers: synced(transfers, transfers.id, { serverStamped: ["createdBy"] }),
    transactions: synced(transactions, transactions.id, {
        // No `imageUri`: a peer cannot resolve the device-local path, nulls it, and pushes that null back over the
        // original photo. `imageKey` replicates; the bytes travel via `photos.ts`.
        deviceLocal: ["imageUri", "reminderLeadDays"],
        defaults: { uncleared: false, unreviewed: false },
        serverStamped: ["createdBy"],
    }),
    budgets: synced(budgets, budgets.id),
    mainBudget: synced(mainBudget, mainBudget.id),
    // After `categories`: a plan is one category's amount for one month.
    budgetPlans: synced(budgetPlans, budgetPlans.id),
    savingsGoals: synced(savingsGoals, savingsGoals.id, {
        // Start amounts default to 0, never null: null means unconvertible and would withhold the goal's progress.
        // `targetDate: 0` only lets a dateless goal be written as a tombstone (see `writeRow`).
        defaults: { startAmount: 0, startAmountUsd: 0, targetDate: 0 },
    }),
    tags: synced(tags, tags.id),
    transactionTags: synced(transactionTags, transactionTags.id),
    transactionPhotos: synced(transactionPhotos, transactionPhotos.id, {
        deviceLocal: ["imageUri"],
        dormantPhotos: true,
    }),
    transactionSplits: synced(transactionSplits, transactionSplits.id),
    // After `transactions`: an order points at its purchase entry.
    installmentPlans: synced(installmentPlans, installmentPlans.id),
    installments: synced(installments, installments.id),
    outsidePayments: synced(outsidePayments, outsidePayments.id),
    installmentAllocations: synced(installmentAllocations, installmentAllocations.id),
    outsideMoves: synced(outsideMoves, outsideMoves.id, { defaults: { adjustment: false } }),
    transactionAttachments: synced(transactionAttachments, transactionAttachments.id, { deviceLocal: ["imageUri"] }),
    profiles: synced(profiles, profiles.id, { deviceLocal: ["imageUri"] }),
    // Only the synced meta keys: the rest of `appMeta` is this phone's own, as in `replaceLocalFromAccount`.
    appMeta: synced(appMeta, appMeta.key, { syncedIds: SYNCED_META_NAMES }),
};

export type SyncedTable = keyof typeof SYNCED_SPECS;

export const SYNCED_TABLES = EffectRecord.keys(SYNCED_SPECS);
