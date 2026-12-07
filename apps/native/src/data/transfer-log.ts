import { and, desc, eq, getTableColumns, gte, isNotNull, isNull, lt, lte, notExists } from "drizzle-orm";

import type { Database } from "@/db/client";
import { transactions, transfers } from "@/db/schema";
import type { LogFilter } from "@/domain/log-filter";
import { filterPeriodUnit } from "@/domain/log-filter";
import { cursorEnd, cursorStart } from "@/domain/log-period-cursor";
import { toTransferLogRow } from "@/domain/transfer-log-rows";
import type { TransferLogRow } from "@/domain/transfer-log-rows";

import { useAccounts } from "./accounts";
import { NO_READ, useLiveQuery } from "./live-query";
import { unsentInOutbox } from "./transactions-core";

export interface TransferBounds {
    /**
     * The window pages on `day` and a period filter on `date` (`log-filtered.ts`); comparing a period against `day`
     * splits a transfer from a same-instant transaction synced from another timezone.
     */
    floorOn: "date" | "day";
    /** Inclusive; null is unbounded. */
    since: Date | null;
    /** Exclusive, on `date`; null stops at now. */
    until: Date | null;
}

export interface TransferScope {
    cursor: Date;
    filter: LogFilter;
    /** 1 = Sunday, 2 = Monday. */
    firstWeekday: number;
    page: { floor: Date | null; reachedEnd: boolean };
}

/** Null for scopes no transfer can be part of: it has no category, direction or schedule. */
export function logTransferBounds(scope: TransferScope): TransferBounds | null {
    const unit = filterPeriodUnit(scope.filter);
    if (unit) {
        return {
            floorOn: "date",
            since: cursorStart(unit, scope.cursor, scope.firstWeekday),
            until: cursorEnd(unit, scope.cursor, scope.firstWeekday),
        };
    }
    switch (scope.filter) {
        case "all": {
            return { floorOn: "day", since: scope.page.reachedEnd ? null : scope.page.floor, until: null };
        }
        case "transfers": {
            return { floorOn: "day", since: null, until: null };
        }
        default: {
            return null;
        }
    }
}

export function useTransferFees(db: Database, enabled = true) {
    const feeRows = useLiveQuery(
        transactions,
        () =>
            enabled
                ? db
                      .select({
                          accountId: transactions.accountId,
                          amount: transactions.amount,
                          transferId: transactions.transferId,
                      })
                      .from(transactions)
                      .where(and(isNotNull(transactions.transferId), isNull(transactions.deletedAt)))
                : NO_READ,
        [enabled]
    );
    const byTransfer = new Map<string, (typeof feeRows)[number][]>();
    for (const fee of feeRows) {
        const key = fee.transferId ?? "";
        const charged = byTransfer.get(key);
        if (charged) {
            charged.push(fee);
        } else {
            byTransfer.set(key, [fee]);
        }
    }
    return byTransfer;
}

/** Null bounds admit no transfer at all, as a query matching nothing: a hook cannot be skipped. */
export function useLogTransfers(db: Database, nowMs: number, bounds: TransferBounds | null): TransferLogRow[] {
    const accounts = useAccounts(db);
    const rows = useLiveQuery(
        [transactions, transfers],
        () =>
            bounds === null
                ? NO_READ
                : db
                      .select({ ...getTableColumns(transfers), unsent: unsentInOutbox("transfers", transfers.id) })
                      .from(transfers)
                      .where(
                          and(
                              isNull(transfers.deletedAt),
                              lte(transfers.date, new Date(nowMs)),
                              bounds.since
                                  ? gte(bounds.floorOn === "day" ? transfers.day : transfers.date, bounds.since)
                                  : undefined,
                              bounds.until ? lt(transfers.date, bounds.until) : undefined,
                              // A loan is the payer's expense row; only an orphaned loan still shows as a transfer.
                              notExists(
                                  db
                                      .select({ id: transactions.id })
                                      .from(transactions)
                                      .where(
                                          and(eq(transactions.id, transfers.splitForId), isNull(transactions.deletedAt))
                                      )
                              )
                          )
                      )
                      .orderBy(desc(transfers.day), desc(transfers.date)),
        [nowMs, bounds === null, bounds?.floorOn, bounds?.since?.getTime() ?? 0, bounds?.until?.getTime() ?? 0],
        nowMs
    );
    const fees = useTransferFees(db, bounds !== null);
    const byId = new Map(accounts.map((account) => [account.id, account]));
    return rows.map((row) => toTransferLogRow(row, byId, fees));
}
