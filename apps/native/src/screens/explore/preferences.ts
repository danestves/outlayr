import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Semaphore from "effect/Semaphore";

import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { Meta } from "@/data/app-meta-core";
import type { Database } from "@/db/client";
import { DEFAULT_PINS } from "@/domain/explore";
import type { ToolId, Selection } from "@/domain/explore";
import { createCommand } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";

// A pending visit must never recreate the consent row after opt-out.
const personalWrites = Semaphore.makeUnsafe(1).withPermits(1);

export const personalize = createCommand({
    label: "explore:personalize",
    execute: ({ db, enabled }: { db: Database; enabled: boolean }) =>
        personalWrites(
            enabled ? Meta.set(db, "exploreVisits", {}) : Meta.remove(db, ["exploreVisits", "exploreSelection"])
        ),
});

export const recordVisit = createCommand({
    label: "explore:visit",
    execute: Effect.fn("Explore.recordVisit")(function* recordVisit({ db, id }: { db: Database; id: ToolId }) {
        const visits = yield* Meta.get(db, "exploreVisits");
        if (visits !== null) {
            yield* Meta.set(db, "exploreVisits", { ...visits, [id]: yield* Clock.currentTimeMillis });
        }
    }, personalWrites),
});

export function useRecordVisit() {
    const db = useDatabase();
    const enabled = useMeta(db, "exploreVisits") !== null;
    const visit = useAtomAction(recordVisit);
    return (id: ToolId) => {
        if (enabled) {
            visit({ db, id });
        }
    };
}

export const setPins = createCommand({
    label: "explore:pins",
    execute: ({ db, pins }: { db: Database; pins: readonly ToolId[] }) => Meta.set(db, "explorePins", pins),
});

export function usePins() {
    return useMeta(useDatabase(), "explorePins") ?? DEFAULT_PINS;
}

export const dismissSuggestion = createCommand({
    label: "explore:dismiss",
    execute: Effect.fn("Explore.dismiss")(function* dismiss({ db, id }: { db: Database; id: ToolId }) {
        const dismissed = yield* Meta.get(db, "exploreDismissed");
        if (!dismissed.includes(id)) {
            yield* Meta.set(db, "exploreDismissed", [...dismissed, id]);
        }
    }),
});

export const rememberSelection = createCommand({
    label: "explore:selection",
    execute: Effect.fn("Explore.rememberSelection")(function* remember({
        db,
        selection,
    }: {
        db: Database;
        selection: Selection;
    }) {
        if (yield* Meta.has(db, "exploreVisits")) {
            yield* Meta.set(db, "exploreSelection", selection);
        }
    }, personalWrites),
});
