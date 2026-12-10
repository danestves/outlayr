import { useAtomValue } from "@effect/atom-react/Hooks";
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
import { usePendingInviteLink } from "@/lib/pending-invite-link";
import { policyNoticesAtom } from "@/lib/policy-notices";
import { reviewRequestedThisSession } from "@/lib/review-prompt";
import { activeTourAtom } from "@/tour/tour-state";

let openedFor = 0;

export function RecapOfferOpener({ db, ready }: { db: Database; ready: boolean }) {
    const segments = useSegments();
    const updateDue = useUpdateWaiting();
    const locked = useProLocked();
    const seen = useMeta(db, "recapOfferSeen");
    const reviewPending = useMeta(db, "reviewPending");
    // The heard-from sheet only opens with analytics on, so without it `heardFromDue` never clears.
    const heardFromDue = useMeta(db, "heardFromDue");
    const analytics = useMeta(db, "shareAnalytics");
    const invited = usePendingInviteLink() !== null;
    const touring = useAtomValue(activeTourAtom);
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
        (heardFromDue && analytics) ||
        invited ||
        touring ||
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
    const monthKey = recapMonthKey(month);

    // The screen writes `recapOfferSeen` once it mounts, so a push UIKit drops leaves the month unspent.
    useMirror([mark, monthKey, router, worthShowing], () => {
        if (!worthShowing || openedFor === mark) {
            return;
        }
        openedFor = mark;
        router.push({ params: { month: monthKey }, pathname: "/recap-offer" });
    });

    return null;
}
