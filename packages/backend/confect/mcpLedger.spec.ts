import { FunctionSpec, GroupSpec } from "@confect/core";

import {
    AccountBalances,
    BudgetStatus,
    ExportCsv,
    ExportCsvInput,
    McpUser,
    NetWorthHistory,
    NetWorthHistoryInput,
    RecentTransactions,
    RecentTransactionsInput,
    SearchTransactions,
    SearchTransactionsInput,
    SpendingSummary,
    SpendingSummaryInput,
    SpendingTrend,
    SpendingTrendInput,
    UpcomingCharges,
} from "./mcpLedger";

export default GroupSpec.make()
    .addFunction(
        FunctionSpec.internalQuery({
            name: "recentTransactions",
            args: () => ({ ...RecentTransactionsInput, user: McpUser }),
            returns: () => RecentTransactions,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "spendingSummary",
            args: () => ({ ...SpendingSummaryInput, user: McpUser }),
            returns: () => SpendingSummary,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "accountBalances",
            args: () => ({ user: McpUser }),
            returns: () => AccountBalances,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "budgetStatus",
            args: () => ({ user: McpUser }),
            returns: () => BudgetStatus,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "upcomingCharges",
            args: () => ({ user: McpUser }),
            returns: () => UpcomingCharges,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "searchTransactions",
            args: () => ({ ...SearchTransactionsInput, user: McpUser }),
            returns: () => SearchTransactions,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "exportCsv",
            args: () => ({ ...ExportCsvInput, user: McpUser }),
            returns: () => ExportCsv,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "spendingTrend",
            args: () => ({ ...SpendingTrendInput, user: McpUser }),
            returns: () => SpendingTrend,
        })
    )
    .addFunction(
        FunctionSpec.internalQuery({
            name: "netWorthHistory",
            args: () => ({ ...NetWorthHistoryInput, user: McpUser }),
            returns: () => NetWorthHistory,
        })
    );
