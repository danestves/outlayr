import { installmentAllocations } from "@outlayr/money/installment-allocations";

import type { LedgerBooks } from "./ledger-books";

const at = (value: number | null) => (value === null ? null : new Date(value));

export function effectiveAllocations(
    books: Pick<LedgerBooks, "accounts" | "installmentAllocations" | "installmentPlans" | "transfers">
) {
    const currencyOf = new Map(books.accounts.map((account) => [account.localId, account.currency]));
    return installmentAllocations(
        books.installmentPlans.map((plan) => ({
            accountId: plan.accountId,
            currency: currencyOf.get(plan.accountId),
            deletedAt: at(plan.deletedAt),
            id: plan.localId,
        })),
        books.transfers.map((row) => ({
            date: new Date(row.date),
            deletedAt: at(row.deletedAt),
            fromAccountId: row.fromAccountId,
            id: row.localId,
            installmentPlanId: row.installmentPlanId ?? null,
            toAccountId: row.toAccountId,
            toAmount: row.toAmount,
            toCurrency: row.toCurrency,
        })),
        books.installmentAllocations.map((row) => ({
            amount: row.amount,
            dateCreated: new Date(row.dateCreated),
            deletedAt: at(row.deletedAt),
            id: row.localId,
            planId: row.planId,
            transferId: row.transferId,
        }))
    );
}
