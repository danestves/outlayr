import type { DetectedSubscription } from "@outlayr/money/subscription-detect";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import { Meta } from "@/data/app-meta-core";
import { captureEntrySaved } from "@/data/entry-filed-core";
import { handScheduleForward } from "@/data/recurrence-backfill";
import { getTransactionById, transactionsRepo } from "@/data/transactions-core";
import type { Database } from "@/db/client";
import { syncSubscriptionReminders } from "@/lib/subscription-reminder-sync";

import { createCommand } from "./atom-command";

const trackSubscriptions = Effect.fn("Subscriptions.track")(function* trackSubscriptions(input: {
    db: Database;
    detections: readonly DetectedSubscription[];
}) {
    if (input.detections.length === 0) {
        return 0;
    }
    const now = yield* DateTime.nowAsDate;
    for (const detection of input.detections) {
        const started = yield* transactionsRepo.startRecurring(
            input.db,
            detection.latestId,
            {
                anchorDay: detection.anchorDay,
                coefficient: detection.coefficient,
                // The day before each charge, so the reminder still lands before the money moves.
                leadDays: 1,
                type: detection.recurringType,
            },
            now
        );
        const carrier = started ? getTransactionById(input.db, detection.latestId) : null;
        if (carrier == null) {
            continue;
        }
        yield* handScheduleForward(input.db, carrier, now);
        captureEntrySaved({
            inApp: { has_split: false, is_subscription: true },
            income: false,
            mode: "edit",
            source: "suggestion",
        });
    }
    yield* syncSubscriptionReminders(input.db);
    return input.detections.length;
});

const dismissSubscription = Effect.fn("Subscriptions.dismiss")(function* dismissSubscription(input: {
    db: Database;
    key: string;
}) {
    const dismissed = yield* Meta.get(input.db, "dismissedSubscriptions");
    if (!dismissed.includes(input.key)) {
        yield* Meta.set(input.db, "dismissedSubscriptions", [...dismissed, input.key]);
    }
});

export const trackSubscriptionsCommand = createCommand({
    execute: trackSubscriptions,
    label: "subscriptions:track",
});

export const dismissSubscriptionCommand = createCommand({
    execute: dismissSubscription,
    label: "subscriptions:dismiss",
});
