import type { ImportPlan } from "@/lib/import-writes";

import type { ImportRecord } from "./store";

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
