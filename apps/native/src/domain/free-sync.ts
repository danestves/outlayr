import { inOptInRegion } from "./analytics-consent";

export interface FreeSyncProbe {
    readonly accountId: string | null;
    /** The device's `freeSyncOptIn`, the person's yes to syncing a free ledger. */
    readonly optedIn: boolean;
    readonly regionCode: string | null | undefined;
    /** A device already syncing said yes by turning sync on, which is what a lapsed Pro keeps. */
    readonly syncEnabled: boolean;
}

/** A confirmed-free account on an EEA or UK device with sync off that has not said yes yet: sync waits. */
export function freeSyncWaiting(probe: FreeSyncProbe & { readonly confirmedFree: boolean }): boolean {
    return (
        probe.accountId !== null &&
        probe.confirmedFree &&
        !probe.syncEnabled &&
        !probe.optedIn &&
        inOptInRegion(probe.regionCode)
    );
}

export interface FreeSyncSheetProbe extends FreeSyncProbe {
    /** The device's `freeSyncSheetSeen`, so the ask is made once. */
    readonly acknowledged: boolean;
    readonly confirmedFree: boolean;
}

export function freeSyncSheetDue(probe: FreeSyncSheetProbe): boolean {
    return !probe.acknowledged && freeSyncWaiting(probe);
}
