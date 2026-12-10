import * as Effect from "effect/Effect";

import { Meta } from "@/data/app-meta-core";
import { optInFreeSync } from "@/data/ledger-adoption";
import { setSyncEnabled } from "@/data/sync-outbox-core";
import type { Database } from "@/db/client";
import { adoptionEngine } from "@/lib/adoption-engine";
import { appRuntime } from "@/lib/runtime";
import { requestSyncNudge } from "@/lib/sync-nudge";

import { createRuntimeCommand } from "./atom-command";

const syncCommand = <W, A, E>(label: string, execute: (input: W) => Effect.Effect<A, E>) =>
    createRuntimeCommand(appRuntime, {
        execute,
        label: `sync:${label}`,
    });

export const setSyncEnabledCommand = syncCommand("set-enabled", (input: { db: Database; enabled: boolean }) =>
    setSyncEnabled(input.db, input.enabled)
);

export const optInFreeSyncCommand = syncCommand("opt-in-free", (input: { accountId: string | null; db: Database }) =>
    optInFreeSync(input.db, adoptionEngine(input.db), input.accountId)
);

export const markFreeSyncSheetSeenCommand = syncCommand("mark-free-sync-sheet-seen", (input: { db: Database }) =>
    Meta.set(input.db, "freeSyncSheetSeen", true)
);

/** A Pro purchase lifts the free cap, so clear it and ask for a pass rather than wait for the next foreground. */
export const releaseSyncLimitCommand = syncCommand("release-limit", (input: { db: Database }) =>
    Meta.remove(input.db, ["syncHeldByLimit"]).pipe(Effect.andThen(Effect.sync(requestSyncNudge)))
);
