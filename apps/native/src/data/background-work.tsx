import { useAtomValue } from "@effect/atom-react/Hooks";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { SyncEngineMount } from "@/data/sync-engine-mount";
import type { Database } from "@/db/client";
import { useBankBalanceRefresh } from "@/hooks/use-bank-balance-refresh";
import { useProEntitled } from "@/hooks/use-pro-locked";
import { useAuthSession } from "@/lib/auth-session";
import { useCloudAuthenticated } from "@/lib/convex";
import { useMirror } from "@/lib/lifecycle";
import { SILENT } from "@/state/atom-command";
import { releaseSyncLimitCommand } from "@/state/sync-commands";
import { useAtomAction } from "@/state/use-atom-action";

import {
    BackgroundProgramMount,
    EnrichmentSyncMount,
    JoinedProfilesMount,
    PhotoSyncMount,
} from "./background-work-mount";

const IDLE_TIMEOUT_MS = 1000;

const idleStartAtom = Atom.make(
    Effect.callback<boolean>((resume) => {
        const handle = requestIdleCallback(
            () => {
                resume(Effect.succeed(true));
            },
            { timeout: IDLE_TIMEOUT_MS }
        );
        return Effect.sync(() => {
            cancelIdleCallback(handle);
        });
    })
).pipe(Atom.withLabel("background-work:idle-start"));

// A component so the hook runs only under the cloud provider, which the bank overview query reads through.
function BankBalanceRefreshMount() {
    useBankBalanceRefresh();
    return null;
}

// The rows stay queued while the free cap holds them, so a Pro purchase asks for a pass instead of waiting for the
// next foreground.
function SyncLimitReleaseMount({ db }: { db: Database }) {
    const entitled = useProEntitled();
    const heldByLimit = useMeta(db, "syncHeldByLimit");
    const release = useAtomAction(
        releaseSyncLimitCommand,
        {
            onFailure: (cause) => console.warn("[outlayr] releasing the free sync cap failed", Cause.squash(cause)),
        },
        SILENT
    );
    // One release per entitlement change; watching the hold too would clear and re-nudge every refusal it re-stamps.
    useMirror([entitled], () => {
        if (entitled && heldByLimit !== null) {
            release({ db });
        }
    });
    return null;
}

export function BackgroundWork() {
    const db = useDatabase();
    const started = AsyncResult.isSuccess(useAtomValue(idleStartAtom));
    const proEntitled = useProEntitled();
    const cloudAuthenticated = useCloudAuthenticated();
    const { accountId } = useAuthSession();

    if (!started) {
        return null;
    }
    // Held down without a session: the server refuses a request with no token. A guest's purchase opens enrichment,
    // but sync needs an account to restore the ledger to, and a free account syncs like any other.
    const cloudPaused = !cloudAuthenticated || accountId === null;
    const enrichmentOn = cloudAuthenticated && (accountId !== null || proEntitled);

    return (
        <>
            <BackgroundProgramMount db={db} />
            {enrichmentOn ? <EnrichmentSyncMount db={db} /> : null}
            {cloudAuthenticated && accountId !== null ? <JoinedProfilesMount /> : null}
            {cloudAuthenticated && accountId !== null ? <BankBalanceRefreshMount /> : null}
            {cloudPaused ? null : <PhotoSyncMount db={db} />}
            {cloudPaused ? null : <SyncEngineMount db={db} />}
            {cloudPaused ? null : <SyncLimitReleaseMount db={db} />}
        </>
    );
}
