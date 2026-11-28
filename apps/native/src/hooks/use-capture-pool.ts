import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { filledPoolFull } from "@/domain/autolog-cap";

import { useOpenPaywall } from "./use-pro-gate";

export interface CapturePool {
    readonly db: Database;
    readonly full: boolean;
    readonly openPaywall: () => void;
}

/** The device-side pool autolog and captures share; the server never sees autolog, so captures count here too. */
export function useCapturePool(): CapturePool {
    const db = useDatabase();
    const access = useMeta(db, "autologAccess");
    const usage = useMeta(db, "autologUsage");
    const now = useNow();
    const openPaywall = useOpenPaywall();
    return {
        db,
        full: filledPoolFull(usage, access, now),
        openPaywall: () => openPaywall("captures"),
    };
}
