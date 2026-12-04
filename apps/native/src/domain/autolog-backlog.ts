import { isUsdValued } from "@outlayr/money/currency";
import { utcDateString } from "@outlayr/money/dates";
import { institutionCurrency } from "@outlayr/money/institution-map";
import { valueExactIn } from "@outlayr/money/valuation";
import type { RateTable } from "@outlayr/money/valuation";

import type { PendingWrite } from "@/lib/queue-file";

import { detectCurrency } from "./detect-currency";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Held captures older than this start unselected: the person is more likely to remember the recent ones. */
export const BACKLOG_WINDOW_MS = 30 * DAY_MS;

export function isRecentHeldCapture(write: PendingWrite, nowMs: number): boolean {
    return write.date >= nowMs - BACKLOG_WINDOW_MS;
}

const newestFirst = (a: PendingWrite, b: PendingWrite) => b.date - a.date;

export function splitHeldCaptures(writes: readonly PendingWrite[], nowMs: number) {
    const recent: PendingWrite[] = [];
    const older: PendingWrite[] = [];
    for (const write of writes) {
        if (isRecentHeldCapture(write, nowMs)) {
            recent.push(write);
        } else {
            older.push(write);
        }
    }
    return { older: older.sort(newestFirst), recent: recent.sort(newestFirst) };
}

export function defaultHeldSelection(writes: readonly PendingWrite[], nowMs: number): ReadonlySet<string> {
    const selected = new Set<string>();
    for (const write of writes) {
        if (isRecentHeldCapture(write, nowMs)) {
            selected.add(write.id);
        }
    }
    return selected;
}

export function printedCurrency(write: PendingWrite, guesses: readonly (string | null | undefined)[]): string | null {
    const pinned = write.currency?.trim().toUpperCase();
    if (pinned) {
        return pinned;
    }
    const app = write.card ? institutionCurrency(write.card) : null;
    return detectCurrency(write.amountText, [app, ...guesses]);
}

export function heldCaptureCurrency(
    write: PendingWrite,
    deviceCurrency: string | null,
    ledgerCurrency: string
): string {
    return printedCurrency(write, [deviceCurrency, write.currencyHint]) ?? ledgerCurrency;
}

/**
 * The selected captures' net cost in the display currency, or null when a held write has no rate to get there: a held
 * capture stores no frozen `amountUsd`, so only its own currency and USD can be valued.
 */
export function heldCapturesValueIn(
    writes: readonly PendingWrite[],
    displayCurrency: string,
    rates: RateTable,
    deviceCurrency: string | null,
    ledgerCurrency: string
): number | null {
    let total = 0;
    for (const write of writes) {
        const value = heldValueIn(write, displayCurrency, rates, deviceCurrency, ledgerCurrency);
        if (value === null) {
            return null;
        }
        total += write.income ? -value : value;
    }
    return total;
}

function heldValueIn(
    write: PendingWrite,
    displayCurrency: string,
    rates: RateTable,
    deviceCurrency: string | null,
    ledgerCurrency: string
): number | null {
    const currency = heldCaptureCurrency(write, deviceCurrency, ledgerCurrency);
    if (currency === displayCurrency) {
        return write.amount;
    }
    if (!isUsdValued(currency)) {
        return null;
    }
    return (
        valueExactIn(
            {
                amount: write.amount,
                amountUsd: write.amount,
                currency,
                dateKey: utcDateString(write.date),
            },
            displayCurrency,
            rates
        ) ?? null
    );
}
