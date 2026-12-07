import { accountBalance } from "@outlayr/money/account-balance";
import { toAccountKind } from "@outlayr/money/account-kind";
import { isPayoffPlan } from "@outlayr/money/savings-goal";
import type { RateTable } from "@outlayr/money/valuation";

import type { Database } from "@/db/client";
import { savingsGoals } from "@/db/schema";

import { useOpenAccounts, useOverviewOf } from "./accounts";
import type { SettledCell } from "./accounts";
import type { Account } from "./accounts-core";
import { useGlobalCurrency } from "./app-meta";
import { cardStatement } from "./card-statement";
import type { CardDueInput, DuePayment, PayoffDueInput } from "./due-payments";
import { duePayments, listedPayments } from "./due-payments";
import { useInstallmentPlans } from "./installments";
import type { PlanWithStanding } from "./installments-core";
import { useLiveQuery } from "./live-query";
import { payoffEndedOn } from "./payoff-plans";
import { savingsGoalsQuery } from "./savings-goals-core";
import type { SavingsGoal } from "./savings-goals-core";
import { useDeferredDelete } from "./use-deferred-delete";

export interface PaymentDuesInput {
    accounts: readonly Account[];
    cells: readonly SettledCell[];
    goals: readonly SavingsGoal[];
    nowMs: number;
    plans: readonly PlanWithStanding[];
    rates: RateTable;
}

function cellsByAccount(cells: readonly SettledCell[]): Map<string, SettledCell[]> {
    const byAccount = new Map<string, SettledCell[]>();
    for (const cell of cells) {
        if (cell.accountId === null) {
            continue;
        }
        const bucket = byAccount.get(cell.accountId);
        if (bucket) {
            bucket.push(cell);
        } else {
            byAccount.set(cell.accountId, [cell]);
        }
    }
    return byAccount;
}

function cardsIn(
    accounts: readonly Account[],
    byAccount: ReadonlyMap<string, SettledCell[]>,
    plans: readonly PlanWithStanding[],
    rates: RateTable,
    nowMs: number
): CardDueInput[] {
    return accounts.flatMap((account) => {
        if (
            toAccountKind(account.kind) !== "liability" ||
            account.paymentDay === null ||
            account.statementDay === null
        ) {
            return [];
        }
        const own = byAccount.get(account.id) ?? [];
        const ownPlans = plans.filter(({ plan }) => plan.accountId === account.id);
        return [{ account, statement: cardStatement(account, own, rates, ownPlans, nowMs) }];
    });
}

function payoffsIn(
    accounts: readonly Account[],
    byAccount: ReadonlyMap<string, SettledCell[]>,
    goals: readonly SavingsGoal[],
    rates: RateTable
): PayoffDueInput[] {
    return accounts.flatMap((account) => {
        const kind = toAccountKind(account.kind);
        if (kind !== "person" && kind !== "liability") {
            return [];
        }
        const own = goals.filter((goal) => goal.accountId === account.id);
        if (own.length === 0) {
            return [];
        }
        const cells = byAccount.get(account.id) ?? [];
        const live = own.find((goal) => payoffEndedOn(goal, account, cells, rates) === null);
        if (live === undefined) {
            return [];
        }
        const balance = accountBalance(account, cells, rates);
        if (!balance.exact || !(balance.total < 0)) {
            return [];
        }
        return [{ account, goalId: live.id, owed: -balance.total, targetDate: live.targetDate }];
    });
}

/** Every due a card, a cuota or a payoff plan puts ahead of today, as a list would show it. */
export function paymentDues({ accounts, cells, goals, nowMs, plans, rates }: PaymentDuesInput): DuePayment[] {
    const open = new Set(accounts.map((account) => account.id));
    const openPlans = plans.filter(({ plan }) => open.has(plan.accountId));
    const byAccount = cellsByAccount(cells);
    const now = new Date(nowMs);
    return listedPayments(
        duePayments({
            cards: cardsIn(accounts, byAccount, openPlans, rates, nowMs),
            now,
            payoffs: payoffsIn(accounts, byAccount, goals, rates),
            plans: openPlans,
        }),
        now
    );
}

export function usePaymentDues(db: Database, nowMs: number): DuePayment[] {
    const all = useOpenAccounts(db);
    const { pendingId } = useDeferredDelete("account");
    const accounts = pendingId === null ? all : all.filter((account) => account.id !== pendingId);
    const displayCurrency = useGlobalCurrency(db);
    const { cells, rates } = useOverviewOf(db, accounts, displayCurrency, nowMs);
    const plans = useInstallmentPlans(db, nowMs);
    const goals = useLiveQuery(savingsGoals, () => savingsGoalsQuery(db));
    const { pendingId: pendingGoalId } = useDeferredDelete("goal");
    const liveGoals = goals.filter((goal) => goal.id !== pendingGoalId && isPayoffPlan(goal));
    return paymentDues({ accounts, cells, goals: liveGoals, nowMs, plans, rates });
}
