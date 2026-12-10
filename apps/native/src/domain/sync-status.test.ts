import { describe, expect, it } from "vite-plus/test";

import {
    effectiveCapabilityStatus,
    ownsSyncSwitch,
    syncPresentation,
    syncRunnable,
    syncedAgo,
    syncStatusLabel,
} from "./sync-status";

const AT = new Date(1_700_000_000_000);

const label = (probe: { enabled: boolean; heldByLimit?: boolean; pending?: number; signedOut?: boolean }) =>
    syncStatusLabel({
        enabled: probe.enabled,
        heldByLimit: probe.heldByLimit ?? false,
        pending: probe.pending ?? 0,
        signedOut: probe.signedOut ?? false,
        syncedAt: AT,
    });

describe("syncStatusLabel", () => {
    it("does not claim up to date on a device that has never synced", () => {
        expect(
            syncStatusLabel({ enabled: true, heldByLimit: false, pending: 0, signedOut: false, syncedAt: null })
        ).toStrictEqual({
            key: "settings.sync.never",
        });
    });

    it("reports pending work even before a first successful cycle", () => {
        expect(
            syncStatusLabel({ enabled: true, heldByLimit: false, pending: 3, signedOut: false, syncedAt: null })
        ).toStrictEqual({
            count: 3,
            key: "settings.sync.pending",
        });
    });

    it("prefers the switch over a held batch, which cannot hold a stopped outbox", () => {
        expect(label({ enabled: false, heldByLimit: true })).toStrictEqual({
            key: "settings.sync.off",
        });
    });

    it("names the plan limit over the work it cannot send", () => {
        expect(label({ enabled: true, heldByLimit: true, pending: 4 })).toStrictEqual({
            key: "settings.sync.overLimit",
        });
    });

    it("names a dead session instead of the limit or the work it cannot send", () => {
        expect(label({ enabled: true, heldByLimit: true, pending: 4, signedOut: true })).toStrictEqual({
            key: "settings.sync.signedOut",
        });
    });
});

describe("effective capability status", () => {
    it("unconfigured-sync-adoption-photo-status-is-unavailable-without-account", () => {
        expect(
            effectiveCapabilityStatus({
                accountId: null,
                cloud: "unconfigured",
                local: false,
                pending: 9,
                syncEnabled: true,
                syncedAt: AT,
            })
        ).toStrictEqual({ kind: "unavailable" });
    });

    it("keeps remote capabilities account-required until sign-in", () => {
        expect(
            effectiveCapabilityStatus({
                accountId: null,
                cloud: "configured",
                local: false,
                pending: 0,
                syncEnabled: false,
                syncedAt: null,
            })
        ).toStrictEqual({ kind: "accountRequired" });
    });

    it("same-account-sync-off-offers-enable", () => {
        expect(
            effectiveCapabilityStatus({
                accountId: "account-a",
                cloud: "configured",
                local: false,
                pending: 7,
                syncEnabled: false,
                syncedAt: AT,
            })
        ).toStrictEqual({ enableSync: true, kind: "syncOff" });
    });
});

describe("syncPresentation", () => {
    it("shows a dead session over a held batch and over an account wait", () => {
        expect(
            syncPresentation("accountRequired", { enabled: true, limit: "accounts", signedOut: true })
        ).toStrictEqual({ detail: "settings.sync.sessionEndedDetail", title: "settings.sync.sessionEnded" });
        expect(syncPresentation("active", { enabled: true, limit: null, signedOut: true }).title).toBe(
            "settings.sync.sessionEnded"
        );
    });

    it("names the capped batch with the count its line prints", () => {
        expect(syncPresentation("active", { enabled: true, limit: "accounts", signedOut: false })).toStrictEqual({
            count: 4,
            detail: "settings.sync.overLimit.accounts",
            title: "settings.sync.overLimit",
        });
    });

    it("reads a switch left on as syncing, whatever the plan", () => {
        expect(syncPresentation("active", { enabled: true, limit: null, signedOut: false })).toStrictEqual({
            detail: "settings.sync.onDetail",
            title: "settings.sync.on",
        });
    });
});

describe("syncRunnable", () => {
    it("follows the switch alone", () => {
        expect(syncRunnable(true)).toBe(true);
        expect(syncRunnable(false)).toBe(false);
    });
});

describe("ownsSyncSwitch", () => {
    it("withholds the switch until adoption settles", () => {
        expect(ownsSyncSwitch("active", "reconciling")).toBe(false);
        expect(ownsSyncSwitch("syncOff", "reconciling")).toBe(false);
    });
});

describe("syncedAgo", () => {
    const at = (offsetMs: number) => syncedAgo(AT, AT.getTime() + offsetMs);
    const MINUTE = 60_000;
    const HOUR = 60 * MINUTE;

    it("steps up a unit at each boundary", () => {
        expect(at(59_999)).toStrictEqual({ key: "settings.panel.syncedNow" });
        expect(at(2 * MINUTE)).toStrictEqual({ count: 2, key: "settings.panel.syncedMinutes" });
        expect(at(HOUR)).toStrictEqual({ count: 1, key: "settings.panel.syncedHours" });
        expect(at(48 * HOUR)).toStrictEqual({ count: 2, key: "settings.panel.syncedDays" });
    });

    it("reads a sync stamped ahead of this clock as just now", () => {
        expect(at(-5 * MINUTE)).toStrictEqual({ key: "settings.panel.syncedNow" });
    });
});
