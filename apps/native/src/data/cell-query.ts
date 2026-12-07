import type { CurrencyCell } from "@outlayr/money/currency-totals";
import { MICROS } from "@outlayr/money/valuation";
import { and, count, eq, exists, gte, isNotNull, isNull, lte, sql, sum } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";

import type { SpendDb } from "@/data/budget-spent";
import { transactionSplits, transactions } from "@/db/schema";

import { kept, NO_PENDING_DELETES } from "./deletion-plan";
import type { PendingDeletes } from "./deletion-plan";

// The same key `utcDateString` derives in JS, so SQL and the Log's day sections look rates up on the same day.
export const UTC_DAY = sql<string>`strftime('%Y-%m-%d', ${transactions.date} / 1000, 'unixepoch')`;

// Where a row is PLOTTED (local days, like goals and `useNow`), never where it is VALUED: `dateKey` stays the rate
// lookup day. Every read of an account's cells groups by it, since each cell rounds on its own when valued and two
// reads splitting a UTC day differently land a cent apart.
export const LOCAL_DAY = sql<string>`strftime('%Y-%m-%d', ${transactions.date} / 1000, 'unixepoch', 'localtime')`;

// Summing whole micro-units matches `toCells` summing the same rows in JS, where a plain `SUM` drifts and can flip
// a half-cent tie. `TOTAL` sums as REAL, so a huge total loses precision instead of throwing `integer overflow`.
export const microSum = (column: SQLWrapper) => sql<number>`TOTAL(ROUND(${column} * ${sql.raw(String(MICROS))}))`;

// Any query selecting these must group by `currency`, `income` and {@link UTC_DAY}: conversion needs one currency and
// one day's rate.
const CELL_COLUMNS = {
    currency: transactions.currency,
    dateKey: UTC_DAY,
    income: transactions.income,
    rateNeeded: sum(
        sql<number>`CASE WHEN ${transactions.exchangeRateType} = 'custom' AND ${transactions.exchangeRate} IS NULL AND ${transactions.amountUsd} IS NULL THEN ${transactions.amount} ELSE 0 END`
    ),
    rateNeededRows: sql<number>`SUM(CASE WHEN ${transactions.exchangeRateType} = 'custom' AND ${transactions.exchangeRate} IS NULL AND ${transactions.amountUsd} IS NULL THEN 1 ELSE 0 END)`,
    rows: count(),
    total: sum(transactions.amount),
    totalUsd: microSum(transactions.amountUsd),
    // The part of `total` no rate applies to: a row with no frozen USD adds nothing to `totalUsd`.
    unconverted: microSum(sql`CASE WHEN ${transactions.amountUsd} IS NULL THEN ${transactions.amount} ELSE 0 END`),
    unconvertedRows: sql<number>`SUM(CASE WHEN ${transactions.amountUsd} IS NULL THEN 1 ELSE 0 END)`,
} as const;

export interface CellRow {
    currency: string | null;
    dateKey: string;
    income: boolean;
    rateNeeded?: string | number | null;
    rateNeededRows?: string | number | null;
    rows: number;
    // SQLite hands an aggregate back as a string through drizzle when the column
    // is real, and as a number when it is integer.
    total: string | number | null;
    /** Micro-dollars, from {@link microSum}. */
    totalUsd: string | number | null;
    unconverted: string | number | null;
    unconvertedRows: string | number | null;
}

export function toCurrencyCell(row: CellRow): CurrencyCell {
    return {
        amount: Number(row.total ?? 0),
        amountUsd: Number(row.totalUsd ?? 0) / MICROS,
        count: row.rows,
        currencyCode: row.currency,
        dateKey: row.dateKey,
        income: row.income,
        rateNeededAmount: Number(row.rateNeeded ?? 0),
        rateNeededCount: Number(row.rateNeededRows ?? 0),
        unconvertedAmount: Number(row.unconverted ?? 0) / MICROS,
        unconvertedCount: Number(row.unconvertedRows ?? 0),
    };
}

export function toCurrencyCells(rows: readonly CellRow[]): CurrencyCell[] {
    return rows.map(toCurrencyCell);
}

// Aggregated in SQL: the Log's `"all"` period has no lower bound, so a plain select would fetch every row each re-run.
export function logCellQuery(db: SpendDb, start: Date | null, now: Date, pending: PendingDeletes = NO_PENDING_DELETES) {
    return db
        .select(CELL_COLUMNS)
        .from(transactions)
        .where(
            and(
                isNull(transactions.deletedAt),
                start ? gte(transactions.date, start) : undefined,
                lte(transactions.date, now),
                kept("transactions", pending)
            )
        )
        .groupBy(transactions.currency, transactions.income, UTC_DAY);
}

export function settledAccountCellQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({ ...CELL_COLUMNS, plotDay: LOCAL_DAY })
        .from(transactions)
        .where(
            and(
                isNull(transactions.deletedAt),
                eq(transactions.accountId, accountId),
                lte(transactions.date, now),
                kept("transactions", pending)
            )
        )
        .groupBy(transactions.currency, transactions.income, UTC_DAY, LOCAL_DAY);
}

/** The rows `settledAccountCellQuery` sums, one by one, for callers that need each row's own date and id. */
export function settledAccountRowQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({
            accountId: transactions.accountId,
            amount: transactions.amount,
            amountUsd: transactions.amountUsd,
            currency: transactions.currency,
            date: transactions.date,
            id: transactions.id,
            income: transactions.income,
            uncleared: transactions.uncleared,
        })
        .from(transactions)
        .where(
            and(
                isNull(transactions.deletedAt),
                eq(transactions.accountId, accountId),
                lte(transactions.date, now),
                kept("transactions", pending)
            )
        );
}

// Bounded before grouping: a cell carries only a day key, so an entry scheduled for 23:00 today is indistinguishable
// from one made at 09:00.
export function settledAccountsCellQuery(db: SpendDb, now: Date, pending: PendingDeletes = NO_PENDING_DELETES) {
    return db
        .select({ accountId: transactions.accountId, ...CELL_COLUMNS, plotDay: LOCAL_DAY })
        .from(transactions)
        .where(
            and(
                isNull(transactions.deletedAt),
                isNotNull(transactions.accountId),
                lte(transactions.date, now),
                kept("transactions", pending)
            )
        )
        .groupBy(transactions.accountId, transactions.currency, transactions.income, UTC_DAY, LOCAL_DAY);
}

// Unbounded by date, like Swift's `Category.allTransactions`, which counts future-dated logs too. Only an entry with
// parts gets a cell of its own, for its parts to share out.
export function categoryCellQuery(db: SpendDb) {
    const hasParts = exists(
        db
            .select({ one: sql<number>`1` })
            .from(transactionSplits)
            .where(and(eq(transactionSplits.transactionId, transactions.id), isNull(transactionSplits.deletedAt)))
    );
    const splitId = sql<string | null>`CASE WHEN ${hasParts} THEN ${transactions.id} END`;
    return db
        .select({ categoryId: transactions.categoryId, splitId, ...CELL_COLUMNS })
        .from(transactions)
        .where(isNull(transactions.deletedAt))
        .groupBy(transactions.categoryId, transactions.currency, transactions.income, UTC_DAY, splitId);
}
