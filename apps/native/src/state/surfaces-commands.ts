import * as Cause from "effect/Cause";
import type * as Effect from "effect/Effect";

import { Meta } from "@/data/app-meta-core";
import type { Database } from "@/db/client";
import type { ChargeAction } from "@/lib/charge-actions";
import { answerPaymentAlerts, setDueReminders, setPaymentAlerts } from "@/lib/due-reminders";
import { syncInstallmentReminders } from "@/lib/installment-reminder-sync";
import { resolveReminderTap, resolveWalletPushTap, settleWalletPushAction } from "@/lib/notification-taps";
import type { ReminderTap, WalletPushTap } from "@/lib/notification-taps";
import { claimOverBudgetMoment } from "@/lib/over-budget-moment";
import { appRuntime } from "@/lib/runtime";

import { createRuntimeCommand, SILENT } from "./atom-command";
import type { AtomCommand } from "./atom-command";
import { appAtomRegistry } from "./atom-registry";
import { paymentAlertsRequestAtom } from "./payment-alerts";
import { fireAtomCommand } from "./use-atom-action";

const surfacesCommand = <A, E, W = void>(label: string, execute: (input: W) => Effect.Effect<A, E>) =>
    createRuntimeCommand(appRuntime, { execute, label: `surfaces:${label}` });

export const setDueRemindersCommand = surfacesCommand(
    "set-due-reminders",
    (input: { db: Database; key: "installmentReminders" | "subscriptionReminders" | "weeklyRecap"; next: boolean }) =>
        setDueReminders(input.db, input.key, input.next)
);

export const setPaymentAlertsCommand = surfacesCommand("set-payment-alerts", (input: { db: Database; next: boolean }) =>
    setPaymentAlerts(input.db, input.next)
);

const syncInstallmentRemindersCommand = surfacesCommand("sync-installment-reminders", (db: Database) =>
    syncInstallmentReminders(db)
);

export const answerPaymentAlertsCommand = surfacesCommand(
    "answer-payment-alerts",
    (input: { db: Database; next: boolean }) => answerPaymentAlerts(input.db, input.next)
);

export const claimOverBudgetMomentCommand = surfacesCommand("claim-over-budget-moment", (key: string) =>
    claimOverBudgetMoment(key)
);

export const resolveReminderTapCommand = surfacesCommand(
    "resolve-reminder-tap",
    (input: { db: Database; tap: ReminderTap }) => resolveReminderTap(input.db, input.tap)
);

export const resolveWalletPushTapCommand = surfacesCommand(
    "resolve-wallet-push-tap",
    (input: { db: Database; tap: WalletPushTap }) => resolveWalletPushTap(input.db, input.tap)
);

export const settleWalletPushActionCommand = surfacesCommand(
    "settle-wallet-push-action",
    (input: { action: ChargeAction; db: Database; walletWrite: string }) =>
        settleWalletPushAction(input.db, input.walletWrite, input.action)
);

function fireLogged<W, A, E>(command: AtomCommand<W, A, E>, input: W, message: string): void {
    fireAtomCommand(
        appAtomRegistry,
        command,
        input,
        { onFailure: (cause) => console.error(message, Cause.squash(cause)) },
        SILENT
    );
}

/** Re-arms now rather than on the next foreground, which may come after the notice fired. The write already landed. */
export function rearmInstallmentReminders(db: Database): void {
    fireLogged(syncInstallmentRemindersCommand, db, "Installment reminder sync failed");
}

/**
 * Asks only while neither alerts key was ever set either way; an unanswered ask writes nothing, so a later one asks
 * again. Returns whether it asks, so other prompts can stand aside.
 */
export function askForPaymentAlerts(db: Database): boolean {
    if (Meta.hasSync(db, "paymentAlerts") || Meta.hasSync(db, "installmentReminders")) {
        return false;
    }
    appAtomRegistry.set(paymentAlertsRequestAtom, true);
    return true;
}
