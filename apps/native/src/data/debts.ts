import type { AccountBalance } from "@outlayr/money/account-balance";
import { toAccountKind } from "@outlayr/money/account-kind";
import { summarizeOverview } from "@outlayr/money/account-overview";
import type { AccountsOverview, OverviewRow } from "@outlayr/money/account-overview";
import { startOfDay } from "@outlayr/money/calendar";
import { isPayoffPlan } from "@outlayr/money/savings-goal";
import type { RateTable } from "@outlayr/money/valuation";
import { and, desc, eq, isNull } from "drizzle-orm";

import type { Database } from "@/db/client";
import { outsideMoves, savingsGoals } from "@/db/schema";
import { displayOrder } from "@/domain/account-order";
import { debtsOverview } from "@/domain/debts";
import type { DebtsOverview } from "@/domain/debts";
import type { PlottedCell } from "@/domain/goal-balance-series";
import type { TransferLogRow } from "@/domain/transfer-log-rows";

import { useOpenAccounts, useOverviewOf } from "./accounts";
import type { SettledCell } from "./accounts";
import type { Account } from "./accounts-core";
import { useGlobalCurrency, useMeta } from "./app-meta";
import { dueWindow, installmentsByAccount } from "./debts-due";
import type { AccountInstallments, DueWindow } from "./debts-due";
import type { DuePayment } from "./due-payments";
import { useInstallmentPlans } from "./installments";
import type { PlanWithStanding } from "./installments-core";
import { useLiveQuery } from "./live-query";
import { paymentDues } from "./payment-dues";
import { payoffEndedOn, payoffLines } from "./payoff-plans";
import type { PayoffLine } from "./payoff-plans";
import { savingsGoalsQuery } from "./savings-goals-core";
import type { SavingsGoal } from "./savings-goals-core";
import { useDeferredDelete } from "./use-deferred-delete";
import type { Valuation } from "./valuation-source";

export type DebtsScreenOverview = DebtsOverview<OverviewRow & { account: Account }> & {
    due: DueWindow | null;
    installments: ReadonlyMap<string, AccountInstallments>;
};

// `valuation.rates` has to carry every account's currency beside the display one.
function debtsIn(
    accounts: readonly Account[],
    overview: AccountsOverview | null,
    plans: readonly PlanWithStanding[],
    valuation: Valuation,
    nowMs: number
): DebtsScreenOverview {
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const rows = (overview?.rows ?? []).flatMap((row) => {
        const account = byId.get(row.id);
        return account ? [{ ...row, account }] : [];
    });
    const listed = plans.filter(({ plan }) => byId.has(plan.accountId));
    return {
        ...debtsOverview(rows, valuation.displayCurrency),
        due: dueWindow(listed, nowMs, valuation.displayCurrency, valuation.rates),
        installments: installmentsByAccount(listed),
    };
}

// An account or plan pending its undo window is left out, so totals move as the row leaves.
export function useDebtsOverview(
    db: Database,
    nowMs: number
): DebtsScreenOverview & { overview: AccountsOverview | null; payoff: ReadonlyMap<string, PayoffLine> } {
    const all = useOpenAccounts(db);
    const { pendingId } = useDeferredDelete("account");
    const accounts = all.filter((account) => account.id !== pendingId);
    const displayCurrency = useGlobalCurrency(db);
    const { cells, overview, rates } = useOverviewOf(db, accounts, displayCurrency, nowMs);
    const plans = useInstallmentPlans(db, nowMs);
    const goals = useLiveQuery(savingsGoals, () => savingsGoalsQuery(db));
    const { pendingId: pendingGoalId } = useDeferredDelete("goal");
    const valuation = { displayCurrency, rates };
    const live = goals.filter((goal) => goal.id !== pendingGoalId && isPayoffPlan(goal));
    return {
        ...debtsIn(accounts, overview, plans, valuation, nowMs),
        overview,
        payoff: payoffLines(
            live,
            overview?.rows ?? [],
            valuation,
            nowMs,
            payoffEndings(live, accounts, cells, rates),
            interestRatesOf(accounts)
        ),
    };
}

function interestRatesOf(accounts: readonly Account[]): ReadonlyMap<string, number> {
    return new Map(accounts.map((account) => [account.id, account.interestRate ?? 0]));
}

function payoffEndings(
    goals: readonly SavingsGoal[],
    accounts: readonly Account[],
    cells: readonly SettledCell[],
    rates: RateTable
): ReadonlyMap<string, string> {
    const byAccount = new Map<string, SettledCell[]>(goals.map((goal) => [goal.accountId, []]));
    for (const cell of cells) {
        if (cell.accountId !== null) {
            byAccount.get(cell.accountId)?.push(cell);
        }
    }
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const endings = new Map<string, string>();
    for (const goal of goals) {
        const account = byId.get(goal.accountId);
        const endedOn = account && payoffEndedOn(goal, account, byAccount.get(goal.accountId) ?? [], rates);
        if (endedOn) {
            endings.set(goal.id, endedOn);
        }
    }
    return endings;
}

// Stated in the account's own currency, for its detail: the first live plan, else the first ended one, as on Debts.
export function useAccountPayoff(
    db: Database,
    account: Account,
    balance: AccountBalance,
    cells: readonly PlottedCell[],
    rates: RateTable,
    nowMs: number
): PayoffLine | null {
    const goals = useLiveQuery(savingsGoals, () => savingsGoalsQuery(db));
    const { pendingId } = useDeferredDelete("goal");
    const own = goals.filter((goal) => goal.accountId === account.id && goal.id !== pendingId && isPayoffPlan(goal));
    if (own.length === 0) {
        return null;
    }
    const row = {
        balance: balance.total,
        exact: balance.exact,
        id: account.id,
        kind: toAccountKind(account.kind),
        multiCurrency: false,
    };
    const endings = payoffEndings(
        own,
        [account],
        cells.map((cell) => ({ ...cell, accountId: account.id })),
        rates
    );
    const valuation = { displayCurrency: account.currency, rates };
    return (
        payoffLines(own, [row], valuation, nowMs, endings, new Map([[account.id, account.interestRate ?? 0]])).get(
            account.id
        ) ?? null
    );
}

export interface LogOverview {
    banks: AccountsOverview | null;
    debts: DebtsScreenOverview;
    dues: DuePayment[];
}

// Valued once into `valuation`'s currency for both the bank block and the Debts row, so a write re-values once.
export function useLogOverviewIn(
    db: Database,
    valuation: Valuation,
    nowMs: number,
    excludeId: string | null = null
): LogOverview {
    const all = useOpenAccounts(db);
    const rows = excludeId == null ? all : all.filter((account) => account.id !== excludeId);
    const { displayCurrency } = valuation;
    const { cells, overview, rates } = useOverviewOf(db, rows, displayCurrency, nowMs);
    const plans = useInstallmentPlans(db, nowMs);
    const byHand = useMeta(db, "accountsByHand");
    const assets = (overview?.rows ?? []).filter((row) => row.kind === "asset");
    const goals = useLiveQuery(savingsGoals, () => savingsGoalsQuery(db));
    const { pendingId: pendingGoalId } = useDeferredDelete("goal");
    const liveGoals = goals.filter((goal) => goal.id !== pendingGoalId && isPayoffPlan(goal));
    return {
        // Assets only, matching the Accounts screen's total: cards and loans are already counted under Debts.
        banks: summarizeOverview(displayOrder(assets, byHand, (row) => row.balance)),
        debts: debtsIn(rows, overview, plans, { displayCurrency, rates }, nowMs),
        dues: paymentDues({ accounts: rows, cells, goals: liveGoals, nowMs, plans, rates }),
    };
}

function accountOutsideMovesQuery(db: Database, accountId: string) {
    return db
        .select({
            adjustment: outsideMoves.adjustment,
            amount: outsideMoves.amount,
            amountUsd: outsideMoves.amountUsd,
            date: outsideMoves.date,
            id: outsideMoves.id,
            note: outsideMoves.note,
        })
        .from(outsideMoves)
        .where(and(eq(outsideMoves.accountId, accountId), isNull(outsideMoves.deletedAt)))
        .orderBy(desc(outsideMoves.date));
}

export function useOutsideMoveRows(
    db: Database,
    account: Pick<Account, "currency" | "id" | "name">,
    outside: string
): TransferLogRow[] {
    const rows = useLiveQuery(outsideMoves, () => accountOutsideMovesQuery(db, account.id), [account.id]);
    return rows.map((row): TransferLogRow => {
        const into = row.amount > 0;
        const amount = Math.abs(row.amount);
        const route = into ? `${outside} → ${account.name}` : `${account.name} → ${outside}`;
        return {
            adjustment: row.adjustment,
            amount,
            amountUsd: row.amountUsd === null ? null : Math.abs(row.amountUsd),
            categoryColor: null,
            categoryEmoji: null,
            categoryIcon: null,
            categoryId: null,
            categoryName: null,
            createdBy: null,
            currency: account.currency,
            customColor: null,
            date: row.date,
            day: startOfDay(row.date),
            emoji: null,
            ends: null,
            exchangeRate: null,
            exchangeRateType: null,
            excludedFromTotals: row.adjustment,
            feeForId: null,
            icon: null,
            id: row.id,
            imageColor: null,
            imageUri: null,
            income: into,
            installmentId: null,
            lent: 0,
            moved: { arrived: amount, arrivedCurrency: account.currency, fees: [], outside: null, sent: amount },
            note: row.note === "" ? route : row.note,
            recurringAnchorDay: null,
            recurringCoefficient: 1,
            recurringEndDate: null,
            recurringType: 0,
            share: null,
            sign: into ? "+" : "-",
            transferId: row.id,
            unreviewed: false,
            uncleared: false,
            unsent: false,
        };
    });
}
