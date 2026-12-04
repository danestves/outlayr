import { liveCategories } from "@/lib/category-writes";
import type { AccountChoice } from "@/lib/import-plan";
import type { ImportPlan } from "@/lib/import-writes";
import type { LedgerBooks } from "@/lib/ledger-books";

import type { ImportRecord, ImportSource } from "./store";

/** Record ids whose commit has not settled, so a reconcile cannot treat a partial batch as final. */
const inFlight = new Set<string>();

export const isInFlight = (id: string) => inFlight.has(id);

/** Holds a record out of reconcile until the returned release runs when its commit settles. */
export function markInFlight(id: string) {
    inFlight.add(id);
    return () => {
        inFlight.delete(id);
    };
}

/**
 * The ids a repair may have written, kept before the commit so Undo covers a batch that dies midway. Sums stay
 * untouched: a row that never landed must not show as written.
 */
export function attemptedRepair(record: ImportRecord, plan: ImportPlan): ImportRecord {
    return {
        ...record,
        accountIds: [
            ...new Set([
                ...record.accountIds,
                ...plan.entries.flatMap((entry) => (entry.accountId === null ? [] : [entry.accountId])),
            ]),
        ],
        createdAccountIds: [...new Set([...record.createdAccountIds, ...plan.accounts.map((account) => account.id)])],
        createdCategoryIds: [
            ...new Set([...record.createdCategoryIds, ...plan.categories.map((category) => category.id)]),
        ],
        entryIds: [...new Set([...record.entryIds, ...plan.entries.map((entry) => entry.id)])],
        repairPending: true,
    };
}

export interface SyncedIds {
    accountIds: ReadonlySet<string>;
    categoryIds: ReadonlySet<string>;
    entryIds: ReadonlySet<string>;
}

/** What the ledger the browser has synced actually holds. */
export function syncedIds(books: Pick<LedgerBooks, "accounts" | "categories" | "transactions">): SyncedIds {
    return {
        accountIds: new Set(books.accounts.filter((row) => row.deletedAt === null).map((row) => row.localId)),
        categoryIds: new Set(liveCategories(books.categories).map((row) => row.localId)),
        entryIds: new Set(books.transactions.filter((row) => row.deletedAt === null).map((row) => row.localId)),
    };
}

/**
 * A repair that never settled true may have landed only part of its batch. Its ids stay so Undo can reach any
 * row that arrived; Undo itself deletes only rows the ledger holds.
 */
export function reconciledRepair(record: ImportRecord): ImportRecord {
    return { ...record, repairPending: false };
}

/**
 * An undo that never settled true may still have live rows. A live id means it did not finish, so the user can
 * undo again; otherwise only the pending flag remains.
 */
export function reconciledUndo(record: ImportRecord, present: SyncedIds): Partial<ImportRecord> {
    const live = record.entryIds.some((id) => present.entryIds.has(id));
    return live ? { undoPending: false, undoneAt: null } : { undoPending: false };
}

/**
 * A failed plan whose rows partly landed has no record yet, so History and Undo never see them. This rebuilds it
 * from the ids the synced ledger holds; only none of its accounts, categories and entries means no record to keep.
 */
export function recoveredImport(
    plan: ImportPlan,
    meta: {
        at: number;
        currency: string;
        duplicates: number;
        id: string;
        name: string;
        source: ImportSource;
        statement: ImportRecord["statement"];
    },
    present: SyncedIds
): ImportRecord | null {
    const entries = plan.entries.filter((entry) => present.entryIds.has(entry.id));
    const createdAccountIds = plan.accounts.map((account) => account.id).filter((id) => present.accountIds.has(id));
    const createdCategoryIds = plan.categories
        .map((category) => category.id)
        .filter((id) => present.categoryIds.has(id));
    if (entries.length === 0 && createdAccountIds.length === 0 && createdCategoryIds.length === 0) {
        return null;
    }
    const record: ImportRecord = {
        accountIds: [
            ...new Set(
                entries.flatMap((entry) =>
                    entry.accountId !== null && present.accountIds.has(entry.accountId) ? [entry.accountId] : []
                )
            ),
        ],
        at: meta.at,
        createdAccountIds,
        createdCategoryIds,
        currency: meta.currency,
        duplicates: meta.duplicates,
        entryIds: entries.map((entry) => entry.id),
        id: meta.id,
        in: entries.filter((entry) => entry.income).reduce((sum, entry) => sum + entry.amount, 0),
        inCount: entries.filter((entry) => entry.income).length,
        name: meta.name,
        out: entries.filter((entry) => !entry.income).reduce((sum, entry) => sum + entry.amount, 0),
        outCount: entries.filter((entry) => !entry.income).length,
        repairPending: false,
        source: meta.source,
        statement: meta.statement,
        undoPending: false,
        undoneAt: null,
    };
    return reconciledRepair(record);
}

export interface RepairTargets {
    /** Where the first write sent each account-column value, with "" for rows with no account text. */
    accountOf: ReadonlyMap<string, string | null>;
    accountChoices: ReadonlyMap<string, AccountChoice>;
    intoAccountId: string | null;
    /** Accounts an earlier repair created, by the account-column value that made them. */
    madeAccounts: ReadonlyMap<string, string>;
}

/** The account a repaired row lands in, so it takes that account's currency as its siblings did. */
export function repairDestination(account: string | null, targets: RepairTargets): string | null {
    if (account === null) {
        return targets.accountOf.get("") ?? targets.intoAccountId;
    }
    const landed = targets.accountOf.get(account) ?? targets.madeAccounts.get(account);
    if (landed) {
        return landed;
    }
    const choice = targets.accountChoices.get(account);
    return choice?.kind === "existing" ? choice.id : null;
}
