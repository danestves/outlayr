import { previousMonth, recapRowVisible } from "./recap-month";

export const RECAP_OFFER_MIN_ENTRIES = 5;
export const RECAP_OFFER_MIN_DAYS = 3;

// Year and month as one number (202611), so a time zone change cannot move the mark into another month.
export function recapOfferMark(month: Date): number {
    return month.getFullYear() * 100 + month.getMonth() + 1;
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
