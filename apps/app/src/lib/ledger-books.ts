import type { Doc } from "@outlayr/backend/convex/_generated/dataModel";
import type { LedgerRows } from "@outlayr/money/ledger-view";

export type RateRow = Omit<Doc<"exchangeRates">, "_id"> & {
    _id: string;
};

export interface LedgerBooks extends LedgerRows {
    accounts: readonly Doc<"accounts">[];
    appMeta: readonly Pick<Doc<"appMeta">, "key" | "value">[];
    budgetPlans: readonly Doc<"budgetPlans">[];
    budgets: readonly Doc<"budgets">[];
    categories: readonly Doc<"categories">[];
    exchangeRates: readonly RateRow[];
    installmentAllocations: readonly Doc<"installmentAllocations">[];
    installmentPlans: readonly Doc<"installmentPlans">[];
    installments: readonly Doc<"installments">[];
    mainBudget: readonly Doc<"mainBudget">[];
    outsideMoves: readonly Doc<"outsideMoves">[];
    outsidePayments: readonly Doc<"outsidePayments">[];
    savingsGoals: readonly Doc<"savingsGoals">[];
    transactionSplits: readonly Doc<"transactionSplits">[];
    transactions: readonly Doc<"transactions">[];
    transfers: readonly Doc<"transfers">[];
}
