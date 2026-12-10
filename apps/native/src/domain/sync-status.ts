import type { TranslatableKey } from "@/i18n/catalog";

import type { PaywallTrigger } from "./paywall-trigger";
import { FREE_ACCOUNTS, FREE_BUDGETS, FREE_CURRENCIES, FREE_INSTALLMENT_APPS } from "./pro-limits";
import type { SyncLimit } from "./sync-limit";

export interface SyncPresentation {
    count?: number;
    detail: TranslatableKey;
    title: TranslatableKey;
}

export interface SyncLabel {
    count?: number;
    key:
        | "settings.sync.upToDate"
        | "settings.sync.never"
        | "settings.sync.pending"
        | "settings.sync.pendingOne"
        | "settings.sync.overLimit"
        | "settings.sync.signedOut"
        | "settings.sync.off";
}

export interface SyncLabelProbe {
    enabled: boolean;
    heldByLimit: boolean;
    pending: number;
    signedOut: boolean;
    syncedAt: Date | null;
}

export interface SyncedAgo {
    count?: number;
    key:
        | "settings.panel.syncedNow"
        | "settings.panel.syncedMinutes"
        | "settings.panel.syncedHours"
        | "settings.panel.syncedDays";
}

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const LIMIT_DETAILS = {
    accounts: "settings.sync.overLimit.accounts",
    budgets: "settings.sync.overLimit.budgets",
    currencies: "settings.sync.overLimit.currencies",
    installmentApps: "settings.sync.overLimit.installmentApps",
    profiles: "settings.sync.overLimit.profiles",
} as const satisfies Record<SyncLimit, TranslatableKey>;

const LIMIT_COUNTS = {
    accounts: FREE_ACCOUNTS,
    budgets: FREE_BUDGETS,
    currencies: FREE_CURRENCIES,
    installmentApps: FREE_INSTALLMENT_APPS,
    // Profiles carry no count in their line.
    profiles: 0,
} as const satisfies Record<SyncLimit, number>;

const LIMIT_TRIGGERS = {
    accounts: "accounts",
    budgets: "budgets",
    currencies: "currencies",
    installmentApps: "installment_apps",
    profiles: "profiles",
} as const satisfies Record<SyncLimit, typeof PaywallTrigger.Type>;

export const syncLimitCount = (limit: SyncLimit): number => LIMIT_COUNTS[limit];

export const syncLimitDetail = (limit: SyncLimit): TranslatableKey => LIMIT_DETAILS[limit];

export const syncLimitTrigger = (limit: SyncLimit): typeof PaywallTrigger.Type => LIMIT_TRIGGERS[limit];

export function syncedAgo(syncedAt: Date, now: number): SyncedAgo {
    const minutes = Math.max(0, Math.floor((now - syncedAt.getTime()) / MINUTE_MS));
    if (minutes < 1) {
        return { key: "settings.panel.syncedNow" };
    }
    if (minutes < MINUTES_PER_HOUR) {
        return { count: minutes, key: "settings.panel.syncedMinutes" };
    }
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    if (hours < HOURS_PER_DAY) {
        return { count: hours, key: "settings.panel.syncedHours" };
    }
    return { count: Math.floor(hours / HOURS_PER_DAY), key: "settings.panel.syncedDays" };
}

export type EffectiveCapabilityStatus =
    | { kind: "local" }
    | { kind: "unavailable" }
    | { kind: "accountRequired" }
    | { enableSync: true; kind: "syncOff" }
    | { kind: "active"; pending: number; syncedAt: Date | null };

export interface CapabilityStatusProbe {
    accountId: string | null;
    cloud: "configured" | "misconfigured" | "unconfigured";
    local: boolean;
    pending: number;
    syncEnabled: boolean;
    syncedAt: Date | null;
}

export function effectiveCapabilityStatus(probe: CapabilityStatusProbe): EffectiveCapabilityStatus {
    if (probe.local) {
        return { kind: "local" };
    }
    if (probe.cloud !== "configured") {
        return { kind: "unavailable" };
    }
    if (probe.accountId === null) {
        return { kind: "accountRequired" };
    }
    if (!probe.syncEnabled) {
        return { enableSync: true, kind: "syncOff" };
    }
    return { kind: "active", pending: probe.pending, syncedAt: probe.syncedAt };
}

// Signed out and a refused batch are the failures shown; any other stall shows as a pending count that stops falling.
export function syncStatusLabel({ enabled, heldByLimit, pending, signedOut, syncedAt }: SyncLabelProbe): SyncLabel {
    // Turning sync off DELETES the outbox, so `pending` reads 0 the moment the switch moves.
    if (!enabled) {
        return { key: "settings.sync.off" };
    }
    if (signedOut) {
        return { key: "settings.sync.signedOut" };
    }
    if (heldByLimit) {
        return { key: "settings.sync.overLimit" };
    }
    if (pending === 1) {
        return { key: "settings.sync.pendingOne" };
    }
    if (pending > 1) {
        return { count: pending, key: "settings.sync.pending" };
    }
    return syncedAt === null ? { key: "settings.sync.never" } : { key: "settings.sync.upToDate" };
}

export function syncRunnable(syncEnabled: boolean): boolean {
    return syncEnabled;
}

export function syncPresentation(
    kind: EffectiveCapabilityStatus["kind"],
    probe: { enabled: boolean; limit: SyncLimit | null; signedOut: boolean }
): SyncPresentation {
    if (kind === "unavailable") {
        return { detail: "settings.account.unavailableDetail", title: "settings.account.unavailable" };
    }
    // A dead session outranks the account and the limit: signing in again is the only thing that unblocks it.
    if (probe.enabled && probe.signedOut) {
        return { detail: "settings.sync.sessionEndedDetail", title: "settings.sync.sessionEnded" };
    }
    if (kind === "accountRequired") {
        return { detail: "settings.sync.needsAccount", title: "settings.account.notSignedIn" };
    }
    if (probe.enabled && probe.limit !== null) {
        return {
            count: syncLimitCount(probe.limit),
            detail: syncLimitDetail(probe.limit),
            title: "settings.sync.overLimit",
        };
    }
    return probe.enabled
        ? { detail: "settings.sync.onDetail", title: "settings.sync.on" }
        : { detail: "settings.sync.offDetail", title: "settings.sync.off" };
}

export function ownsSyncSwitch(kind: EffectiveCapabilityStatus["kind"], adoptionStatus: string): boolean {
    return adoptionStatus === "settled" && (kind === "active" || kind === "syncOff");
}
