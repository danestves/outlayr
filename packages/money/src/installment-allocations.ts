import { decimalsFor } from "./currency";

export interface AllocationPlan {
    accountId: string;
    /** The account's currency; an allocation from a transfer in another currency never counts. */
    currency?: string;
    deletedAt?: Date | null;
    id: string;
}

export interface AllocationTransfer {
    date: Date;
    deletedAt?: Date | null;
    fromAccountId: string;
    id: string;
    installmentPlanId?: string | null;
    toAccountId: string;
    toAmount: number;
    toCurrency: string;
}

export interface AllocationRow {
    amount: number;
    dateCreated: Date;
    deletedAt?: Date | null;
    id: string;
    planId: string;
    transferId: string;
}

export interface AppliedAllocation {
    amount: number;
    date: Date;
    fromAccountId: string;
    planId: string;
    transferId: string;
}

export interface AllocationStanding {
    applied: AppliedAllocation[];
    /** What none of its allocations took, in its `toCurrency`. Tagged and dead transfers are absent. */
    freeByTransfer: Map<string, number>;
    paidByPlan: Map<string, number>;
}

const isLive = (row: { deletedAt?: Date | null }) => (row.deletedAt ?? null) === null;

const compareIds = (a: string, b: string) => {
    if (a === b) {
        return 0;
    }
    return a < b ? -1 : 1;
};

const toMinor = (amount: number, currency: string) => Math.round(amount * 10 ** decimalsFor(currency));

const fromMinor = (minor: number, currency: string) => minor / 10 ** decimalsFor(currency);

/**
 * An allocation applies an existing transfer to a plan. It moves no money, so it counts only while its transfer is
 * live, untagged and arriving on the plan's account. Each transfer pays its allocations oldest first, up to what it
 * arrived with; the rest is free for other plans.
 */
export function installmentAllocations(
    plans: readonly AllocationPlan[],
    transfers: readonly AllocationTransfer[],
    allocations: readonly AllocationRow[]
): AllocationStanding {
    const planById = new Map(plans.filter(isLive).map((plan) => [plan.id, plan]));
    const rowsByTransfer = new Map<string, AllocationRow[]>();
    for (const row of allocations) {
        if (isLive(row)) {
            rowsByTransfer.set(row.transferId, [...(rowsByTransfer.get(row.transferId) ?? []), row]);
        }
    }

    const applied: AppliedAllocation[] = [];
    const freeByTransfer = new Map<string, number>();
    const paidMinor = new Map<string, { currency: string; minor: number }>();

    for (const transfer of transfers) {
        if (!isLive(transfer) || (transfer.installmentPlanId ?? null) !== null) {
            continue;
        }
        const { toCurrency } = transfer;
        let left = toMinor(transfer.toAmount, toCurrency);
        const rows = [...(rowsByTransfer.get(transfer.id) ?? [])].sort(
            (a, b) => a.dateCreated.getTime() - b.dateCreated.getTime() || compareIds(a.id, b.id)
        );
        for (const row of rows) {
            const plan = planById.get(row.planId);
            if (!plan || plan.accountId !== transfer.toAccountId || (plan.currency ?? toCurrency) !== toCurrency) {
                continue;
            }
            const take = Math.min(Math.max(toMinor(row.amount, toCurrency), 0), Math.max(left, 0));
            if (take <= 0) {
                continue;
            }
            left -= take;
            const paid = paidMinor.get(plan.id) ?? { currency: toCurrency, minor: 0 };
            paidMinor.set(plan.id, { currency: paid.currency, minor: paid.minor + take });
            applied.push({
                amount: fromMinor(take, toCurrency),
                date: transfer.date,
                fromAccountId: transfer.fromAccountId,
                planId: plan.id,
                transferId: transfer.id,
            });
        }
        freeByTransfer.set(transfer.id, fromMinor(Math.max(left, 0), toCurrency));
    }

    return {
        applied,
        freeByTransfer,
        paidByPlan: new Map([...paidMinor].map(([planId, paid]) => [planId, fromMinor(paid.minor, paid.currency)])),
    };
}
