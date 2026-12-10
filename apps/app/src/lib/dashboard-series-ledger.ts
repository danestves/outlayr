import type { ExpenseContribution } from "@outlayr/money/budget-spent";
import { decimalsFor } from "@outlayr/money/currency";
import { rateTableOf, settingsOf, zoneOf, bySeq } from "@outlayr/money/ledger-view";
import type { LedgerOpening } from "@outlayr/money/ledger-view";
import { DAY_MS, dayStart, isoDay, wall, wallMidnight } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";
import { lastBy } from "@outlayr/money/memo";
import { roundMoney } from "@outlayr/money/round";
import { partsByEntry, rowsByPart } from "@outlayr/money/split";
import { valueDatedRowsIn } from "@outlayr/money/valuation";
import type { RateTable } from "@outlayr/money/valuation";

import type { LedgerBooks } from "./ledger-books";

export const UNCATEGORIZED_ID = "uncategorized";
export const UNCATEGORIZED_NAME = "Uncategorized";
export const NEUTRAL_COLOR = "#767676";

export interface LedgerRow {
    accountId: string | null;
    amount: number;
    at: number;
    categoryId: string | null;
    day: string;
    feeFor: string | null;
    id: string;
    income: boolean;
    note: string;
    original: number;
    parentId: string | null;
    topId: string;
}

export interface LedgerTransfer {
    amount: number;
    arrived: number;
    arrivedCurrency: string;
    at: number;
    day: string;
    fromId: string;
    id: string;
    sent: number;
    sentCurrency: string;
    toId: string;
}

export interface LedgerCategory {
    color: string;
    id: string;
    name: string;
}

export interface BudgetTarget extends LedgerCategory {
    topId: string;
}

export interface Expense extends ExpenseContribution {
    day: string;
}

export interface Ledger {
    accounts: ReadonlyMap<string, { currency: string; name: string }>;
    books: LedgerBooks;
    budgetTargets: ReadonlyMap<string, BudgetTarget>;
    categories: ReadonlyMap<string, LedgerCategory>;
    currency: string;
    expensesByCategory: ReadonlyMap<string, readonly Expense[]>;
    firstDayOfMonth: number;
    firstWeekday: number;
    now: number;
    offsetAt: (instant: number) => number;
    opening: LedgerOpening | null;
    parts: readonly LedgerRow[];
    rates: ReturnType<typeof rateTableOf>;
    rows: readonly LedgerRow[];
    today: string;
    transfers: readonly LedgerTransfer[];
    upcoming: readonly LedgerRow[];
    upcomingParts: readonly LedgerRow[];
}

/** Live and not archived, in the user's order: the accounts that count toward net worth and fill pickers. */
export const openAccounts = (books: Pick<LedgerBooks, "accounts">) =>
    books.accounts
        .filter((row) => row.deletedAt === null && (row.archivedAt ?? null) === null)
        .toSorted((a, b) => a.sortOrder - b.sortOrder);

export const startOfDay = (ledger: Pick<Ledger, "offsetAt">, day: string) =>
    dayStart(wallMidnight(day), ledger.offsetAt);

export const endOfDay = (ledger: Pick<Ledger, "offsetAt">, day: string) =>
    dayStart(wallMidnight(day) + DAY_MS, ledger.offsetAt) - 1;

type Entry = LedgerBooks["transactions"][number];
type Unfiled = Omit<LedgerRow, "parentId" | "topId">;

const unfiled = (row: Entry, amount: number, offsetAt: OffsetAt): Unfiled => ({
    accountId: row.accountId ?? null,
    amount,
    at: row.date,
    categoryId: row.categoryId,
    day: isoDay(row.date, offsetAt(row.date)),
    feeFor: row.feeForId ?? row.transferId ?? null,
    id: row.localId,
    income: row.income,
    note: row.note,
    original: row.amount,
});

// Valuing every entry is the expensive stage, so it reads only what a value depends on.
const valuedEntries = lastBy(
    (
        transactions: LedgerBooks["transactions"],
        rates: RateTable,
        currency: string,
        offsetAt: OffsetAt,
        now: number
    ) => {
        const live = transactions.filter((row) => row.deletedAt === null).toSorted(bySeq);
        const happened = live.filter((row) => row.date <= now);
        const later = live
            .filter((row) => row.date > now && (row.transferId ?? null) === null)
            .toSorted((a, b) => a.date - b.date || a.seq - b.seq);
        const values = valueDatedRowsIn(
            happened.map((row) => ({ ...row, date: new Date(row.date) })),
            currency,
            rates
        );
        const laterValues = valueDatedRowsIn(
            later.map((row) => ({ ...row, date: new Date(row.date) })),
            currency,
            rates
        );
        return {
            offsetAt,
            rows: happened.map((row, index) => unfiled(row, values[index] ?? 0, offsetAt)),
            upcoming: later.map((row, index) => unfiled(row, laterValues[index] ?? 0, offsetAt)),
        };
    }
);

const filedEntries = lastBy(
    (
        valued: ReturnType<typeof valuedEntries>,
        categoryRows: LedgerBooks["categories"],
        transactionSplits: LedgerBooks["transactionSplits"]
    ) => {
        const { offsetAt } = valued;
        const filed = new Map(categoryRows.filter((row) => row.deletedAt === null).map((row) => [row.localId, row]));
        const categories = new Map<string, LedgerCategory>([
            [UNCATEGORIZED_ID, { color: NEUTRAL_COLOR, id: UNCATEGORIZED_ID, name: UNCATEGORIZED_NAME }],
        ]);
        const categoryFields = (categoryId: string | null) => {
            const category = categoryId ? filed.get(categoryId) : undefined;
            const top = category?.parentId ? filed.get(category.parentId) : category;
            if (top && !categories.has(top.localId)) {
                categories.set(top.localId, {
                    color: top.color ?? NEUTRAL_COLOR,
                    id: top.localId,
                    name: top.name ?? UNCATEGORIZED_NAME,
                });
            }
            return { categoryId, parentId: category?.parentId ?? null, topId: top?.localId ?? UNCATEGORIZED_ID };
        };
        const file = (row: Unfiled): LedgerRow => ({ ...row, ...categoryFields(row.categoryId) });
        const rows = valued.rows.map(file);
        const upcoming = valued.upcoming.map(file);
        const splits = partsByEntry(transactionSplits);
        // Splits weigh the valued amount and the native amount the same way, so each part keeps both.
        const expandParts = (entries: readonly LedgerRow[]): LedgerRow[] =>
            rowsByPart(
                entries.map((row) => ({ ...row, amountUsd: row.original })),
                splits,
                (row) => row.id
            ).map(({ amountUsd, ...row }): LedgerRow => ({
                ...row,
                ...categoryFields(row.categoryId),
                original: amountUsd,
            }));
        const parts = expandParts(rows);
        const upcomingParts = expandParts(upcoming);
        const expensesByCategory = new Map<string, Expense[]>();
        for (const row of parts) {
            if (row.income) {
                continue;
            }
            const expense: Expense = {
                amount: row.amount,
                categoryId: row.categoryId,
                date: wall(row.at, offsetAt(row.at)),
                day: row.day,
                parentId: row.parentId,
            };
            for (const id of new Set([row.categoryId, row.parentId])) {
                if (id !== null) {
                    const same = expensesByCategory.get(id);
                    if (same) {
                        same.push(expense);
                    } else {
                        expensesByCategory.set(id, [expense]);
                    }
                }
            }
        }
        return { categories, expensesByCategory, filed, parts, rows, upcoming, upcomingParts };
    }
);

const budgetedCategories = lastBy((entries: ReturnType<typeof filedEntries>, budgets: LedgerBooks["budgets"]) => {
    const { filed } = entries;
    // A copy, so the entries stage keeps its own map when only budgets change.
    const categories = new Map(entries.categories);
    const budgetTargets = new Map<string, BudgetTarget>();
    for (const budget of budgets) {
        const row = budget.deletedAt === null && budget.categoryId !== null ? filed.get(budget.categoryId) : undefined;
        if (!row) {
            continue;
        }
        const parent = row.parentId === null ? undefined : filed.get(row.parentId);
        const top = parent ?? row;
        const topCategory = {
            color: top.color ?? NEUTRAL_COLOR,
            id: top.localId,
            name: top.name ?? UNCATEGORIZED_NAME,
        };
        const orphaned = row.parentId !== null && !parent;
        if (!orphaned && !categories.has(top.localId)) {
            categories.set(top.localId, topCategory);
        }
        budgetTargets.set(row.localId, {
            color: row.color ?? topCategory.color,
            id: row.localId,
            name: row.name ?? UNCATEGORIZED_NAME,
            topId: orphaned ? UNCATEGORIZED_ID : top.localId,
        });
    }
    return { budgetTargets, categories };
});

const movedTransfers = lastBy(
    (transfers: LedgerBooks["transfers"], rates: RateTable, currency: string, offsetAt: OffsetAt, now: number) => {
        const moved = transfers.filter((row) => row.deletedAt === null && row.date <= now).toSorted(bySeq);
        const movedValues = valueDatedRowsIn(
            moved.map((row) => ({
                amount: row.fromAmount,
                amountUsd: row.fromAmountUsd,
                currency: row.fromCurrency,
                date: new Date(row.date),
            })),
            currency,
            rates
        );
        return moved.map((row, index): LedgerTransfer => ({
            amount: movedValues[index] ?? 0,
            arrived: row.toAmount,
            arrivedCurrency: row.toCurrency,
            at: row.date,
            day: isoDay(row.date, offsetAt(row.date)),
            fromId: row.fromAccountId,
            id: row.localId,
            sent: row.fromAmount,
            sentCurrency: row.fromCurrency,
            toId: row.toAccountId,
        }));
    }
);

const accountsById = lastBy(
    (accounts: LedgerBooks["accounts"]) =>
        new Map(accounts.map((row) => [row.localId, { currency: row.currency, name: row.name }]))
);

/** Each stage is cached by the collections it reads, so a write recomputes only the stages that read its table. */
export function prepareLedger(books: LedgerBooks, now: number, opening: LedgerOpening | null = null): Ledger {
    const settings = settingsOf(books.appMeta);
    const { currency } = settings;
    const offsetAt = zoneOf(settings.timeZone, books.transactions, now);
    const rates = rateTableOf(books.exchangeRates);
    const entries = filedEntries(
        valuedEntries(books.transactions, rates, currency, offsetAt, now),
        books.categories,
        books.transactionSplits
    );
    const { budgetTargets, categories } = budgetedCategories(entries, books.budgets);
    return {
        accounts: accountsById(books.accounts),
        books,
        budgetTargets,
        categories,
        currency,
        expensesByCategory: entries.expensesByCategory,
        firstDayOfMonth: settings.firstDayOfMonth,
        firstWeekday: settings.firstWeekday,
        now,
        offsetAt,
        opening,
        parts: entries.parts,
        rates,
        rows: entries.rows,
        today: isoDay(now, offsetAt(now)),
        transfers: movedTransfers(books.transfers, rates, currency, offsetAt, now),
        upcoming: entries.upcoming,
        upcomingParts: entries.upcomingParts,
    };
}

export interface Scope {
    accounts: readonly string[];
}

export const inScope = (scope: Scope) => {
    const chosen = new Set(scope.accounts);
    return (row: LedgerRow) => chosen.size === 0 || (row.accountId !== null && chosen.has(row.accountId));
};

const scopedMemo = new WeakMap<readonly LedgerRow[], Map<string, readonly LedgerRow[]>>();

function scoped(all: readonly LedgerRow[], scope: Scope, income: boolean): readonly LedgerRow[] {
    const memo = scopedMemo.get(all) ?? new Map<string, readonly LedgerRow[]>();
    scopedMemo.set(all, memo);
    const key = `${income}|${scope.accounts.join(",")}`;
    const kept = memo.get(key);
    if (kept) {
        return kept;
    }
    const wanted = inScope(scope);
    const rows = all.filter((row) => row.income === income && wanted(row));
    memo.set(key, rows);
    return rows;
}

export const rowsOf = (ledger: Pick<Ledger, "rows">, scope: Scope, income: boolean) =>
    scoped(ledger.rows, scope, income);

export const rowsBetween = (ledger: Ledger, scope: Scope, from: string, to: string, income: boolean) =>
    rowsOf(ledger, scope, income).filter((row) => row.day >= from && row.day <= to);

/** One row per split part, so only the figures that group by a category may read it. */
export const partsOf = (ledger: Pick<Ledger, "parts">, scope: Scope, income: boolean) =>
    scoped(ledger.parts, scope, income);

export const partsBetween = (ledger: Ledger, scope: Scope, from: string, to: string, income: boolean) =>
    partsOf(ledger, scope, income).filter((row) => row.day >= from && row.day <= to);

/** The parts of a category, one row per entry, so a list or a count adds up to the category's figure. */
export function foldParts(rows: readonly LedgerRow[]): LedgerRow[] {
    const kept = new Map<string, LedgerRow>();
    for (const row of rows) {
        const same = kept.get(row.id);
        if (same === undefined) {
            kept.set(row.id, row);
        } else {
            kept.set(row.id, { ...same, amount: same.amount + row.amount, original: same.original + row.original });
        }
    }
    return [...kept.values()];
}

export const round = (ledger: Pick<Ledger, "currency">, value: number) =>
    roundMoney(value, decimalsFor(ledger.currency));

export const total = (ledger: Pick<Ledger, "currency">, rows: readonly Pick<LedgerRow, "amount">[]) =>
    round(
        ledger,
        rows.reduce((sum, row) => sum + row.amount, 0)
    );
