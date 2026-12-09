import { overallBudgetFigures } from "@outlayr/money/budget-figures";
import type { StoredBudget } from "@outlayr/money/budget-figures";
import { spentForMain } from "@outlayr/money/budget-spent";
import { BUDGET_TYPE, startOfPeriod } from "@outlayr/money/budget-window";
import { addDays } from "@outlayr/money/calendar";
import { utcDateString } from "@outlayr/money/dates";

import { useSetting } from "@/contexts/display-settings-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useExpenseContributions } from "@/data/budgets";
import { useNow } from "@/data/use-now";
import { useValuation } from "@/data/use-valuation";
import type { Database } from "@/db/client";
import { leftPerDay } from "@/domain/budget-math";
import { daysInMonthPeriod } from "@/domain/daily-allowance";
import { startOfLocalDay } from "@/domain/local-day";

export interface DailySpend {
    amount: number;
    currency: string;
    perDay: number;
    periodEnd: Date;
    spentToday: number;
}

/** The month's budget read the way the plan prints it: what one day gets, and what the month already took. */
export function useDailySpend(db: Database, amount: number): DailySpend {
    const currency = useGlobalCurrency(db);
    const nowMs = useNow();
    const firstDayOfMonth = useSetting("firstDayOfMonth");
    const firstWeekday = useSetting("firstWeekday");
    const now = new Date(nowMs);
    const days = daysInMonthPeriod(now, firstDayOfMonth);
    const periodStart = startOfPeriod(now, BUDGET_TYPE.month, { firstDayOfMonth, firstWeekday });
    const sinceMs = Date.parse(utcDateString(periodStart.getTime()));
    const contributions = useExpenseContributions(db, nowMs, sinceMs);
    const { displayCurrency, rates } = useValuation(db);
    const draft: StoredBudget = {
        amount: Math.abs(amount),
        amountUsd: null,
        currency,
        dateCreated: now,
        rollover: false,
        startDate: periodStart,
        type: BUDGET_TYPE.month,
    };
    const figures = overallBudgetFigures(draft, contributions, { displayCurrency, now, rates });
    const perDay = figures.leftover < 0 ? 0 : leftPerDay(figures.leftover, figures.window, now);

    return {
        amount: Math.abs(amount),
        currency,
        perDay,
        periodEnd: addDays(periodStart, days - 1),
        spentToday: spentForMain(contributions, new Date(startOfLocalDay(nowMs)), now),
    };
}
