import { addMonths, firstOfMonth } from "./calendar";

export const RECAP_OFFER_MIN_ENTRIES = 5;
export const RECAP_OFFER_MIN_DAYS = 3;

const RECAP_ROW_DAYS = 7;

// Year and month as one number (202611), so a time zone change cannot move the mark into another month.
export function recapOfferMark(month: Date): number {
    return month.getFullYear() * 100 + month.getMonth() + 1;
}

export function recapMonthKey(month: Date): string {
    return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
}

export function previousMonth(now: Date): Date {
    return addMonths(firstOfMonth(now), -1);
}

export function recapRowVisible(now: Date): boolean {
    return now.getDate() <= RECAP_ROW_DAYS;
}

/** The month to recap when the offer may open now, or null. Opens once per month, in the first week only. */
export function monthlyRecapOfferMonth({
    blocked,
    locked,
    now,
    seen,
}: {
    blocked: boolean;
    locked: boolean;
    now: Date;
    seen: number;
}): Date | null {
    if (blocked || !locked || !recapRowVisible(now)) {
        return null;
    }
    const month = previousMonth(now);
    return seen < recapOfferMark(month) ? month : null;
}

export function recapOfferWorthShowing(recap: { daysLogged: number; entries: number }): boolean {
    return recap.entries >= RECAP_OFFER_MIN_ENTRIES && recap.daysLogged >= RECAP_OFFER_MIN_DAYS;
}
