import { toAccountKind } from "@outlayr/money/account-kind";
import { startOfDay } from "@outlayr/money/calendar";
import type { CurrencyEntry } from "@outlayr/money/currency-totals";

import { billedInStatement } from "@/domain/card-statement";
import { orderName } from "@/domain/order-name";
import { translateNow } from "@/i18n/runtime";

import type { CardStatement } from "./card-statement";
import type { PlanWithStanding, PurchaseRow } from "./installments-core";

export interface DuePaymentBase extends CurrencyEntry {
    accountId: string;
    /** Positive, stated in `currency`. */
    amount: number;
    currency: string;
    /** Mirrors `dueOn`, so `currencyTotals` takes a result without a map. */
    date: Date;
    dueOn: Date;
    id: string;
    income: false;
    name: string;
}

export interface CuotaDuePayment extends DuePaymentBase {
    /** Installments after the upfront one. */
    count: number;
    /** The row's sequence; 0 is the upfront. */
    index: number;
    installmentId: string;
    kind: "cuota";
    overdue: boolean;
    planId: string;
    purchase: PurchaseRow | null;
}

export interface CardDuePayment extends DuePaymentBase {
    closedOn: Date;
    kind: "card";
}

export interface DebtDuePayment extends DuePaymentBase {
    goalId: string;
    kind: "debt";
    person: boolean;
}

export type DuePayment = CuotaDuePayment | CardDuePayment | DebtDuePayment;

export interface CardDueInput {
    account: {
        currency: string;
        id: string;
        kind?: string | null;
        name: string;
        paymentDay: number | null;
        statementDay: number | null;
    };
    statement: CardStatement | null;
}

export interface PayoffDueInput {
    account: { currency: string; id: string; kind?: string | null; name: string };
    goalId: string;
    owed: number;
    targetDate: Date;
}

export interface DuePaymentsInput {
    cards: readonly CardDueInput[];
    now: Date;
    payoffs: readonly PayoffDueInput[];
    plans: readonly PlanWithStanding[];
}

/** Overdue cuotas and every payment due from today on, soonest first. */
export function duePayments({ cards, now, payoffs, plans }: DuePaymentsInput): DuePayment[] {
    const today = startOfDay(now);
    const dues: DuePayment[] = [];

    for (const { plan, purchase, standing } of plans) {
        const count = standing.rows.filter(({ row }) => row.sequence > 0).length;
        const name = orderName(translateNow, purchase);
        for (const row of standing.rows) {
            if (row.status === "paid") {
                continue;
            }
            const dueOn = startOfDay(row.row.dueDate);
            dues.push({
                accountId: plan.accountId,
                amount: row.remaining,
                count,
                currency: plan.currency,
                date: dueOn,
                dueOn,
                id: `cuota:${row.row.id}`,
                income: false,
                index: row.row.sequence,
                installmentId: row.row.id,
                kind: "cuota",
                name,
                overdue: dueOn.getTime() < today.getTime(),
                planId: plan.id,
                purchase,
            });
        }
    }

    for (const { account, statement } of cards) {
        if (
            toAccountKind(account.kind) !== "liability" ||
            account.paymentDay === null ||
            account.statementDay === null ||
            statement === null ||
            statement.due === null ||
            !(statement.due > 0)
        ) {
            continue;
        }
        const dueOn = startOfDay(statement.cycle.dueOn);
        if (dueOn.getTime() < today.getTime()) {
            continue;
        }
        dues.push({
            accountId: account.id,
            amount: statement.due,
            closedOn: statement.cycle.closedOn,
            currency: account.currency,
            date: dueOn,
            dueOn,
            id: `card:${account.id}`,
            income: false,
            kind: "card",
            name: account.name,
        });
    }

    for (const payoff of payoffs) {
        const dueOn = startOfDay(payoff.targetDate);
        if (!(payoff.owed > 0) || dueOn.getTime() < today.getTime()) {
            continue;
        }
        dues.push({
            accountId: payoff.account.id,
            amount: payoff.owed,
            currency: payoff.account.currency,
            date: dueOn,
            dueOn,
            goalId: payoff.goalId,
            id: `debt:${payoff.goalId}`,
            income: false,
            kind: "debt",
            name: payoff.account.name,
            person: toAccountKind(payoff.account.kind) === "person",
        });
    }

    return dues.sort((a, b) => a.dueOn.getTime() - b.dueOn.getTime());
}

/** Drops a cuota a listed card already bills, so one payment is not shown as two. */
export function withoutBilledCuotas(dues: readonly DuePayment[]): DuePayment[] {
    const cards = dues.filter((due): due is CardDuePayment => due.kind === "card");
    return dues.filter((due) => due.kind !== "cuota" || !billedByListedCard(due, cards));
}

/** What the Upcoming list shows: every card and debt, the cuotas it can see, less what a card already bills. */
export function listedPayments(dues: readonly DuePayment[], now: Date): DuePayment[] {
    const today = startOfDay(now);
    const throughNextMonth = new Date(today.getFullYear(), today.getMonth() + 2, 1);
    const nextByPlan = new Map<string, CuotaDuePayment>();
    for (const due of dues) {
        if (due.kind !== "cuota") {
            continue;
        }
        const held = nextByPlan.get(due.planId);
        if (held === undefined || due.dueOn.getTime() < held.dueOn.getTime()) {
            nextByPlan.set(due.planId, due);
        }
    }
    const visible = dues.filter((due) => {
        if (due.kind !== "cuota") {
            return true;
        }
        const next = nextByPlan.get(due.planId);
        return due.dueOn.getTime() < throughNextMonth.getTime() || next?.id === due.id;
    });
    return withoutBilledCuotas(visible);
}

/**
 * The dues a total counts in `[from, to)`, plus overdue cuotas. A payoff due in the range replaces its account's
 * other dues, since that figure is the whole balance.
 */
export function dueBetween(dues: readonly DuePayment[], from: Date, to: Date): DuePayment[] {
    const start = from.getTime();
    const end = to.getTime();
    const picked = new Map<string, DuePayment>();
    for (const due of dues) {
        const inRange = due.dueOn.getTime() >= start && due.dueOn.getTime() < end;
        if (inRange || (due.kind === "cuota" && due.overdue)) {
            picked.set(due.id, due);
        }
    }
    const payoffAccounts = new Set(
        [...picked.values()]
            .filter((due) => due.kind === "debt" && due.dueOn.getTime() >= start && due.dueOn.getTime() < end)
            .map((due) => due.accountId)
    );
    return [...picked.values()]
        .filter((due) => !payoffAccounts.has(due.accountId) || due.kind === "debt")
        .sort((a, b) => a.dueOn.getTime() - b.dueOn.getTime());
}

function billedByListedCard(cuota: CuotaDuePayment, cards: readonly CardDuePayment[]): boolean {
    return cards.some(
        (card) =>
            card.accountId === cuota.accountId &&
            card.currency === cuota.currency &&
            billedInStatement(
                card,
                { closedOn: card.closedOn, dueOn: card.dueOn },
                {
                    accountId: cuota.accountId,
                    currency: cuota.currency,
                    purchasedOn: cuota.purchase?.date ?? null,
                },
                cuota.dueOn
            )
    );
}
