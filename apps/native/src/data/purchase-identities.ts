import { eq, isNull } from "drizzle-orm";

import type { Database } from "@/db/client";
import { installmentPlans, transactions } from "@/db/schema";
import { resolveTransactionIdentity } from "@/domain/transaction-identity";
import type { TransactionIdentity } from "@/domain/transaction-identity";

import { useCategoryMeta } from "./categories";
import { useLiveQuery } from "./live-query";

export interface PurchaseIdentity extends TransactionIdentity {
    imageUri: string | null;
}

/** The identity a cuota borrows from the purchase it came from, keyed by that purchase's id. */
export function usePurchaseIdentities(db: Database): ReadonlyMap<string, PurchaseIdentity> {
    const planLinks = useLiveQuery(installmentPlans, () =>
        db
            .select({ transactionId: installmentPlans.transactionId })
            .from(installmentPlans)
            .where(isNull(installmentPlans.deletedAt))
    );
    const rows = useLiveQuery(
        transactions,
        () =>
            db
                .select({
                    categoryId: transactions.categoryId,
                    customColor: transactions.customColor,
                    emoji: transactions.emoji,
                    icon: transactions.icon,
                    id: transactions.id,
                    imageColor: transactions.imageColor,
                    imageUri: transactions.imageUri,
                })
                .from(transactions)
                .innerJoin(installmentPlans, eq(installmentPlans.transactionId, transactions.id))
                .where(isNull(installmentPlans.deletedAt)),
        [planLinks]
    );
    const meta = useCategoryMeta(db);
    const byId = new Map<string, PurchaseIdentity>();
    for (const row of rows) {
        const category = row.categoryId === null ? undefined : meta.get(row.categoryId);
        byId.set(row.id, {
            ...resolveTransactionIdentity({
                categoryColor: category?.color ?? null,
                categoryEmoji: category?.emoji ?? null,
                categoryIcon: category?.icon ?? null,
                customColor: row.customColor,
                emoji: row.emoji,
                icon: row.icon,
                imageColor: row.imageColor,
            }),
            imageUri: row.imageUri,
        });
    }
    return byId;
}
