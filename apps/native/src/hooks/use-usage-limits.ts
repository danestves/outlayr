import { api } from "@outlayr/backend/convex/_generated/api";
import { useQueries } from "convex/react";
import * as Effect from "effect/Effect";
import { useState, useSyncExternalStore } from "react";

import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { noteLimitHit } from "@/data/limit-hit-core";
import { useNow } from "@/data/use-now";
import type { Database } from "@/db/client";
import { filledPoolFull } from "@/domain/autolog-cap";
import { monthlyResetDate } from "@/domain/free-plan";
import { FREE_FILLED_PER_MONTH } from "@/domain/pro-limits";
import { captureAllowance, projectLimit } from "@/domain/usage-limits";
import type { LimitBucket, UsageLimits } from "@/domain/usage-limits";
import { useMirror, useTimers } from "@/lib/lifecycle";
import { posthog } from "@/lib/posthog";
import { readSecondClock, subscribeSecondClock } from "@/lib/second-clock";

const subscribeNever = () => () => undefined;
const USAGE_LIMITS_REQUEST = { limits: { args: {}, query: api.limits.mine } };
const LAST_NOTICE_MS = 6000;

export type CaptureFeature = "receiptScan" | "voiceEntry";
export type LimitRefusal = "notEntitled" | "rateLimited";

interface CapturesNotice {
    capacity: number;
    resetsAt: number | null;
}

interface BurstNotice {
    nextAt: number | null;
}

export type LimitNotice =
    | (CapturesNotice & { kind: "capturesEmpty" })
    | (CapturesNotice & { kind: "capturesLast" })
    | (BurstNotice & { kind: "last" })
    | (BurstNotice & { kind: "paused" });

export function useUsageLimits(): UsageLimits | null | undefined {
    const result: UsageLimits | null | Error | undefined = useQueries(USAGE_LIMITS_REQUEST).limits;
    return result instanceof Error ? undefined : result;
}

export function useTickingNow(active: boolean): number {
    const [mountedAt] = useState(Date.now);
    const ticked = useSyncExternalStore(active ? subscribeSecondClock : subscribeNever, readSecondClock);
    return active ? Math.max(ticked, mountedAt) : mountedAt;
}

export function isLimitRefusal(reason: string): reason is LimitRefusal {
    return reason === "notEntitled" || reason === "rateLimited";
}

export const trackCapturesWall = Effect.fn("UsageLimits.trackCapturesWall")(function* trackCapturesWall(
    reason: string,
    db?: Database
) {
    if (reason !== "notEntitled") {
        return;
    }
    posthog?.capture("limit_hit", { limit: "captures" });
    if (db !== undefined) {
        // Detached: a pause here lets the opening mic overwrite the failed phase.
        yield* Effect.forkDetach(noteLimitHit(db));
    }
});

function atWrite(bucket: LimitBucket) {
    return projectLimit(bucket, bucket.ts);
}

function spentLast(before: LimitBucket, after: LimitBucket): boolean {
    return after.value < 1 && projectLimit(before, after.ts).left >= 1;
}

function lastNotice(feature: CaptureFeature, before: UsageLimits, after: UsageLimits): LimitNotice | null {
    const beforeCaptures = captureAllowance(before);
    const afterCaptures = captureAllowance(after);
    if (beforeCaptures !== null && afterCaptures !== null && spentLast(beforeCaptures, afterCaptures)) {
        return { capacity: afterCaptures.capacity, kind: "capturesLast", resetsAt: atWrite(afterCaptures).nextAt };
    }
    if (spentLast(before[feature], after[feature])) {
        return { kind: "last", nextAt: atWrite(after[feature]).nextAt };
    }
    return null;
}

export function useLimitNotice(feature: CaptureFeature, refusal: LimitRefusal | null) {
    const db = useDatabase();
    const access = useMeta(db, "autologAccess");
    const usage = useMeta(db, "autologUsage");
    const nowMs = useNow();
    const limits = useUsageLimits();
    const [seen, setSeen] = useState(limits);
    const [last, setLast] = useState<LimitNotice | null>(null);

    if (limits !== seen) {
        setSeen(limits);
        const notice = seen && limits ? lastNotice(feature, seen, limits) : null;
        if (notice !== null) {
            setLast(notice);
        }
    }

    const timers = useTimers();
    useMirror([last], () => {
        if (last === null) {
            return;
        }
        return timers.after(LAST_NOTICE_MS, () => setLast(null));
    });

    let refused: LimitNotice | null = null;
    const captures = limits ? captureAllowance(limits) : null;
    if (refusal === "rateLimited") {
        refused = { kind: "paused", nextAt: limits ? atWrite(limits[feature]).nextAt : null };
    } else if (refusal !== null && filledPoolFull(usage, access, nowMs)) {
        refused = {
            capacity: FREE_FILLED_PER_MONTH,
            kind: "capturesEmpty",
            resetsAt: monthlyResetDate(nowMs).getTime(),
        };
    } else if (refusal !== null && captures !== null) {
        refused = { capacity: captures.capacity, kind: "capturesEmpty", resetsAt: atWrite(captures).nextAt };
    }

    const candidate = refused ?? last;
    const now = useTickingNow(candidate !== null);
    const expired = candidate !== null && "nextAt" in candidate && candidate.nextAt !== null && candidate.nextAt <= now;

    return { notice: expired ? null : candidate, now, pro: limits?.pro ?? false };
}
