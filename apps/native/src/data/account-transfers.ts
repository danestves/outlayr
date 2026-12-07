import { and, desc, eq, getTableColumns, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import type { SpendDb } from "@/data/budget-spent";
import type { Database } from "@/db/client";
import { categories, transactions, transfers } from "@/db/schema";
import { toAccountTransferRow } from "@/domain/transfer-log-rows";
import type { TransferLogRow } from "@/domain/transfer-log-rows";

import { useAccounts } from "./accounts";
import { useLiveQuery } from "./live-query";
import { unsentInOutbox } from "./transactions-core";
import { useTransferFees } from "./transfer-log";

const entry = alias(transactions, "splitEntry");

function accountTransfersQuery(db: SpendDb, accountId: string) {
    return db
        .select({
            ...getTableColumns(transfers),
            categoryColor: categories.color,
            categoryEmoji: categories.emoji,
            categoryIcon: categories.icon,
            categoryName: categories.name,
            entryAmount: entry.amount,
            entryCategoryId: entry.categoryId,
            entryCurrency: entry.currency,
            entryCustomColor: entry.customColor,
            entryEmoji: entry.emoji,
            entryIcon: entry.icon,
            entryId: entry.id,
            entryImageColor: entry.imageColor,
            entryImageUri: entry.imageUri,
            entryLent:
                sql<number>`COALESCE((SELECT SUM("loan"."fromAmount") FROM "transfers" AS "loan" WHERE "loan"."splitForId" = ${entry.id} AND "loan"."deletedAt" IS NULL), 0)`.mapWith(
                    Number
                ),
            entryNote: entry.note,
            unsent: unsentInOutbox("transfers", transfers.id),
        })
        .from(transfers)
        .leftJoin(entry, and(eq(entry.id, transfers.splitForId), isNull(entry.deletedAt)))
        .leftJoin(categories, eq(categories.id, entry.categoryId))
        .where(
            and(
                isNull(transfers.deletedAt),
                or(eq(transfers.fromAccountId, accountId), eq(transfers.toAccountId, accountId)),
                // The payer's own list folds the loan into the expense; the person's list still shows it.
                or(isNull(entry.id), ne(transfers.fromAccountId, accountId))
            )
        )
        .orderBy(desc(transfers.day), desc(transfers.date));
}

export function useAccountTransfers(db: Database, accountId: string): TransferLogRow[] {
    const accounts = useAccounts(db);
    const rows = useLiveQuery([categories, transactions, transfers], () => accountTransfersQuery(db, accountId), [
        accountId,
    ]);
    const fees = useTransferFees(db);
    const byId = new Map(accounts.map((account) => [account.id, account]));
    return rows.map((row) => toAccountTransferRow(row, accountId, byId, fees));
}
