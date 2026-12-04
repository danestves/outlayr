import { utcDateString } from "@outlayr/money/dates";
import { grownBalance } from "@outlayr/money/fixed-yield";

import { localDayKey } from "./local-day";

// Matches the 182 days of history, so the dashed future never dwarfs the real past.
const PROJECTION_DAYS = 182;
const DAY_MS = 86_400_000;

export interface ProjectionPoint {
    date: string;
    value: number;
}

/** Through UTC, so every day is 24 hours long. */
function addDays(dateKey: string, days: number): string {
    const date = new Date(`${dateKey}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return utcDateString(date.getTime());
}

function daysBetween(fromKey: string, toKey: string): number {
    return Math.round((Date.parse(`${toKey}T00:00:00.000Z`) - Date.parse(`${fromKey}T00:00:00.000Z`)) / DAY_MS);
}

/**
 * Where the last real balance lands if the fixed yield keeps compounding untouched, one point per local day.
 * Nothing is posted: this is a forecast the chart draws dashed, never a ledger row.
 */
export function projectedBalanceSeries(
    last: { date: string; value: number },
    annualYield: number | null,
    maturity: Date | null,
    now: Date
): ProjectionPoint[] {
    if (annualYield === null || annualYield <= 0 || last.value <= 0) {
        return [];
    }
    const todayKey = localDayKey(now.getTime());
    const maturityKey = maturity === null ? null : localDayKey(maturity.getTime());
    if (maturityKey !== null && maturityKey <= todayKey) {
        return [];
    }
    const horizon = addDays(todayKey, PROJECTION_DAYS);
    const end = maturityKey === null || maturityKey > horizon ? horizon : maturityKey;
    const points: ProjectionPoint[] = [];
    for (let date = addDays(todayKey, 1); date <= end; date = addDays(date, 1)) {
        points.push({ date, value: grownBalance(last.value, annualYield, daysBetween(last.date, date)) });
    }
    return points;
}
