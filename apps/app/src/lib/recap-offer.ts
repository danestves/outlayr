import { round, rowsBetween, total } from "./dashboard-series-ledger";
import type { Ledger, Scope } from "./dashboard-series-ledger";
import type { Period } from "./dashboard-series-period";
import { browserProfileId, scopedStorageKey } from "./profile";

const CHANGED = "outlayr:recap-offer";

const keyOf = (userId: string | undefined) =>
    scopedStorageKey(`outlayr.recap-offer.${userId ?? "signed-out"}`, browserProfileId());

// Private mode refuses the write, and the row must still disappear for the month once dismissed.
const memory = new Map<string, number>();
const refusedWrites = new Set<string>();

export function readRecapOfferMark(userId: string | undefined): number | null {
    const key = keyOf(userId);
    if (refusedWrites.has(key)) {
        return memory.get(key) ?? null;
    }
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) {
            return memory.get(key) ?? null;
        }
        const mark = Number(raw);
        return Number.isInteger(mark) ? mark : null;
    } catch {
        return memory.get(key) ?? null;
    }
}

export function writeRecapOfferMark(userId: string | undefined, mark: number) {
    const key = keyOf(userId);
    memory.set(key, mark);
    try {
        localStorage.setItem(key, String(mark));
        refusedWrites.delete(key);
    } catch {
        refusedWrites.add(key);
    }
    window.dispatchEvent(new Event(CHANGED));
}

export function subscribeRecapOfferMark(onChange: () => void) {
    window.addEventListener(CHANGED, onChange);
    window.addEventListener("storage", onChange);
    return () => {
        window.removeEventListener(CHANGED, onChange);
        window.removeEventListener("storage", onChange);
    };
}

export interface RecapOfferFigures {
    days: number;
    entries: number;
    kept: number;
    spent: number;
}

/** Last month's totals for the offer, read from the same rows the recap page paints. */
export function recapOfferFigures(ledger: Ledger, scope: Scope, month: Period): RecapOfferFigures {
    const through = ledger.today < month.to ? ledger.today : month.to;
    const spentRows = rowsBetween(ledger, scope, month.from, through, false);
    const incomeRows = rowsBetween(ledger, scope, month.from, through, true);
    const days = new Set([...spentRows, ...incomeRows].map((row) => row.day)).size;
    const spent = total(ledger, spentRows);
    return {
        days,
        entries: spentRows.length + incomeRows.length,
        kept: round(ledger, total(ledger, incomeRows) - spent),
        spent,
    };
}
