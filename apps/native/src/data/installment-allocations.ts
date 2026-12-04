import { decimalsFor } from "@outlayr/money/currency";
import { installmentAllocations } from "@outlayr/money/installment-allocations";
import type { AllocationPlan, AllocationRow, AllocationTransfer } from "@outlayr/money/installment-allocations";

import type { Database } from "@/db/client";
import { installmentAllocations as allocationTable, installmentPlans, transfers as transferTable } from "@/db/schema";
import { localDayKey } from "@/domain/local-day";

import type { Account } from "./accounts-core";
import type { CardStatement } from "./card-statement";
import { freePaymentTransfersQuery, liveInstallmentAllocationsQuery, livePlansQuery } from "./installments-core";
import type { PlanWithStanding, PurchaseRow } from "./installments-core";
import { useLiveQuery } from "./live-query";

export interface FreePayment {
    date: Date;
    /** In the account's currency. */
    free: number;
    fromAccountId: string;
    toAmount: number;
    transferId: string;
}

const toMinor = (amount: number, currency: string) => Math.round(amount * 10 ** decimalsFor(currency));

const fromMinor = (minor: number, currency: string) => minor / 10 ** decimalsFor(currency);

const compareIds = (a: string, b: string) => {
    if (a === b) {
        return 0;
    }
    return a < b ? -1 : 1;
};

/** Live, untagged transfers into the account, with what no allocation has claimed yet. */
export function freePayments(
    accountId: string,
    plans: readonly AllocationPlan[],
    transfers: readonly AllocationTransfer[],
    allocations: readonly AllocationRow[]
): FreePayment[] {
    const { freeByTransfer } = installmentAllocations(plans, transfers, allocations);
    return transfers
        .flatMap((transfer): FreePayment[] => {
            if (
                (transfer.deletedAt ?? null) !== null ||
                (transfer.installmentPlanId ?? null) !== null ||
                transfer.toAccountId !== accountId
            ) {
                return [];
            }
            const free = freeByTransfer.get(transfer.id) ?? 0;
            return free > 0
                ? [
                      {
                          date: transfer.date,
                          free,
                          fromAccountId: transfer.fromAccountId,
                          toAmount: transfer.toAmount,
                          transferId: transfer.id,
                      },
                  ]
                : [];
        })
        .sort((a, b) => a.date.getTime() - b.date.getTime() || compareIds(a.transferId, b.transferId));
}

export function freePaymentsQuery(db: Database, accountId: string): FreePayment[] {
    return freePayments(
        accountId,
        livePlansQuery(db).all(),
        freePaymentTransfersQuery(db, accountId).all(),
        liveInstallmentAllocationsQuery(db).all()
    );
}

export function useFreePayments(db: Database, accountId: string): FreePayment[] {
    const plans = useLiveQuery(installmentPlans, () => livePlansQuery(db));
    const freeTransferRows = useLiveQuery(transferTable, () => freePaymentTransfersQuery(db, accountId), [accountId]);
    const allocationRows = useLiveQuery(allocationTable, () => liveInstallmentAllocationsQuery(db));
    return freePayments(accountId, plans, freeTransferRows, allocationRows);
}

export interface UnappliedCuota {
    dueDate: Date;
    installmentId: string;
    installmentsTotal: number;
    planId: string;
    purchase: PurchaseRow | null;
    remaining: number;
    sequence: number;
}

export interface UnappliedStatement {
    cuotas: UnappliedCuota[];
    /** Free payments into the card after the statement closed. */
    payments: FreePayment[];
}

/**
 * A card whose statement is fully paid but whose billed cuotas still read unpaid: the transfer that cleared the
 * statement can cover them. Null when there is nothing to apply or nothing free to apply with.
 */
export function unappliedStatement(
    account: Pick<Account, "currency">,
    statement: CardStatement,
    plans: readonly PlanWithStanding[],
    payments: readonly FreePayment[]
): UnappliedStatement | null {
    if (statement.due !== 0) {
        return null;
    }
    const closeKey = localDayKey(statement.cycle.closedOn.getTime());
    const dueOnMs = statement.cycle.dueOn.getTime();
    const cuotas = plans
        .flatMap(({ plan, purchase, standing }): UnappliedCuota[] => {
            if (
                plan.currency !== account.currency ||
                purchase === null ||
                localDayKey(purchase.date.getTime()) > closeKey
            ) {
                return [];
            }
            return standing.rows
                .filter((row) => row.status !== "paid" && row.row.dueDate.getTime() <= dueOnMs)
                .map((row) => ({
                    dueDate: row.row.dueDate,
                    installmentId: row.row.id,
                    installmentsTotal: standing.installmentsTotal,
                    planId: plan.id,
                    purchase,
                    remaining: row.remaining,
                    sequence: row.row.sequence,
                }));
        })
        .sort(
            (a, b) =>
                a.dueDate.getTime() - b.dueDate.getTime() || a.sequence - b.sequence || compareIds(a.planId, b.planId)
        );
    const after = payments
        .filter((row) => localDayKey(row.date.getTime()) > closeKey)
        .sort((a, b) => a.date.getTime() - b.date.getTime() || compareIds(a.transferId, b.transferId));
    if (cuotas.length === 0 || after.length === 0) {
        return null;
    }
    return { cuotas, payments: after };
}

export interface PlanAllocation {
    amount: number;
    planId: string;
    transferId: string;
}

/** Oldest cuota first, paid from the oldest free payment first, never past what that payment has left. */
export function planAllocations(
    cuotas: readonly { amount: number; planId: string }[],
    payments: readonly { free: number; transferId: string }[],
    currency: string
): PlanAllocation[] {
    const free = payments.map((payment) => toMinor(payment.free, currency));
    const merged = new Map<string, { amount: number; planId: string; transferId: string }>();
    let index = 0;
    for (const cuota of cuotas) {
        let need = toMinor(cuota.amount, currency);
        while (need > 0 && index < payments.length) {
            const payment = payments[index];
            const available = free[index] ?? 0;
            if (payment === undefined) {
                break;
            }
            if (available <= 0) {
                index += 1;
                continue;
            }
            const take = Math.min(need, available);
            free[index] = available - take;
            need -= take;
            const key = `${payment.transferId}|${cuota.planId}`;
            const held = merged.get(key);
            merged.set(key, {
                amount: (held?.amount ?? 0) + take,
                planId: cuota.planId,
                transferId: payment.transferId,
            });
        }
    }
    return [...merged.values()].map((row) => ({ ...row, amount: fromMinor(row.amount, currency) }));
}
