import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import { Alert } from "react-native";

import { Meta } from "@/data/app-meta-core";
import type { Database } from "@/db/client";
import { enableReminderStep } from "@/domain/reminder";
import { translateNow } from "@/i18n/runtime";

import { openNotificationSettings, Reminders } from "./reminders";

/**
 * Counted from the answer press, so the permission alert lands after the sheet is gone. shortcut: no event reaches JS
 * when a native sheet finishes dismissing, so this is timed; listen for one if that changes.
 */
const AFTER_SHEET = Duration.millis(600);

/** Resolves false when turning on ended without a grant, so nothing was written. */
const askForReminderPermission = Effect.fn("DueReminders.askPermission")(function* askForReminderPermission() {
    const reminders = yield* Reminders;
    const existing = yield* reminders.permission();
    if (enableReminderStep(existing) === "open-settings") {
        yield* Effect.sync(() => {
            Alert.alert(
                translateNow("settings.notifications.deniedTitle"),
                translateNow("settings.notifications.deniedBody"),
                [
                    {
                        style: "cancel",
                        text: translateNow("settings.notifications.notNow"),
                    },
                    {
                        onPress: openNotificationSettings,
                        text: translateNow("settings.notifications.openSettings"),
                    },
                ]
            );
        });
        return false;
    }
    const granted = existing === "granted" ? existing : yield* reminders.request();
    return granted === "granted";
});

/** Resolves false when turning on ended without a grant, so nothing was written. */
export const setDueReminders = Effect.fn("DueReminders.set")(function* setDueReminders(
    db: Database,
    key: "installmentReminders" | "subscriptionReminders" | "weeklyRecap",
    next: boolean
) {
    if (next && !(yield* askForReminderPermission())) {
        return false;
    }
    yield* Meta.set(db, key, next);
    return true;
});

/** One switch for the passes it turns on together, so the three keys never disagree after a tap. */
export const setPaymentAlerts = Effect.fn("DueReminders.setPaymentAlerts")(function* setPaymentAlerts(
    db: Database,
    next: boolean
) {
    if (next && !(yield* askForReminderPermission())) {
        return false;
    }
    yield* Meta.set(db, "paymentAlerts", next);
    yield* Meta.set(db, "subscriptionReminders", next);
    yield* Meta.set(db, "installmentReminders", next);
    return true;
});

// The sheet has to be off screen first: UIKit drops a permission alert raised while another is dismissing.
export const answerPaymentAlerts = Effect.fn("DueReminders.answerPaymentAlerts")(function* answerPaymentAlerts(
    db: Database,
    next: boolean
) {
    yield* Effect.sleep(AFTER_SHEET);
    if (!next) {
        yield* Meta.set(db, "paymentAlerts", false);
        return false;
    }
    const on = yield* setPaymentAlerts(db, true);
    if (!on) {
        yield* Meta.set(db, "paymentAlerts", false);
    }
    return on;
});
