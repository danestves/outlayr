import { useRouter, useSegments } from "expo-router";

import { useMeta } from "@/data/app-meta";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { heardFromLaunchDue } from "@/domain/heard-from";
import { yearSheetRenewal } from "@/domain/year-sheet";
import { useHeldSubscription } from "@/hooks/use-held-subscription";
import { useWhen } from "@/lib/lifecycle";
import { usePendingInviteLink } from "@/lib/pending-invite-link";
import { useTourBlocked } from "@/tour/use-tour-blocked";

let dueAtLaunch: boolean | null = null;
let opened = false;

// `finishFirstRun` writes the key true in this same process, so only a value seen before that counts as a later launch.
function readAtLaunch(due: boolean): boolean {
    dueAtLaunch ??= due;
    return dueAtLaunch;
}

export function HeardFromOpener({ db, ready }: { db: Database; ready: boolean }) {
    const router = useRouter();
    const segments = useSegments();
    const invited = usePendingInviteLink() !== null;
    const blocked = useTourBlocked();
    const due = useMeta(db, "heardFromDue");
    const analytics = useMeta(db, "shareAnalytics");
    const held = useHeldSubscription();
    const yearSheetSeen = useMeta(db, "yearSheetSeen");
    const nowMs = useNow();
    const yearSheetOpening = yearSheetRenewal({ held, now: new Date(nowMs), seenMs: yearSheetSeen }) !== null;
    const open = heardFromLaunchDue({
        analytics,
        blocked: blocked || invited,
        dueAtLaunch: readAtLaunch(due),
        onTabs: segments[0] === "(tabs)",
        ready,
        yearSheetOpening,
    });

    useWhen(open, () => {
        if (opened) {
            return;
        }
        opened = true;
        router.push("/heard-from");
    });

    return null;
}
