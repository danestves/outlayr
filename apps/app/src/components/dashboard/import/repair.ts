import { liveCategories } from "@/lib/category-writes";
import type { ImportPlan } from "@/lib/import-writes";
import type { LedgerBooks } from "@/lib/ledger-books";

import type { ImportRecord, ImportSource } from "./store";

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
 * A repair that never settled true may have landed only part of its batch. Keeping the ids the synced ledger
 * holds lets Undo reach those rows and stops it deleting rows that never arrived.
 */
export function reconciledRepair(record: ImportRecord, present: SyncedIds): ImportRecord {
    return {
        ...record,
        createdCategoryIds: record.createdCategoryIds.filter((id) => present.categoryIds.has(id)),
        entryIds: record.entryIds.filter((id) => present.entryIds.has(id)),
        repairPending: false,
    };
}

/**
 * A failed plan whose rows partly landed has no record yet, so History and Undo never see them. This rebuilds it
 * from the ids the synced ledger holds; none present means nothing landed and there is no record to keep.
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
    if (entries.length === 0) {
        return null;
    }
    const landed = (id: string | null) => id !== null && present.accountIds.has(id);
    const record: ImportRecord = {
        accountIds: [
            ...new Set(
                entries.flatMap((entry) =>
                    entry.accountId !== null && present.accountIds.has(entry.accountId) ? [entry.accountId] : []
                )
            ),
        ],
        at: meta.at,
        createdAccountIds: plan.accounts.map((account) => account.id).filter(landed),
        createdCategoryIds: plan.categories.map((category) => category.id),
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
    return reconciledRepair(record, present);
}
