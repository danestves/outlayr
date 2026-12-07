import type { AccountKind } from "@outlayr/money/account-kind";
import type { CanonicalCategoryName } from "@outlayr/money/contract";
import type { OffsetAt } from "@outlayr/money/ledger-zone";

import type { ImportApp } from "./import-app";

export type CategoryPreset = CanonicalCategoryName<"expense" | "income">;

/**
 * Rows from a source app (Money Manager, Rial, Tu Caja, Bluecoins, Money Pro), in major units and resolved currencies.
 * Deleted rows are kept, flagged.
 */
export interface SourceAccount {
    uid: string;
    title: string;
    /** The source app's own icon name, e.g. `credit_card`. */
    mmIcon: string | null;
    /** `#RRGGBB`, from the ARGB int. */
    mmColor: string | null;
    currency: string;
    /** Hidden in the source app (`isActive = 0` in Money Manager). */
    hidden: boolean;
    removed: boolean;
    /** The source app's cached balance; null when the export has none. */
    storedBalance: number | null;
    /** The starting balance the source records outside its movements, in the account's currency. */
    openingBalance?: number;
    /** `YYYY-MM-DD` the opening balance was recorded. */
    openingDay?: string;
    position: number;
}

export interface SourceCategory {
    uid: string;
    title: string;
    income: boolean;
    mmIcon: string | null;
    mmColor: string | null;
    removed: boolean;
    /** Monthly limit in the backup's default currency; null when unset. */
    limit: number | null;
    position: number;
    /** The category it sits under in the source app; flat exports have none. */
    parentUid: string | null;
}

export interface SourceEntry {
    uid: string;
    income: boolean;
    /** Local calendar day, `YYYY-MM-DD`. */
    day: string;
    /** When the source wrote it, epoch ms; orders entries within a day. */
    createdAt: number;
    /** The amount as entered, always positive. */
    amount: number;
    currency: string;
    /** The same money in the account's currency, when the source recorded it. */
    accountAmount: number | null;
    /** The same money in the backup's default currency. */
    defaultAmount: number | null;
    accountUid: string | null;
    categoryUid: string | null;
    note: string;
}

export interface SourceTransfer {
    uid: string;
    day: string;
    createdAt: number;
    fromAccountUid: string | null;
    toAccountUid: string | null;
    fromAmount: number;
    fromCurrency: string;
    toAmount: number;
    toCurrency: string;
    note: string;
}

export interface ImportSnapshot {
    version: number;
    defaultCurrency: string;
    accounts: SourceAccount[];
    categories: SourceCategory[];
    /** Live entries only. */
    entries: SourceEntry[];
    transfers: SourceTransfer[];
    removedEntryCount: number;
    reminderCount: number;
    /** Rows of a source export that could not be read, such as an unknown movement type. */
    unreadRowCount: number;
}

/** What the import needs to know about the Outlayr ledger it lands in. */
export interface OutlayrLedgerState {
    /** The localized name of a preset category. */
    presetLabel: (preset: string) => string;
    currency: string;
    currencyChosen: boolean;
    accounts: readonly { id: string; name: string; currency: string; kind: AccountKind }[];
    categories: readonly {
        id: string;
        name: string;
        income: boolean;
        parentId: string | null;
        icon: string | null;
        color: string | null;
        preset: string | null;
        customName: boolean;
    }[];
    budgetCategoryIds: readonly string[];
    /** Days are read and written on the ledger's wall clock, not the process clock. */
    offsetAt: OffsetAt;
    /** Live entries; `date` is epoch ms. */
    entries: readonly {
        accountId: string | null;
        date: number;
        amount: number;
        currency: string;
        income: boolean;
    }[];
}

export type AccountGroup = "open" | "hidden" | "deleted";

export interface AccountView {
    uid: string;
    title: string;
    group: AccountGroup;
    currency: string;
    /** Outlayr category-icon registry key. */
    icon: string;
    /** Outlayr palette color. */
    color: string;
    entryCount: number;
    balance: number | null;
    suggestedKind: AccountKind;
}

export interface CategoryView {
    uid: string;
    title: string;
    income: boolean;
    icon: string;
    color: string;
    entryCount: number;
    /** Sum of its entries' default-currency amounts. */
    total: number;
    limit: number | null;
}

export interface TransferPair {
    outUid: string;
    inUid: string;
    day: string;
    fromAccountUid: string;
    toAccountUid: string;
    amount: number;
    currency: string;
}

export interface BalanceGap {
    accountUid: string;
    currency: string;
    stored: number;
    computed: number;
}

export interface ImportOverlap {
    /** First local day Outlayr has an entry on, `YYYY-MM-DD`. */
    outlayrFirstDay: string;
    mmEntries: number;
    outlayrEntries: number;
}

export interface ImportAnalysis {
    entryCount: number;
    expenseCount: number;
    incomeCount: number;
    transferCount: number;
    firstDay: string | null;
    lastDay: string | null;
    perYear: readonly { year: number; count: number }[];
    accounts: readonly AccountView[];
    categories: readonly CategoryView[];
    /** Entries whose account was deleted in the source app, or is missing. */
    orphanedEntryCount: number;
    uncategorized: { expense: number; income: number; pairs: readonly TransferPair[] };
    currencies: readonly string[];
    removedEntryCount: number;
    removedAccountCount: number;
    reminderCount: number;
    unreadRowCount: number;
    /** Null when the Outlayr ledger has no entry inside the backup's range. */
    overlap: ImportOverlap | null;
}

export type AccountTarget =
    | { kind: "new"; accountKind: AccountKind }
    /** Joins another source account in this import (same currency). */
    | { kind: "merge"; intoUid: string }
    /** Joins an account already in Outlayr (same currency). */
    | { kind: "existing"; accountId: string }
    | { kind: "skip" };

export type CategoryTarget =
    | { kind: "existing"; categoryId: string }
    | { kind: "preset"; presetName: string }
    | { kind: "new" }
    /**
     * A subcategory named after the source category, under an existing category or another
     * category's target.
     */
    | { kind: "sub"; parent: { categoryId: string } | { presetName: string } | { mmUid: string } }
    | { kind: "skip" };

export type UncategorizedChoice = "leave" | "review" | "other";

export type StartChoice = { kind: "all" } | { kind: "cutoff" } | { kind: "skipMatches" };

export interface ImportChoices {
    accounts: Record<string, AccountTarget>;
    categoryMode: "match" | "keep";
    categories: Record<string, CategoryTarget>;
    pairsAsTransfers: boolean;
    uncategorized: UncategorizedChoice;
    /** Source category uid → whether its limit becomes a monthly budget. */
    budgets: Record<string, boolean>;
    /**
     * Source account uid → whether the opening balance is set to land on the source's balance.
     * An absent entry means matched.
     */
    matchBalances: Record<string, boolean>;
    start: StartChoice;
}

export interface PlannedAccount {
    key: string;
    name: string;
    currency: string;
    kind: AccountKind;
    icon: string;
    color: string;
    initialBalance: number;
    initialBalanceDate: Date;
    /** Set when the account already exists in Outlayr; nothing is created. */
    existingId: string | null;
    /** Apply only sees the plan, so the folded source balance travels with the account. */
    expectedBalance: number | null;
}

export interface PlannedCategory {
    key: string;
    name: string;
    income: boolean;
    icon: string;
    color: string;
    /** Another planned category's key, or an existing Outlayr category id. */
    parent: { key: string } | { categoryId: string } | null;
    existingId: string | null;
    preset?: CategoryPreset | null;
    renamesExisting?: boolean;
}

export interface PlannedBudget {
    categoryKey: string;
    amount: number;
}

export interface PlannedEntry {
    accountKey: string | null;
    categoryKey: string | null;
    amount: number;
    currency: string;
    date: Date;
    income: boolean;
    note: string;
    /** Currency per USD; null lets Outlayr resolve the official rate. */
    exchangeRate: number | null;
    unreviewed: boolean;
}

export interface PlannedTransfer {
    fromAccountKey: string;
    toAccountKey: string;
    fromAmount: number;
    fromCurrency: string;
    toAmount: number;
    toCurrency: string;
    date: Date;
    note: string;
}

export interface ImportPlan {
    /** Set when the ledger has no chosen currency yet: the backup's default becomes it. */
    ledgerCurrency: string | null;
    accounts: PlannedAccount[];
    categories: PlannedCategory[];
    budgets: PlannedBudget[];
    entries: PlannedEntry[];
    transfers: PlannedTransfer[];
}

/** Everything one import created, kept so "Undo import" removes exactly that. */
export interface ImportRecord {
    /** Missing on records written before other apps could be imported, which were all Money Manager. */
    app?: ImportApp;
    importedAt: number;
    accountIds: string[];
    categoryIds: string[];
    budgetIds: string[];
    transactionIds: string[];
    transferIds: string[];
    /** Planned account key → Outlayr id, created or existing. */
    accountKeys: Record<string, string>;
    /** The source's balance per Outlayr account id, in that account's currency. */
    expectedBalances: Record<string, number>;
    /** Accounts whose opening balance was set so they land on the source's balance. */
    adjustedAccountIds: string[];
    renamedCategories?: { id: string; previous: string; imported: string }[];
}

export interface BalanceCheck {
    accountId: string;
    name: string;
    currency: string;
    icon: string | null;
    color: string | null;
    balance: number;
    expected: number;
    matches: boolean;
    /** The opening balance was set to make it match. */
    adjusted: boolean;
}

export interface UndoCounts {
    accounts: number;
    budgets: number;
    categories: number;
    transactions: number;
    transfers: number;
}
