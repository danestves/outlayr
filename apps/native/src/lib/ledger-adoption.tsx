import { RegistryContext } from "@effect/atom-react/RegistryContext";
import * as Cause from "effect/Cause";
import { createContext, use, useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useDatabase } from "@/contexts/local-data-context";
import { createAdoptionSlot } from "@/data/adoption-retry";
import type { AdoptionSlot } from "@/data/adoption-retry";
import { useMeta } from "@/data/app-meta";
import { inOptInRegion } from "@/domain/analytics-consent";
import { choiceActions } from "@/domain/ledger-adoption";
import type { AdoptionChoice } from "@/domain/ledger-adoption";
import { useProLocked, useProPending } from "@/hooks/use-pro-locked";
import { useRegionCode } from "@/hooks/use-region-code";
import { subscribeAppState } from "@/lib/app-state";
import { useAuthSession } from "@/lib/auth-session";
import { useMirror } from "@/lib/lifecycle";
import { reconcileLedgerCommand, retryLedgerReconcileCommand } from "@/state/adoption-commands";
import { SILENT } from "@/state/atom-command";
import { completeAdoptionCommand } from "@/state/lifecycle-commands";
import { fireAtomCommand } from "@/state/use-atom-action";

export type AdoptionStatus = "resolving" | "settled" | "ask" | "working";

export interface LedgerAdoption {
    choose: (choice: AdoptionChoice) => void;
    failed: boolean;
    status: AdoptionStatus;
}

const SETTLED: LedgerAdoption = {
    choose: () => {
        // Nothing left to choose once adoption has settled.
    },
    failed: false,
    status: "settled",
};

const LedgerAdoptionContext = createContext<LedgerAdoption>(SETTLED);

export function useLedgerAdoption(): LedgerAdoption {
    return use(LedgerAdoptionContext);
}

function shownStatus(holding: boolean, skipping: boolean, reconciled: AdoptionStatus): AdoptionStatus {
    if (holding) {
        return "resolving";
    }
    if (skipping) {
        return "settled";
    }
    return reconciled;
}

/**
 * Must sit below the splash gate. A failure settles without writing the marker, so the reconciliation stays due for
 * the next launch or a build that can run it.
 */
export function LedgerAdoptionProvider({ children }: { children: ReactNode }) {
    const db = useDatabase();
    const registry = use(RegistryContext);
    const { accountId } = useAuthSession();
    // Read during render rather than awaited, so a reconciled device never shows a frame of the cover.
    const adoptedAccount = useMeta(db, "ledgerAdoption");
    const settled = accountId != null && adoptedAccount === accountId;

    const [reconciled, setReconciled] = useState<AdoptionStatus>("resolving");
    const [failed, setFailed] = useState(false);
    const confirmedFree = useProLocked();
    const entitlementPending = useProPending();
    const regionCode = useRegionCode();
    const freeSyncOptIn = useMeta(db, "freeSyncOptIn");
    // A free account reconciles like a Pro one, except on an EEA/UK device until the person opts in with the sheet
    // or the Settings switch.
    const optInGate = inOptInRegion(regionCode) && !freeSyncOptIn;
    // Held while the entitlement resolves on a device that asks first: settling hands the local ledger to
    // `RootStack`, and a Pro customer editing it before reconciliation would turn an automatic adoption into a merge.
    const holding = accountId != null && !settled && optInGate && entitlementPending;
    // Skipped for a CONFIRMED free customer on that device; any other answer (including a failed store lookup)
    // reconciles, because settling would claim a check that never ran.
    const skipping = !holding && (accountId == null || settled || (optInGate && confirmedFree));
    const reconcilingFor = holding || skipping ? null : accountId;
    const status = shownStatus(holding, skipping, reconciled);

    const [startedFor, setStartedFor] = useState<string | null>(null);
    if (reconcilingFor !== startedFor) {
        setStartedFor(reconcilingFor);
        if (reconcilingFor !== null) {
            setReconciled("resolving");
            setFailed(false);
        }
    }
    const retryByAccount = useRef<AdoptionSlot | null>(null);

    useMirror([db, reconcilingFor, registry], () => {
        if (reconcilingFor === null) {
            return;
        }
        let cancelled = false;
        const { current } = retryByAccount;
        const slot = current?.accountId === reconcilingFor ? current : createAdoptionSlot(reconcilingFor);
        retryByAccount.current = slot;
        const input = {
            db,
            report: (outcome: AdoptionStatus) => {
                if (!cancelled) {
                    setReconciled(outcome);
                }
            },
            slot,
        };

        fireAtomCommand(registry, reconcileLedgerCommand, input, {});
        const unsubscribe = subscribeAppState((state) => {
            if (state === "active") {
                fireAtomCommand(registry, retryLedgerReconcileCommand, input, {});
            }
        });

        return () => {
            cancelled = true;
            unsubscribe();
        };
    });

    const choose = useCallback(
        (choice: AdoptionChoice) => {
            if (accountId == null) {
                return;
            }
            setReconciled("working");
            setFailed(false);
            fireAtomCommand(
                registry,
                completeAdoptionCommand,
                { accountId, actions: choiceActions(choice), db },
                {
                    onFailure: (cause) => {
                        console.warn("[outlayr] ledger adoption failed", Cause.squash(cause));
                        setFailed(true);
                        setReconciled("ask");
                    },
                    onSuccess: () => setReconciled("settled"),
                },
                SILENT
            );
        },
        [db, accountId, registry]
    );

    const value = useMemo(() => ({ choose, failed, status }), [status, failed, choose]);

    return <LedgerAdoptionContext.Provider value={value}>{children}</LedgerAdoptionContext.Provider>;
}
