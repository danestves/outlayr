import type { Database } from "@/db/client";
import {
    installmentAllocations,
    installmentPlans,
    installments,
    outsidePayments,
    transactions,
    transfers,
} from "@/db/schema";
import { addLocalDays } from "@/domain/local-day";

import {
    allocationTransfersQuery,
    assemblePlans,
    liveInstallmentAllocationsQuery,
    liveInstallmentsQuery,
    liveOutsidePaymentsQuery,
    livePlansQuery,
    planFeesQuery,
    planPaymentsQuery,
    planPurchasesQuery,
    upcomingInstallments,
} from "./installments-core";
import type { PlanWithStanding, UpcomingInstallment } from "./installments-core";
import { useLiveQuery } from "./live-query";
import { usePendingDeletes } from "./use-deferred-delete";

// `nowMs` is the screen's `useNow()` reading: overdue is measured against the day, and a result keyed on the data
// alone would keep yesterday's verdict past midnight.
export function useInstallmentPlans(db: Database, nowMs: number, accountId?: string): PlanWithStanding[] {
    const pending = usePendingDeletes();
    const plans = useLiveQuery(installmentPlans, () => livePlansQuery(db, accountId, pending), [accountId, pending]);
    const rows = useLiveQuery(installments, () => liveInstallmentsQuery(db));
    const payments = useLiveQuery(transfers, () => planPaymentsQuery(db, pending), [pending]);
    const allocationTransfers = useLiveQuery(transfers, () => allocationTransfersQuery(db));
    const allocations = useLiveQuery(installmentAllocations, () => liveInstallmentAllocationsQuery(db));
    const outside = useLiveQuery(outsidePayments, () => liveOutsidePaymentsQuery(db));
    const purchases = useLiveQuery(transactions, () => planPurchasesQuery(db));
    const fees = useLiveQuery(transactions, () => planFeesQuery(db));
    return assemblePlans(
        {
            allocationTransfers,
            allocations,
            fees,
            installments: rows,
            outside,
            payments,
            plans,
            purchases,
        },
        new Date(nowMs)
    );
}

// Overdue installments are included.
export function useUpcomingInstallments(
    db: Database,
    nowMs: number,
    window: { accountId?: string; days: number }
): UpcomingInstallment[] {
    const { accountId, days } = window;
    const plans = useInstallmentPlans(db, nowMs, accountId);
    return upcomingInstallments(plans, new Date(addLocalDays(nowMs, days)));
}
