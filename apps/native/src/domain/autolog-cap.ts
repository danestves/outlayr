import type { AutologSource } from "@/lib/queue-file";
import type { Entitlement } from "@/lib/revenuecat-service";

import type { AutologAccess, AutologNudge, AutologUsage } from "./meta-values";
import { FREE_FILLED_PER_MONTH } from "./pro-limits";

export function autologAccessOf(entitlement: Entitlement, sellable: boolean): AutologAccess {
    if (!sellable || entitlement.kind === "unconfigured" || entitlement.kind === "pro") {
        return "open";
    }
    return entitlement.kind === "free" ? "free" : "pending";
}

export function autologMonthKey(at: number): string {
    const day = new Date(at);
    return `${day.getFullYear()}-${day.getMonth() + 1}`;
}

export function monthUsage(usage: AutologUsage, at: number) {
    return usage[autologMonthKey(at)] ?? { held: false, used: 0 };
}

export function countsAsAutolog(source: AutologSource): boolean {
    return source === "wallet" || source === "notification";
}

export function autologExpenseCount(source: AutologSource, income: boolean): number {
    return countsAsAutolog(source) && !income ? 1 : 0;
}

// Captures draw from the same counter, so a month filled by voice or receipts holds the next autolog entry too. An
// unconfirmed plan caps like free: a held entry can still be added once Pro is confirmed, a filed one can't be undone.
export function filledPoolFull(usage: AutologUsage, access: AutologAccess, at: number): boolean {
    return access !== "open" && monthUsage(usage, at).used >= FREE_FILLED_PER_MONTH;
}

export function holdsAutolog(usage: AutologUsage, access: AutologAccess, source: AutologSource, at: number): boolean {
    return countsAsAutolog(source) && filledPoolFull(usage, access, at);
}

export function withAutologEntry(usage: AutologUsage, at: number, outcome: "applied" | "held"): AutologUsage {
    const key = autologMonthKey(at);
    const month = monthUsage(usage, at);
    return {
        ...usage,
        [key]: outcome === "applied" ? { ...month, used: month.used + 1 } : { ...month, held: true },
    };
}

// Entries left at which each nudge stage starts: one heads-up near the cap, one more just before it.
const NUDGE_AT_LEFT = [5, 2] as const;

/** The heads-up before the free pool fills, or null once dismissed for this stage or when the paused banner shows. */
export function dueAutologNudge(usage: AutologUsage, access: AutologAccess, nudge: AutologNudge | null, at: number) {
    const left = FREE_FILLED_PER_MONTH - monthUsage(usage, at).used;
    if (access !== "free" || left <= 0) {
        return null;
    }
    const stage = NUDGE_AT_LEFT.filter((from) => left <= from).length;
    const month = autologMonthKey(at);
    const dismissed = nudge?.month === month ? nudge.dismissed : 0;
    if (stage <= dismissed) {
        return null;
    }
    return { dismissed, left, month, shown: nudge?.month === month ? nudge.shown : 0, stage };
}
