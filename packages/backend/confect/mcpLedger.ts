import { EntryKind } from "@outlayr/money/ledger-view";
import * as Schema from "effect/Schema";

export const McpUser = Schema.Struct({
    clientId: Schema.optional(Schema.String),
    connectionId: Schema.String,
    scopes: Schema.Array(Schema.String),
    userId: Schema.String,
});

export const RecentTransactionsInput = { limit: Schema.optional(Schema.Number) };

const RecentTransactionFields = {
    amount: Schema.Number,
    category: Schema.NullOr(Schema.String),
    currency: Schema.NullOr(Schema.String),
    date: Schema.String,
    kind: EntryKind,
    note: Schema.String,
};

export const RecentTransaction = Schema.Struct({
    ...RecentTransactionFields,
    id: Schema.String,
    version: Schema.Number,
});

export const RecentTransactions = Schema.mutable(Schema.Array(RecentTransaction));

export const SearchTransactionsInput = {
    accountId: Schema.optional(Schema.String),
    categoryId: Schema.optional(Schema.String),
    cursor: Schema.optional(Schema.String),
    from: Schema.optional(Schema.String),
    kind: Schema.optional(EntryKind),
    limit: Schema.optional(Schema.Number),
    maxAmount: Schema.optional(Schema.Number),
    minAmount: Schema.optional(Schema.Number),
    query: Schema.optional(Schema.String),
    tag: Schema.optional(Schema.String),
    to: Schema.optional(Schema.String),
};

export const SearchTransaction = Schema.Struct({
    ...RecentTransactionFields,
    account: Schema.NullOr(Schema.String),
    accountId: Schema.NullOr(Schema.String),
    categoryId: Schema.NullOr(Schema.String),
    id: Schema.String,
    tags: Schema.mutable(Schema.Array(Schema.String)),
    version: Schema.Number,
});

export const SearchTransactions = Schema.Struct({
    entries: Schema.mutable(Schema.Array(SearchTransaction)),
    nextCursor: Schema.NullOr(Schema.String),
});

export const EXPORT_ROW_LIMIT = 2000;
export const ExportCsvInput = { from: Schema.String, to: Schema.String };

export const ExportCsv = Schema.Struct({
    csv: Schema.String,
    rows: Schema.Number,
    truncated: Schema.Boolean,
});

export class InvalidExportRange extends Schema.TaggedError<InvalidExportRange>()("InvalidExportRange", {
    message: Schema.String,
}) {}

export const SpendingSummaryInput = { monthsAgo: Schema.optional(Schema.Number) };

export const SpendingTrendInput = {
    categoryId: Schema.optional(Schema.String),
    months: Schema.optional(Schema.Number),
};

export const SpendingTrend = Schema.Struct({
    currency: Schema.String,
    months: Schema.mutable(
        Schema.Array(Schema.Struct({ earned: Schema.Number, month: Schema.String, spent: Schema.Number }))
    ),
});

export const NetWorthHistoryInput = { months: Schema.optional(Schema.Number) };

export const NetWorthHistory = Schema.Struct({
    currency: Schema.String,
    months: Schema.mutable(
        Schema.Array(
            Schema.Struct({
                exact: Schema.Boolean,
                month: Schema.String,
                net: Schema.Number,
                owed: Schema.Number,
                owned: Schema.Number,
            })
        )
    ),
});

export const SpendingSummary = Schema.Struct({
    currency: Schema.String,
    from: Schema.String,
    income: Schema.Number,
    spent: Schema.Number,
    spentByCategory: Schema.mutable(Schema.Array(Schema.Struct({ amount: Schema.Number, category: Schema.String }))),
    to: Schema.String,
});

export const AccountBalance = Schema.Struct({
    balance: Schema.Number,
    balanceInMainCurrency: Schema.Number,
    currency: Schema.String,
    exact: Schema.Boolean,
    id: Schema.String,
    kind: Schema.String,
    name: Schema.String,
    version: Schema.Number,
});

export const AccountBalances = Schema.Struct({
    accounts: Schema.mutable(Schema.Array(AccountBalance)),
    currency: Schema.String,
    net: Schema.Number,
    owed: Schema.Number,
    owned: Schema.Number,
});

export const BudgetStanding = {
    configuredAmount: Schema.Number,
    configuredCurrency: Schema.NullOr(Schema.String),
    id: Schema.String,
    version: Schema.Number,
    carryOver: Schema.Number,
    effectiveLimit: Schema.Number,
    from: Schema.String,
    limit: Schema.Number,
    overBudget: Schema.Boolean,
    period: Schema.NullOr(Schema.String),
    remaining: Schema.Number,
    rollover: Schema.Boolean,
    spent: Schema.Number,
    to: Schema.String,
};

export const BudgetStatus = Schema.Struct({
    categories: Schema.mutable(
        Schema.Array(
            Schema.Struct({
                ...BudgetStanding,
                category: Schema.NullOr(Schema.String),
                categoryId: Schema.NullOr(Schema.String),
                name: Schema.NullOr(Schema.String),
                subcategories: Schema.mutable(Schema.Array(Schema.String)),
            })
        )
    ),
    currency: Schema.String,
    overall: Schema.NullOr(Schema.Struct({ ...BudgetStanding, name: Schema.NullOr(Schema.String) })),
});

export const UpcomingCharges = Schema.Struct({
    charges: Schema.mutable(
        Schema.Array(
            Schema.Struct({
                amount: Schema.Number,
                category: Schema.NullOr(Schema.String),
                currency: Schema.NullOr(Schema.String),
                endsOn: Schema.NullOr(Schema.String),
                kind: EntryKind,
                nextCharge: Schema.String,
                note: Schema.String,
                repeats: Schema.NullOr(Schema.Struct({ cadence: Schema.NullOr(Schema.String), every: Schema.Number })),
            })
        )
    ),
    currency: Schema.String,
    monthlyCost: Schema.mutable(
        Schema.Array(Schema.Struct({ amount: Schema.Number, currency: Schema.String, schedules: Schema.Number }))
    ),
});

export const SCAN_WINDOW = 500;
