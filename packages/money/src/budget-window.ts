import { addDays, DEFAULT_CALENDAR, monthPeriodStart, startOfDay, startOfWeek, startOfYear } from "./calendar";
import type { CalendarSettings } from "./calendar";
import { addMonths } from "./recurrence";

/** Mirrors the Swift `Budget.type` codes. */
export const BUDGET_TYPE = {
    day: 1,
    month: 3,
    week: 2,
    year: 4,
} as const;

export interface BudgetWindow {
    end: Date;
    start: Date;
}

// A window opening at its day's first instant reads 01:00 on a day whose midnight the clocks skip, so a
// stepped edge goes back to its own day's first instant instead of carrying that hour forward.
const keepDayStart = (from: Date, to: Date) => (startOfDay(from).getTime() === from.getTime() ? startOfDay(to) : to);

const stepDays = (date: Date, n: number, wall: boolean) => {
    if (!wall) {
        return keepDayStart(date, addDays(date, n));
    }
    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() + n);
    return d;
};

const stepMonths = (date: Date, n: number, wall: boolean) => {
    if (!wall) {
        return keepDayStart(date, addMonths(date, n, date.getDate()));
    }
    const d = new Date(
        Date.UTC(
            date.getUTCFullYear(),
            date.getUTCMonth() + n,
            1,
            date.getUTCHours(),
            date.getUTCMinutes(),
            date.getUTCSeconds(),
            date.getUTCMilliseconds()
        )
    );
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(date.getUTCDate(), lastDay));
    return d;
};

export function periodEnd(start: Date, type: number, wall = false): Date {
    switch (type) {
        case BUDGET_TYPE.day: {
            return stepDays(start, 1, wall);
        }
        case BUDGET_TYPE.week: {
            return stepDays(start, 7, wall);
        }
        case BUDGET_TYPE.month: {
            return stepMonths(start, 1, wall);
        }
        case BUDGET_TYPE.year: {
            return stepMonths(start, 12, wall);
        }
        default: {
            return new Date(start);
        }
    }
}

export function startOfPeriod(now: Date, type: number, calendar: CalendarSettings = DEFAULT_CALENDAR): Date {
    switch (type) {
        case BUDGET_TYPE.day: {
            return startOfDay(now);
        }
        case BUDGET_TYPE.week: {
            return startOfWeek(now, calendar.firstWeekday);
        }
        case BUDGET_TYPE.month: {
            return monthPeriodStart(now, calendar.firstDayOfMonth);
        }
        case BUDGET_TYPE.year: {
            return startOfYear(now);
        }
        default: {
            return startOfDay(now);
        }
    }
}

// The `end > start` guard stops an unknown or zero-length type from looping forever.
export function advanceBudgetWindow(startDate: Date, type: number, now: Date, wall = false): BudgetWindow {
    let start = new Date(startDate);
    let end = periodEnd(start, type, wall);
    while (end.getTime() <= now.getTime() && end.getTime() > start.getTime()) {
        start = end;
        end = periodEnd(start, type, wall);
    }
    return { end, start };
}

export function previousPeriodStart(start: Date, type: number, wall = false): Date {
    switch (type) {
        case BUDGET_TYPE.day: {
            return stepDays(start, -1, wall);
        }
        case BUDGET_TYPE.week: {
            return stepDays(start, -7, wall);
        }
        case BUDGET_TYPE.month: {
            return stepMonths(start, -1, wall);
        }
        case BUDGET_TYPE.year: {
            return stepMonths(start, -12, wall);
        }
        default: {
            return new Date(start);
        }
    }
}

export function shiftWindow(start: Date, type: number, offset: number): BudgetWindow {
    let cursor = new Date(start);
    for (let step = 0; step < Math.abs(offset); step += 1) {
        const next = offset < 0 ? previousPeriodStart(cursor, type) : periodEnd(cursor, type);
        if (next.getTime() === cursor.getTime()) {
            break;
        }
        cursor = next;
    }
    return { end: periodEnd(cursor, type), start: cursor };
}

/** 100 years of months, or three of days. */
const MAX_PERIODS_BACK = 1200;

// The oldest entry is the floor, not the budget's anchor: the anchor rolls forward.
export function periodsBackTo(currentStart: Date, type: number, earliest: Date | null): number {
    if (!earliest) {
        return 0;
    }
    let steps = 0;
    let start = currentStart;
    while (steps < MAX_PERIODS_BACK && start.getTime() > earliest.getTime()) {
        const previous = previousPeriodStart(start, type);
        if (previous.getTime() >= start.getTime()) {
            break;
        }
        start = previous;
        steps += 1;
    }
    return steps;
}

// Before #1041 a start on a skipped midnight carried that day's first hour into every saved edge. Walking
// back at the same time of day finds that day again. The walk stops a period before the budget existed,
// since a picked start is never older, so a midnight from another zone isn't matched to an earlier skip.
export function healSkippedMidnightStart(start: Date, type: number, created: Date | null): Date {
    const readsMidnight = start.getHours() === 0 && start.getMinutes() === 0;
    if (!created || readsMidnight || startOfDay(start).getTime() === start.getTime()) {
        return start;
    }
    const floor = previousPeriodStart(created, type).getTime();
    let cursor = start;
    let previous = previousPeriodStart(cursor, type);
    while (previous.getTime() >= floor && previous.getTime() < cursor.getTime()) {
        if (startOfDay(previous).getTime() === previous.getTime()) {
            return startOfDay(start);
        }
        cursor = previous;
        previous = previousPeriodStart(cursor, type);
    }
    return start;
}

export function windowEndMs(window: BudgetWindow, nowMs: number): number {
    return Math.min(window.end.getTime() - 1, nowMs);
}
