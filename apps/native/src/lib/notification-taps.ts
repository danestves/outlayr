import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { NotificationTrigger } from "expo-notifications";
import type { Href } from "expo-router";

import { liveBudgetExists, OVERALL_BUDGET_ID } from "@/data/budgets-core";
import { readPlans } from "@/data/installments-core";
import { dropNotificationDebt, findNotificationDebt } from "@/data/notification-debts";
import { dismissDeviceWrite, drainDevicePendingWrites } from "@/data/pending-writes";
import { filedThisSession, pendingWriteTxId } from "@/data/pending-writes-core";
import { backfillRecurring } from "@/data/recurrence-backfill";
import { getTransactionById, transactionsRepo } from "@/data/transactions-core";
import { cardAccount, cardStillAsks, fileWaitingPurchases } from "@/data/wallet-state-core";
import type { Database } from "@/db/client";
import type { NotificationDebt } from "@/domain/meta-values";
import { activeProfileId } from "@/lib/active-profile";
import { trackUsage } from "@/lib/usage-events";

import type { ChargeAction } from "./charge-actions";
import { warnAndContinue } from "./warn-and-continue";

const SubscriptionTap = Schema.Struct({ charge: Schema.String, subscription: Schema.String });
const ReminderTap = Schema.Union([
    SubscriptionTap,
    Schema.Struct({ open: Schema.Literal("log") }),
    Schema.Struct({
        card: Schema.optional(Schema.String),
        date: Schema.optional(Schema.String),
        kind: Schema.optional(Schema.Literals(["daily", "second_entry"])),
        note: Schema.optional(Schema.String),
        open: Schema.Literal("create"),
    }),
    Schema.Struct({ open: Schema.Literal("installment"), plan: Schema.String }),
    Schema.Struct({ account: Schema.String, open: Schema.Literal("account") }),
    Schema.Struct({
        budget: Schema.String,
        open: Schema.Literal("budget"),
        profile: Schema.optional(Schema.String),
    }),
    Schema.Struct({ month: Schema.String, open: Schema.Literal("recap") }),
    Schema.Struct({
        kind: Schema.optional(Schema.Literal("weekly_recap")),
        open: Schema.Literal("week_recap"),
        week: Schema.String,
    }),
]);
const WalletPushTap = Schema.Struct({
    card: Schema.optional(Schema.String),
    pickCard: Schema.optional(Schema.Boolean),
    walletWrite: Schema.String,
});

export type ReminderTap = typeof ReminderTap.Type;
export type WalletPushTap = typeof WalletPushTap.Type;

export const decodeReminderTap = Schema.decodeUnknownOption(ReminderTap);
export const decodeWalletPushTap = Schema.decodeUnknownOption(WalletPushTap);

interface PushNotification {
    readonly request: { readonly trigger: NotificationTrigger };
}

export function isBudgetPush(notification: PushNotification): boolean {
    const { trigger } = notification.request;
    if (trigger === null || !("type" in trigger) || trigger.type !== "push") {
        return false;
    }
    return trigger.payload?.open === "budget";
}

function announcedRowId(db: Database, { charge, subscription }: typeof SubscriptionTap.Type): string | null {
    const landed = getTransactionById(db, charge);
    if (landed !== null && landed.deletedAt === null) {
        return charge;
    }
    const carrier = getTransactionById(db, subscription);
    const pending = carrier !== null && carrier.deletedAt === null && carrier.recurringType > RECURRING_TYPE.none;
    return pending ? subscription : null;
}

function installmentTarget(db: Database, planId: string): Href | null {
    const entry = readPlans(db, new Date()).find(({ plan }) => plan.id === planId);
    if (entry === undefined) {
        return null;
    }
    return entry.standing.next === null
        ? { params: { planId }, pathname: "/installments/[planId]" }
        : { params: { all: "0", planId }, pathname: "/installments/pay" };
}

/** A budget from another profile, or one deleted since the push, is not here: the list still has something to show. */
function budgetTarget(db: Database, budgetId: string, profile: string | undefined): Href {
    if (profile !== activeProfileId() || !liveBudgetExists(db, budgetId)) {
        return "/balances";
    }
    return budgetId === OVERALL_BUDGET_ID ? "/balances/overall" : `/balances/${budgetId}`;
}

const createTarget = Effect.fn("NotificationTaps.createTarget")(function* createTarget(
    db: Database,
    { card, date, note }: Extract<ReminderTap, { open: "create" }>
) {
    const account = card ? yield* cardAccount(db, card).pipe(Effect.orElseSucceed(() => null)) : null;
    const params = {
        ...(account && { accountId: account.id, currency: account.currency }),
        ...(date && { date }),
        ...(note && { note }),
    };
    return { params, pathname: "/transactions/create" } satisfies Href;
});

export const resolveReminderTap = Effect.fn("NotificationTaps.resolveReminder")(function* resolveReminderTap(
    db: Database,
    tap: ReminderTap
) {
    let target: Href | null = "/";
    if ("subscription" in tap) {
        yield* backfillRecurring(db, tap.subscription);
        const id = announcedRowId(db, tap);
        target = id === null ? null : `/transactions/${id}`;
    } else if (tap.open === "installment") {
        target = installmentTarget(db, tap.plan);
    } else if (tap.open === "account") {
        target = `/accounts/${tap.account}`;
    } else if (tap.open === "budget") {
        target = budgetTarget(db, tap.budget, tap.profile);
    } else if (tap.open === "recap") {
        target = { params: { month: tap.month }, pathname: "/recap" };
    } else if (tap.open === "week_recap") {
        target = { params: { week: tap.week }, pathname: "/recap/week" };
    } else if (tap.open === "create") {
        target = yield* createTarget(db, tap);
    }
    return target;
});

const settleWalletWrites = (db: Database, walletWrite: string) =>
    drainDevicePendingWrites(db).pipe(
        warnAndContinue("[outlayr] pending writes failed to apply"),
        Effect.andThen(fileWaitingPurchases(db).pipe(warnAndContinue("[outlayr] waiting purchases failed to file"))),
        Effect.andThen(pendingWriteTxId(db, walletWrite))
    );

export function pushedDebtHref(debt: NotificationDebt): Href {
    return debt.planId === null
        ? { params: { fromPush: debt.id }, pathname: "/debts/new" }
        : { params: { fromPush: debt.id, planId: debt.planId }, pathname: "/installments/pay" };
}

export const resolveWalletPushTap = Effect.fn("NotificationTaps.resolveWalletPush")(function* resolveWalletPushTap(
    db: Database,
    tap: WalletPushTap
) {
    const txId = (yield* settleWalletWrites(db, tap.walletWrite)) ?? (yield* settleWalletWrites(db, tap.walletWrite));
    const pushed = findNotificationDebt(db, tap.walletWrite);
    if (pushed !== null) {
        return pushedDebtHref(pushed);
    }
    const { card, pickCard } = tap;
    const unattached = txId !== null && getTransactionById(db, txId)?.accountId == null;
    const asks = pickCard === true && unattached && (card === undefined || (yield* cardStillAsks(db, card)));
    let target: Href | null = null;
    if (asks) {
        target = "/settings/integrations";
    } else if (txId) {
        target = `/transactions/${txId}`;
    }
    return target;
});

export const settleWalletPushAction = Effect.fn("NotificationTaps.settleWalletPushAction")(
    function* settleWalletPushAction(db: Database, walletWrite: string, action: ChargeAction) {
        if (action === "delete") {
            dismissDeviceWrite(walletWrite);
        }
        const txId = yield* settleWalletWrites(db, walletWrite);
        if (action !== "delete") {
            return;
        }
        yield* dropNotificationDebt(db, walletWrite);
        if (txId !== null) {
            yield* filedThisSession(walletWrite)
                ? transactionsRepo
                      .remove(db, txId)
                      .pipe(Effect.tap(() => Effect.sync(() => trackUsage("item_deleted", { kind: "entry" }))))
                : Effect.logWarning("[outlayr] a deleted charge landed before its dismissal");
        }
    }
);
