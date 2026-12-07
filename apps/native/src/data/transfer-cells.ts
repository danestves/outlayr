import type { CurrencyCell } from "@outlayr/money/currency-totals";
import { MICROS } from "@outlayr/money/valuation";
import { and, count, eq, isNull, lte, or, sql, sum } from "drizzle-orm";

import type { SpendDb } from "@/data/budget-spent";
import { accounts, installmentPlans, outsideMoves, outsidePayments, transfers } from "@/db/schema";

import { microSum } from "./cell-query";
import type { CellRow } from "./cell-query";
import { kept, NO_PENDING_DELETES } from "./deletion-plan";
import type { PendingDeletes } from "./deletion-plan";

const TRANSFER_UTC_DAY = sql<string>`strftime('%Y-%m-%d', ${transfers.date} / 1000, 'unixepoch')`;

/** Where a transfer leg is PLOTTED, never where it is valued (see `LOCAL_DAY`). */
const TRANSFER_LOCAL_DAY = sql<string>`strftime('%Y-%m-%d', ${transfers.date} / 1000, 'unixepoch', 'localtime')`;

/** Which leg {@link settledTransfersQuery} tags: `out` reads its `from` side, later stamped `income: false`. */
type TransferLeg = "in" | "out";

const LEG_OUT = sql<TransferLeg>`'out'`;
const LEG_IN = sql<TransferLeg>`'in'`;

/**
 * No `income` column: a transfer row has no direction of its own, so {@link toTransferCell}
 * stamps it from the side the row is read from.
 */
const OUTBOUND_COLUMNS = {
    currency: transfers.fromCurrency,
    dateKey: TRANSFER_UTC_DAY.as("dateKey"),
    rows: count().as("rows"),
    total: sum(transfers.fromAmount).as("total"),
    totalUsd: microSum(transfers.fromAmountUsd).as("totalUsd"),
    unconverted: microSum(sql`CASE WHEN ${transfers.fromAmountUsd} IS NULL THEN ${transfers.fromAmount} ELSE 0 END`).as(
        "unconverted"
    ),
    unconvertedRows: sql<number>`SUM(CASE WHEN ${transfers.fromAmountUsd} IS NULL THEN 1 ELSE 0 END)`.as(
        "unconvertedRows"
    ),
} as const;

const INBOUND_COLUMNS = {
    currency: transfers.toCurrency,
    dateKey: TRANSFER_UTC_DAY.as("dateKey"),
    rows: count().as("rows"),
    total: sum(transfers.toAmount).as("total"),
    totalUsd: microSum(transfers.toAmountUsd).as("totalUsd"),
    unconverted: microSum(sql`CASE WHEN ${transfers.toAmountUsd} IS NULL THEN ${transfers.toAmount} ELSE 0 END`).as(
        "unconverted"
    ),
    unconvertedRows: sql<number>`SUM(CASE WHEN ${transfers.toAmountUsd} IS NULL THEN 1 ELSE 0 END)`.as(
        "unconvertedRows"
    ),
} as const;

export function settledTransferOutboundQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({ ...OUTBOUND_COLUMNS, plotDay: TRANSFER_LOCAL_DAY.as("plotDay") })
        .from(transfers)
        .where(
            and(
                isNull(transfers.deletedAt),
                eq(transfers.fromAccountId, accountId),
                lte(transfers.date, now),
                kept("transfers", pending)
            )
        )
        .groupBy(transfers.fromCurrency, TRANSFER_UTC_DAY, TRANSFER_LOCAL_DAY);
}

export function settledTransferInboundQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({ ...INBOUND_COLUMNS, plotDay: TRANSFER_LOCAL_DAY.as("plotDay") })
        .from(transfers)
        .where(
            and(
                isNull(transfers.deletedAt),
                eq(transfers.toAccountId, accountId),
                lte(transfers.date, now),
                kept("transfers", pending)
            )
        )
        .groupBy(transfers.toCurrency, TRANSFER_UTC_DAY, TRANSFER_LOCAL_DAY);
}

export function settledTransfersOutboundQuery(db: SpendDb, now: Date, pending: PendingDeletes = NO_PENDING_DELETES) {
    return db
        .select({ accountId: transfers.fromAccountId, ...OUTBOUND_COLUMNS, plotDay: TRANSFER_LOCAL_DAY.as("plotDay") })
        .from(transfers)
        .where(and(isNull(transfers.deletedAt), lte(transfers.date, now), kept("transfers", pending)))
        .groupBy(transfers.fromAccountId, transfers.fromCurrency, TRANSFER_UTC_DAY, TRANSFER_LOCAL_DAY);
}

export function settledTransfersInboundQuery(db: SpendDb, now: Date, pending: PendingDeletes = NO_PENDING_DELETES) {
    return db
        .select({ accountId: transfers.toAccountId, ...INBOUND_COLUMNS, plotDay: TRANSFER_LOCAL_DAY.as("plotDay") })
        .from(transfers)
        .where(and(isNull(transfers.deletedAt), lte(transfers.date, now), kept("transfers", pending)))
        .groupBy(transfers.toAccountId, transfers.toCurrency, TRANSFER_UTC_DAY, TRANSFER_LOCAL_DAY);
}

/**
 * Both whole-ledger legs in one statement: each arm keeps its own group-by expressions, so every leg's rows are the
 * same cells the separate queries return, in the same order the callers reassemble them (outbound arm first).
 */
export function settledTransfersQuery(db: SpendDb, now: Date, pending: PendingDeletes = NO_PENDING_DELETES) {
    return db
        .select({
            leg: LEG_OUT.as("leg"),
            accountId: transfers.fromAccountId,
            ...OUTBOUND_COLUMNS,
            plotDay: TRANSFER_LOCAL_DAY.as("plotDay"),
        })
        .from(transfers)
        .where(and(isNull(transfers.deletedAt), lte(transfers.date, now), kept("transfers", pending)))
        .groupBy(transfers.fromAccountId, transfers.fromCurrency, TRANSFER_UTC_DAY, TRANSFER_LOCAL_DAY)
        .unionAll(
            db
                .select({
                    leg: LEG_IN.as("leg"),
                    accountId: transfers.toAccountId,
                    ...INBOUND_COLUMNS,
                    plotDay: TRANSFER_LOCAL_DAY.as("plotDay"),
                })
                .from(transfers)
                .where(and(isNull(transfers.deletedAt), lte(transfers.date, now), kept("transfers", pending)))
                .groupBy(transfers.toAccountId, transfers.toCurrency, TRANSFER_UTC_DAY, TRANSFER_LOCAL_DAY)
        );
}

const OUTSIDE_UTC_DAY = sql<string>`strftime('%Y-%m-%d', ${outsidePayments.date} / 1000, 'unixepoch')`;
const OUTSIDE_LOCAL_DAY = sql<string>`strftime('%Y-%m-%d', ${outsidePayments.date} / 1000, 'unixepoch', 'localtime')`;

/**
 * An order's outside payments arrive on its liability account like a transfer's
 * inbound leg, from nowhere: read them as `toTransferCell(row, true)`. The plan
 * gives the account, and the account the currency its amounts are in.
 */
const OUTSIDE_COLUMNS = {
    currency: accounts.currency,
    dateKey: OUTSIDE_UTC_DAY,
    rows: count(),
    total: sum(outsidePayments.amount),
    totalUsd: microSum(outsidePayments.amountUsd),
    unconverted: microSum(
        sql`CASE WHEN ${outsidePayments.amountUsd} IS NULL THEN ${outsidePayments.amount} ELSE 0 END`
    ),
    unconvertedRows: sql<number>`SUM(CASE WHEN ${outsidePayments.amountUsd} IS NULL THEN 1 ELSE 0 END)`,
} as const;

function settledOutside(now: Date, pending: PendingDeletes) {
    return and(
        isNull(outsidePayments.deletedAt),
        isNull(installmentPlans.deletedAt),
        lte(outsidePayments.date, now),
        kept("outsidePayments", pending)
    );
}

const MOVE_UTC_DAY = sql<string>`strftime('%Y-%m-%d', ${outsideMoves.date} / 1000, 'unixepoch')`;
const MOVE_LOCAL_DAY = sql<string>`strftime('%Y-%m-%d', ${outsideMoves.date} / 1000, 'unixepoch', 'localtime')`;

const MOVE_COLUMNS = {
    currency: accounts.currency,
    dateKey: MOVE_UTC_DAY,
    rows: count(),
    total: sum(outsideMoves.amount),
    totalUsd: microSum(outsideMoves.amountUsd),
    unconverted: microSum(sql`CASE WHEN ${outsideMoves.amountUsd} IS NULL THEN ${outsideMoves.amount} ELSE 0 END`),
    unconvertedRows: sql<number>`SUM(CASE WHEN ${outsideMoves.amountUsd} IS NULL THEN 1 ELSE 0 END)`,
} as const;

function settledMoves(now: Date, pending: PendingDeletes) {
    return and(isNull(outsideMoves.deletedAt), lte(outsideMoves.date, now), kept("outsideMoves", pending));
}

export function settledOutsidePaymentQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({ ...OUTSIDE_COLUMNS, plotDay: OUTSIDE_LOCAL_DAY })
        .from(outsidePayments)
        .innerJoin(installmentPlans, eq(installmentPlans.id, outsidePayments.planId))
        .innerJoin(accounts, eq(accounts.id, installmentPlans.accountId))
        .where(and(settledOutside(now, pending), eq(installmentPlans.accountId, accountId)))
        .groupBy(accounts.currency, OUTSIDE_UTC_DAY, OUTSIDE_LOCAL_DAY);
}

export function settledOutsidePaymentsQuery(db: SpendDb, now: Date, pending: PendingDeletes = NO_PENDING_DELETES) {
    return db
        .select({ accountId: installmentPlans.accountId, ...OUTSIDE_COLUMNS, plotDay: OUTSIDE_LOCAL_DAY })
        .from(outsidePayments)
        .innerJoin(installmentPlans, eq(installmentPlans.id, outsidePayments.planId))
        .innerJoin(accounts, eq(accounts.id, installmentPlans.accountId))
        .where(settledOutside(now, pending))
        .groupBy(installmentPlans.accountId, accounts.currency, OUTSIDE_UTC_DAY, OUTSIDE_LOCAL_DAY);
}

export function settledOutsideMoveQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({ ...MOVE_COLUMNS, plotDay: MOVE_LOCAL_DAY })
        .from(outsideMoves)
        .innerJoin(accounts, eq(accounts.id, outsideMoves.accountId))
        .where(and(settledMoves(now, pending), eq(outsideMoves.accountId, accountId)))
        .groupBy(accounts.currency, MOVE_UTC_DAY, MOVE_LOCAL_DAY);
}

export function settledOutsideMovesQuery(db: SpendDb, now: Date, pending: PendingDeletes = NO_PENDING_DELETES) {
    return db
        .select({ accountId: outsideMoves.accountId, ...MOVE_COLUMNS, plotDay: MOVE_LOCAL_DAY })
        .from(outsideMoves)
        .innerJoin(accounts, eq(accounts.id, outsideMoves.accountId))
        .where(settledMoves(now, pending))
        .groupBy(outsideMoves.accountId, accounts.currency, MOVE_UTC_DAY, MOVE_LOCAL_DAY);
}

/** The transfer legs `settledTransfer*Query` group by day, one transfer at a time. */
export function settledTransferRowQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({
            date: transfers.date,
            fromAccountId: transfers.fromAccountId,
            fromAmount: transfers.fromAmount,
            fromAmountUsd: transfers.fromAmountUsd,
            fromCurrency: transfers.fromCurrency,
            id: transfers.id,
            splitForId: transfers.splitForId,
            toAccountId: transfers.toAccountId,
            toAmount: transfers.toAmount,
            toAmountUsd: transfers.toAmountUsd,
            toCurrency: transfers.toCurrency,
        })
        .from(transfers)
        .where(
            and(
                isNull(transfers.deletedAt),
                or(eq(transfers.fromAccountId, accountId), eq(transfers.toAccountId, accountId)),
                lte(transfers.date, now),
                kept("transfers", pending)
            )
        );
}

/** The outside payments `settledOutsidePaymentQuery` sums, one by one. */
export function settledOutsidePaymentRowQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({
            amount: outsidePayments.amount,
            amountUsd: outsidePayments.amountUsd,
            date: outsidePayments.date,
            id: outsidePayments.id,
        })
        .from(outsidePayments)
        .innerJoin(installmentPlans, eq(installmentPlans.id, outsidePayments.planId))
        .where(and(settledOutside(now, pending), eq(installmentPlans.accountId, accountId)));
}

/** The outside moves `settledOutsideMoveQuery` sums, one by one. */
export function settledOutsideMoveRowQuery(
    db: SpendDb,
    accountId: string,
    now: Date,
    pending: PendingDeletes = NO_PENDING_DELETES
) {
    return db
        .select({
            amount: outsideMoves.amount,
            amountUsd: outsideMoves.amountUsd,
            date: outsideMoves.date,
            id: outsideMoves.id,
        })
        .from(outsideMoves)
        .where(and(settledMoves(now, pending), eq(outsideMoves.accountId, accountId)));
}

export function toTransferCell(row: Omit<CellRow, "income">, income: boolean): CurrencyCell {
    return {
        amount: Number(row.total ?? 0),
        amountUsd: Number(row.totalUsd ?? 0) / MICROS,
        count: row.rows,
        currencyCode: row.currency,
        dateKey: row.dateKey,
        income,
        rateNeededAmount: Number(row.rateNeeded ?? 0),
        rateNeededCount: Number(row.rateNeededRows ?? 0),
        unconvertedAmount: Number(row.unconverted ?? 0) / MICROS,
        unconvertedCount: Number(row.unconvertedRows ?? 0),
    };
}
