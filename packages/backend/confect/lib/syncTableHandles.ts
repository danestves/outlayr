import accountsTable from "../_generated/tables/accounts";
import appMetaTable from "../_generated/tables/appMeta";
import budgetPlansTable from "../_generated/tables/budgetPlans";
import budgetsTable from "../_generated/tables/budgets";
import categoriesTable from "../_generated/tables/categories";
import installmentAllocationsTable from "../_generated/tables/installmentAllocations";
import installmentPlansTable from "../_generated/tables/installmentPlans";
import installmentsTable from "../_generated/tables/installments";
import mainBudgetTable from "../_generated/tables/mainBudget";
import outsideMovesTable from "../_generated/tables/outsideMoves";
import outsidePaymentsTable from "../_generated/tables/outsidePayments";
import profilesTable from "../_generated/tables/profiles";
import savingsGoalsTable from "../_generated/tables/savingsGoals";
import tagsTable from "../_generated/tables/tags";
import transactionAttachmentsTable from "../_generated/tables/transactionAttachments";
import transactionPhotosTable from "../_generated/tables/transactionPhotos";
import transactionsTable from "../_generated/tables/transactions";
import transactionSplitsTable from "../_generated/tables/transactionSplits";
import transactionTagsTable from "../_generated/tables/transactionTags";
import transfersTable from "../_generated/tables/transfers";
import type { SyncedTable } from "./syncTables";

// Sync picks its table at runtime, and Confect reads and writes only through bound table handles.
export const SYNCED_TABLE_HANDLES = {
    accounts: accountsTable,
    appMeta: appMetaTable,
    budgetPlans: budgetPlansTable,
    budgets: budgetsTable,
    categories: categoriesTable,
    installmentAllocations: installmentAllocationsTable,
    installmentPlans: installmentPlansTable,
    installments: installmentsTable,
    mainBudget: mainBudgetTable,
    outsideMoves: outsideMovesTable,
    outsidePayments: outsidePaymentsTable,
    profiles: profilesTable,
    savingsGoals: savingsGoalsTable,
    tags: tagsTable,
    transactionAttachments: transactionAttachmentsTable,
    transactionPhotos: transactionPhotosTable,
    transactionSplits: transactionSplitsTable,
    transactionTags: transactionTagsTable,
    transactions: transactionsTable,
    transfers: transfersTable,
} as const satisfies { readonly [Table in SyncedTable]: { readonly tableName: Table } };

export type SyncedHandle = (typeof SYNCED_TABLE_HANDLES)[SyncedTable];
