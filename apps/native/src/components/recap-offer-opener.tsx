import { useAtomValue } from "@effect/atom-react/Hooks";
import * as Cause from "effect/Cause";
import { useRouter, useSegments } from "expo-router";

import { useUpdateWaiting } from "@/components/update-sheet";
import { useMeta } from "@/data/app-meta";
import { useMonthRecap } from "@/data/use-month-recap";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { monthlyRecapOfferMonth, recapOfferMark, recapOfferWorthShowing } from "@/domain/monthly-recap-offer";
import { pendingNotices } from "@/domain/policy-notice";
import { recapMonthKey } from "@/domain/recap-month";
import { useProLocked } from "@/hooks/use-pro-locked";
import { useMirror } from "@/lib/lifecycle";
import { policyNoticesAtom } from "@/lib/policy-notices";
import { reviewRequestedThisSession } from "@/lib/review-prompt";
import { SILENT } from "@/state/atom-command";
import { appAtomRegistry } from "@/state/atom-registry";
import { setNumberSettingCommand } from "@/state/settings-commands";
import { fireAtomCommand } from "@/state/use-atom-action";

let openedFor = 0;

export function RecapOfferOpener({ db, ready }: { db: Database; ready: boolean }) {
    const segments = useSegments();
    const updateDue = useUpdateWaiting();
    const locked = useProLocked();
    const seen = useMeta(db, "recapOfferSeen");
    const reviewPending = useMeta(db, "reviewPending");
    const heardFromDue = useMeta(db, "heardFromDue");
    const notices = useAtomValue(policyNoticesAtom);
    const privacySeen = useMeta(db, "privacyNoticeSeen");
    const termsSeen = useMeta(db, "termsNoticeSeen");
    const noticeDue = pendingNotices(notices, { privacy: privacySeen, terms: termsSeen }).length > 0;
    const nowMs = useNow();
    const blocked =
        !ready ||
        segments[0] !== "(tabs)" ||
        updateDue ||
        reviewPending ||
        heardFromDue ||
        reviewRequestedThisSession() ||
        noticeDue;
    const month = monthlyRecapOfferMonth({ blocked, locked, now: new Date(nowMs), seen });

    return month === null ? null : <RecapOfferProbe db={db} month={month} nowMs={nowMs} />;
}

function RecapOfferProbe({ db, month, nowMs }: { db: Database; month: Date; nowMs: number }) {
    const router = useRouter();
    const recap = useMonthRecap(db, nowMs, month);
    const worthShowing = recapOfferWorthShowing(recap);
    const mark = recapOfferMark(month);

    useMirror([db, mark, router, worthShowing], () => {
        // Unmarked while thin: rows still arriving by sync can make the same month worth showing later.
        if (!worthShowing || openedFor === mark) {
            return;
        }
        openedFor = mark;
        fireAtomCommand(
            appAtomRegistry,
            setNumberSettingCommand,
            { db, key: "recapOfferSeen", value: mark },
            { onFailure: (cause) => console.warn("[outlayr] marking the recap offer failed", Cause.squash(cause)) },
            SILENT
        );
        router.push({ params: { month: recapMonthKey(month) }, pathname: "/recap-offer" });
    });

    return null;
}
