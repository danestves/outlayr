import { firstOfMonth } from "@outlayr/money/calendar";
import { previousMonth } from "@outlayr/money/monthly-recap-offer";

export { previousMonth, recapMonthKey, recapRowVisible } from "@outlayr/money/monthly-recap-offer";

const MONTH_KEY = /^(\d{4})-(\d{2})$/;

export function recapMonth(key: string | undefined, now: Date): Date {
    const match = key === undefined ? null : MONTH_KEY.exec(key);
    if (match === null) {
        return previousMonth(now);
    }
    const month = new Date(Number(match[1]), Number(match[2]) - 1, 1);
    return month.getTime() > firstOfMonth(now).getTime() || Number.isNaN(month.getTime()) ? previousMonth(now) : month;
}
