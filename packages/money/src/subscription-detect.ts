import { startOfDay } from "./calendar";
import { descriptorKey, isMatchableKey } from "./merchant-key";
import { nextDate, RECURRING_TYPE } from "./recurrence";

export interface DetectableEntry {
    id: string;
    note: string | null;
    amount: number;
    currency: string | null;
    date: Date;
    income: boolean;
    recurringType: number;
    onceRecurring: boolean;
    transferId: string | null;
    installmentId: string | null;
    feeForId: string | null;
}

export interface DetectedSubscription {
    key: string;
    latestId: string;
    merchant: string;
    currency: string | null;
    amount: number;
    previousAmount: number | null;
    recurringType: number;
    coefficient: number;
    anchorDay: number | null;
    chargeCount: number;
    nextDate: Date;
}

const DAY_MS = 86_400_000;
const MONTHLY_ANCHOR_TOLERANCE = 4;
// Weekly runs at one store are groceries far more often than subscriptions, so only a fixed price passes.
const FIXED_PRICE_TOLERANCE = 0.02;
const VARYING_BILL_TOLERANCE = 0.35;
const PRICE_STEP = 1.005;
const STABLE_PRICE_TOLERANCE = 0.01;

interface Cadence {
    amountTolerance: number;
    coefficient: number;
    maxGap: number;
    minCharges: number;
    minGap: number;
    periodDays: number;
    type: number;
}

const WEEKLY: Cadence = {
    amountTolerance: FIXED_PRICE_TOLERANCE,
    coefficient: 1,
    maxGap: 8,
    minCharges: 3,
    minGap: 6,
    periodDays: 7,
    type: RECURRING_TYPE.weekly,
};
const FORTNIGHTLY: Cadence = {
    amountTolerance: FIXED_PRICE_TOLERANCE,
    coefficient: 2,
    maxGap: 15,
    minCharges: 3,
    minGap: 13,
    periodDays: 14,
    type: RECURRING_TYPE.weekly,
};
const MONTHLY: Cadence = {
    amountTolerance: VARYING_BILL_TOLERANCE,
    coefficient: 1,
    maxGap: 35,
    minCharges: 3,
    minGap: 26,
    periodDays: 30,
    type: RECURRING_TYPE.monthly,
};
const YEARLY: Cadence = {
    amountTolerance: VARYING_BILL_TOLERANCE,
    coefficient: 1,
    maxGap: 375,
    minCharges: 2,
    minGap: 355,
    periodDays: 365,
    type: RECURRING_TYPE.yearly,
};

const CADENCES: readonly Cadence[] = [WEEKLY, FORTNIGHTLY, MONTHLY, YEARLY];

interface MerchantGroup {
    key: string;
    currency: string | null;
    entries: DetectableEntry[];
}

interface CadenceRun {
    cadence: Cadence;
    run: DetectableEntry[];
}

// Epoch-style day number built from local parts, so a DST shift never turns a 7-day gap into 6.96.
function localDayNumber(date: Date): number {
    const day = startOfDay(date);
    return Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / DAY_MS;
}

function gapInDays(earlier: Date, later: Date): number {
    return localDayNumber(later) - localDayNumber(earlier);
}

function dayOfMonth(date: Date): number {
    return startOfDay(date).getDate();
}

function monthlySpread(entries: readonly DetectableEntry[]): number {
    let lowest = 31;
    let highest = 1;
    for (const entry of entries) {
        const day = dayOfMonth(entry.date);
        lowest = Math.min(lowest, day);
        highest = Math.max(highest, day);
    }
    return highest - lowest;
}

function isLastDayOfMonth(date: Date): boolean {
    const day = startOfDay(date);
    return new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate() === day.getDate();
}

function anchorOf(entries: readonly DetectableEntry[]): number {
    // Billed on the last day of each month: 31 makes the schedule clamp to every month end, not stick to the 30th.
    if (entries.every((entry) => isLastDayOfMonth(entry.date))) {
        return 31;
    }
    const counts = new Map<number, number>();
    for (const entry of entries) {
        const day = dayOfMonth(entry.date);
        counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    let anchor = 1;
    let best = 0;
    for (const [day, count] of counts) {
        if (count > best || (count === best && day > anchor)) {
            anchor = day;
            best = count;
        }
    }
    return anchor;
}

function median(values: readonly number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
        return sorted[middle] ?? 0;
    }
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function cadenceFor(gap: number): Cadence | null {
    for (const cadence of CADENCES) {
        if (gap >= cadence.minGap && gap <= cadence.maxGap) {
            return cadence;
        }
    }
    return null;
}

function fitsCadence(cadence: Cadence, gap: number, run: readonly DetectableEntry[]): boolean {
    if (gap < cadence.minGap || gap > cadence.maxGap) {
        return false;
    }
    return cadence !== MONTHLY || monthlySpread(run) <= MONTHLY_ANCHOR_TOLERANCE;
}

function runOf(charges: readonly DetectableEntry[]): CadenceRun | null {
    const latest = charges.at(-1);
    const previous = charges.at(-2);
    if (!latest || !previous) {
        return null;
    }
    const latestGap = gapInDays(previous.date, latest.date);
    const cadence = cadenceFor(latestGap);
    if (!cadence || !fitsCadence(cadence, latestGap, [previous, latest])) {
        return null;
    }
    let start = charges.length - 2;
    while (start > 0) {
        const earlier = charges[start - 1];
        const later = charges[start];
        if (!earlier || !later) {
            break;
        }
        const gap = gapInDays(earlier.date, later.date);
        if (!fitsCadence(cadence, gap, charges.slice(start - 1))) {
            break;
        }
        start -= 1;
    }
    const run = charges.slice(start);
    return run.length >= cadence.minCharges ? { cadence, run } : null;
}

function amountsFit({ cadence, run }: CadenceRun): boolean {
    const middle = median(run.map((entry) => entry.amount));
    return run.every((entry) => Math.abs(entry.amount - middle) <= middle * cadence.amountTolerance);
}

function previousAmountOf(run: readonly DetectableEntry[]): number | null {
    const latest = run.at(-1);
    const previous = run.at(-2);
    if (!latest || !previous || latest.amount <= previous.amount * PRICE_STEP) {
        return null;
    }
    const stable = run
        .slice(0, -2)
        .every((entry) => Math.abs(entry.amount - previous.amount) <= previous.amount * STABLE_PRICE_TOLERANCE);
    return stable ? previous.amount : null;
}

function isCandidate(entry: DetectableEntry): boolean {
    if (entry.income || entry.transferId != null || entry.installmentId != null || entry.feeForId != null) {
        return false;
    }
    return entry.amount > 0 && isMatchableKey(descriptorKey(entry.note ?? ""));
}

function groupCandidates(entries: readonly DetectableEntry[]): MerchantGroup[] {
    const groups = new Map<string, MerchantGroup>();
    for (const entry of entries) {
        if (!isCandidate(entry)) {
            continue;
        }
        const key = `${descriptorKey(entry.note ?? "")}|${entry.currency ?? ""}`;
        const group = groups.get(key);
        if (group) {
            group.entries.push(entry);
            continue;
        }
        groups.set(key, { currency: entry.currency, entries: [entry], key });
    }
    return [...groups.values()];
}

// A duplicate row for the same purchase lands on one local day; the larger one carries the real amount.
function dedupeSameDay(entries: readonly DetectableEntry[]): DetectableEntry[] {
    const kept: DetectableEntry[] = [];
    for (const entry of entries) {
        const previous = kept.at(-1);
        if (previous && gapInDays(previous.date, entry.date) === 0) {
            if (entry.amount > previous.amount) {
                kept[kept.length - 1] = entry;
            }
            continue;
        }
        kept.push(entry);
    }
    return kept;
}

function detectGroup(group: MerchantGroup, now: Date): DetectedSubscription | null {
    if (group.entries.some((entry) => entry.recurringType > 0 || entry.onceRecurring)) {
        return null;
    }
    const charges = dedupeSameDay([...group.entries].sort((a, b) => a.date.getTime() - b.date.getTime()));
    const found = runOf(charges);
    if (!found) {
        return null;
    }
    const { cadence } = found;
    // An intro price followed by a steady one is one subscription, so drop only the charges that do not fit.
    let run: DetectableEntry[] | null = null;
    let size = found.run.length;
    while (size >= cadence.minCharges) {
        const suffix = found.run.slice(-size);
        if (amountsFit({ cadence, run: suffix })) {
            run = suffix;
            break;
        }
        size -= 1;
    }
    if (!run) {
        return null;
    }
    const latest = run.at(-1);
    if (!latest) {
        return null;
    }
    let anchorDay: number | null = null;
    // A yearly run has one charge per year, so only the latest one dates the next.
    if (cadence.type === RECURRING_TYPE.yearly) {
        anchorDay = dayOfMonth(latest.date);
    } else if (cadence.type === RECURRING_TYPE.monthly) {
        anchorDay = anchorOf(run);
    }
    let next = nextDate(startOfDay(latest.date), cadence.type, cadence.coefficient, anchorDay);
    if (!next || gapInDays(next, now) > cadence.periodDays / 2) {
        return null;
    }
    // Tracking schedules the first charge after today, so a charge that is merely late is not the next one.
    const today = startOfDay(now).getTime();
    while (next && next.getTime() <= today) {
        next = nextDate(next, cadence.type, cadence.coefficient, anchorDay);
    }
    if (!next) {
        return null;
    }
    return {
        amount: latest.amount,
        anchorDay,
        chargeCount: run.length,
        coefficient: cadence.coefficient,
        currency: group.currency,
        key: group.key,
        latestId: latest.id,
        merchant: latest.note ?? "",
        nextDate: next,
        previousAmount: previousAmountOf(run),
        recurringType: cadence.type,
    };
}

export function detectSubscriptions(entries: readonly DetectableEntry[], now: Date): DetectedSubscription[] {
    const detected: DetectedSubscription[] = [];
    for (const group of groupCandidates(entries)) {
        const found = detectGroup(group, now);
        if (found) {
            detected.push(found);
        }
    }
    return detected.sort((a, b) => a.nextDate.getTime() - b.nextDate.getTime() || a.merchant.localeCompare(b.merchant));
}
