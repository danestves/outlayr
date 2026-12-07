import { valueCell } from "@outlayr/money/currency-totals";
import type { RateTable } from "@outlayr/money/valuation";

import type { PlottedCell } from "./goal-balance-series";
import { localDayKey, startOfLocalDay } from "./local-day";
import { roundToMinorUnits } from "./money";

export interface StatementDays {
    paymentDay: number;
    statementDay: number;
}

export interface StatementCycle {
    closedOn: Date;
    dueOn: Date;
    nextCloseOn: Date;
}

export interface BilledLater {
    accountId: string;
    currency: string;
    purchasedOn: Date | null;
    rows: readonly { dueDate: Date; remaining: number }[];
}

function onDay(year: number, month: number, day: number): Date {
    const last = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(day, last));
}

function closeOn(statementDay: number, nowMs: number): Date {
    const today = new Date(nowMs);
    const thisMonth = onDay(today.getFullYear(), today.getMonth(), statementDay);
    return thisMonth.getTime() < startOfLocalDay(nowMs)
        ? thisMonth
        : onDay(today.getFullYear(), today.getMonth() - 1, statementDay);
}

export function statementCloseAfter(closedOn: Date, statementDay: number): Date {
    return onDay(closedOn.getFullYear(), closedOn.getMonth() + 1, statementDay);
}

/** The close only depends on `statementDay`, so a card without a payment day can still know it. */
export function nextStatementCloseOn(statementDay: number, nowMs: number): Date {
    return statementCloseAfter(closeOn(statementDay, nowMs), statementDay);
}

export function statementCycle({ paymentDay, statementDay }: StatementDays, nowMs: number): StatementCycle {
    const closedOn = closeOn(statementDay, nowMs);
    const year = closedOn.getFullYear();
    const month = closedOn.getMonth();
    const sameMonth = onDay(year, month, paymentDay);
    return {
        closedOn,
        dueOn: sameMonth.getTime() > closedOn.getTime() ? sameMonth : onDay(year, month + 1, paymentDay),
        nextCloseOn: statementCloseAfter(closedOn, statementDay),
    };
}

/**
 * Whether a statement already bills this purchase's row: bought by the close and due by the payment day, on this
 * account and in this currency. `notYetBilled` counts the rest of a purchase made by the close, and the Upcoming
 * list drops cuotas it catches.
 */
export function billedInStatement(
    card: { accountId: string; currency: string },
    cycle: { closedOn: Date; dueOn: Date },
    purchase: { accountId: string; currency: string; purchasedOn: Date | null },
    dueDate: Date
): boolean {
    if (purchase.accountId !== card.accountId || purchase.currency !== card.currency) {
        return false;
    }
    if (purchase.purchasedOn === null) {
        return false;
    }
    const closeKey = localDayKey(cycle.closedOn.getTime());
    return (
        localDayKey(purchase.purchasedOn.getTime()) <= closeKey &&
        localDayKey(dueDate.getTime()) <= localDayKey(cycle.dueOn.getTime())
    );
}

export function notYetBilled(
    plans: readonly BilledLater[],
    card: { accountId: string; currency: string; cycle: StatementCycle }
): number {
    const closeKey = localDayKey(card.cycle.closedOn.getTime());
    let total = 0;
    for (const plan of plans) {
        if (plan.purchasedOn === null || localDayKey(plan.purchasedOn.getTime()) > closeKey) {
            continue;
        }
        for (const row of plan.rows) {
            if (!billedInStatement(card, card.cycle, plan, row.dueDate)) {
                total += row.remaining;
            }
        }
    }
    return total;
}

export function statementBalance(
    account: { currency: string; initialBalance: number },
    cells: readonly PlottedCell[],
    rates: RateTable,
    closedOn: Date,
    billedLater: number
): number {
    const closeKey = localDayKey(closedOn.getTime());
    let atClose = account.initialBalance;
    let inSince = 0;
    for (const cell of cells) {
        const value = valueCell(cell, account.currency, rates);
        if (cell.plotDay <= closeKey) {
            atClose += cell.income ? value : -value;
        } else if (cell.income) {
            inSince += value;
        }
    }
    return roundToMinorUnits(Math.max(0, -atClose - billedLater - inSince), account.currency);
}
