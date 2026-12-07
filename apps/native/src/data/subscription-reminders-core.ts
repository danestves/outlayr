import { addDays, startOfDay } from "@outlayr/money/calendar";
import { occurrenceId } from "@outlayr/money/occurrence";
import { anchorDayOf, nextLanding, RECURRING_TYPE } from "@outlayr/money/recurrence";
import { and, eq, gt, isNotNull, isNull, notExists, or } from "drizzle-orm";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import type { Database } from "@/db/client";
import { accounts, categories, installmentPlans, transactions } from "@/db/schema";
import { paymentAlertsOn } from "@/domain/reminder";
import type { TimeOfDay } from "@/domain/reminder";
import {
    DEFAULT_PAYMENT_ALERT_LEAD_DAYS,
    effectiveLead,
    reminderFireAt,
    reminderPlan,
} from "@/domain/subscription-reminder";
import type { ArmedReminder, ReminderCandidate } from "@/domain/subscription-reminder";

import { Meta } from "./app-meta-core";

const SubscriptionRemindersRead = Schema.Literals(["rows"]);

export class SubscriptionRemindersError extends Schema.TaggedError<SubscriptionRemindersError>()(
    "SubscriptionRemindersError",
    { cause: Schema.Defect(), read: SubscriptionRemindersRead }
) {
    override get message(): string {
        return `Subscription reminders ${this.read} read failed`;
    }
}

const query = <A>(read: typeof SubscriptionRemindersRead.Type, run: () => PromiseLike<A>) =>
    Effect.tryPromise({ catch: (cause) => new SubscriptionRemindersError({ cause, read }), try: run });

export interface SubscriptionReminderCandidate extends ReminderCandidate {
    account: string | null;
    amount: number;
    amountUsd: number | null;
    category: string | null;
    chargeId: string;
    /** Resolved, never null: a row that stored none adopts the ledger's. */
    currency: string;
    income: boolean;
    note: string;
}

const CANDIDATE_COLUMNS = {
    account: accounts.name,
    amount: transactions.amount,
    amountUsd: transactions.amountUsd,
    category: categories.name,
    currency: transactions.currency,
    date: transactions.date,
    feeForId: transactions.feeForId,
    id: transactions.id,
    income: transactions.income,
    note: transactions.note,
    recurringAnchorDay: transactions.recurringAnchorDay,
    recurringCoefficient: transactions.recurringCoefficient,
    recurringEndDate: transactions.recurringEndDate,
    recurringType: transactions.recurringType,
    reminderLeadDays: transactions.reminderLeadDays,
    transferId: transactions.transferId,
} as const;

/**
 * `recurringType > 0` and a null `deletedAt` are load-bearing: `reminderLeadDays` rides whichever row carries the
 * chain's schedule, so it cannot tell a live carrier from a tombstone or retired occurrence (see `db/schema.ts`).
 * With payment alerts on, a future one-off bill joins as its own notice.
 */
export const reminderCandidates = Effect.fn("SubscriptionReminders.reminderCandidates")(function* reminderCandidates(
    db: Database,
    now: Date,
    time: TimeOfDay
) {
    const [installmentReminders, paymentAlerts, subscriptionReminders] = yield* Effect.all(
        [Meta.get(db, "installmentReminders"), Meta.get(db, "paymentAlerts"), Meta.get(db, "subscriptionReminders")],
        { concurrency: "unbounded" }
    );
    const alertsOn = paymentAlertsOn({ installmentReminders, paymentAlerts, subscriptionReminders });
    const rows = yield* query("rows", () =>
        db
            .select(CANDIDATE_COLUMNS)
            .from(transactions)
            .leftJoin(categories, eq(categories.id, transactions.categoryId))
            .leftJoin(accounts, and(eq(accounts.id, transactions.accountId), isNull(accounts.deletedAt)))
            .where(
                alertsOn
                    ? and(
                          isNull(transactions.deletedAt),
                          or(
                              gt(transactions.recurringType, RECURRING_TYPE.none),
                              and(
                                  eq(transactions.recurringType, RECURRING_TYPE.none),
                                  eq(transactions.income, false),
                                  isNull(transactions.transferId),
                                  isNull(transactions.feeForId),
                                  isNull(transactions.installmentId),
                                  gt(transactions.day, startOfDay(now)),
                                  notExists(
                                      db
                                          .select({ id: installmentPlans.id })
                                          .from(installmentPlans)
                                          .where(
                                              and(
                                                  eq(installmentPlans.transactionId, transactions.id),
                                                  isNull(installmentPlans.deletedAt)
                                              )
                                          )
                                  )
                              )
                          )
                      )
                    : and(
                          gt(transactions.recurringType, RECURRING_TYPE.none),
                          isNull(transactions.deletedAt),
                          isNotNull(transactions.reminderLeadDays)
                      )
            )
    );
    if (rows.length === 0) {
        return [];
    }

    // Mirrors `transactions-core`: a null `currency` means the ledger's, so a notice resolves it the same way.
    const ledgerCurrency = yield* Meta.get(db, "currency");

    const candidates: SubscriptionReminderCandidate[] = rows.flatMap((row) => {
        const currency = row.currency ?? ledgerCurrency;
        if (row.recurringType === RECURRING_TYPE.none) {
            const landing = startOfDay(row.date);
            return [
                {
                    account: row.account,
                    amount: row.amount,
                    amountUsd: row.amountUsd,
                    category: row.category,
                    chargeId: row.id,
                    currency,
                    income: row.income,
                    landing,
                    leadDays: DEFAULT_PAYMENT_ALERT_LEAD_DAYS,
                    localId: row.id,
                    note: row.note,
                },
            ];
        }
        // A transfer's fee row is not a bill of its own, and a lead merely never chosen must not turn one into one.
        if (row.reminderLeadDays === null && (row.transferId !== null || row.feeForId !== null)) {
            return [];
        }
        const lead = effectiveLead({
            cadence: row.recurringType,
            every: row.recurringCoefficient,
            income: row.income,
            leadDays: row.reminderLeadDays,
            paymentAlerts: alertsOn,
        });
        if (lead === null) {
            return [];
        }
        const landingAfter = (day: Date) =>
            nextLanding(
                row.date,
                row.recurringType,
                row.recurringCoefficient,
                row.recurringEndDate,
                day,
                anchorDayOf(row)
            );
        const soonest = landingAfter(addDays(now, -1));
        const charge =
            soonest !== null && reminderFireAt(soonest, lead, time).getTime() > now.getTime()
                ? soonest
                : landingAfter(now);
        if (charge == null) {
            return [];
        }
        return [
            {
                account: row.account,
                amount: row.amount,
                amountUsd: row.amountUsd,
                category: row.category,
                chargeId: charge.getTime() === row.date.getTime() ? row.id : occurrenceId(row.id, charge),
                currency,
                income: row.income,
                landing: startOfDay(charge),
                leadDays: lead,
                localId: row.id,
                note: row.note,
            },
        ];
    });
    return candidates;
});

export interface PendingSubscriptionReminder extends ArmedReminder {
    account: string | null;
    amount: number;
    amountUsd: number | null;
    category: string | null;
    chargeId: string;
    currency: string;
    income: boolean;
    landing: Date;
    note: string;
}

/** Read-only: only the caller touches the queue, after comparing this against what iOS already holds. */
export const pendingReminderPlan = Effect.fn("SubscriptionReminders.pendingReminderPlan")(function* pendingReminderPlan(
    db: Database,
    now: Date,
    time: TimeOfDay,
    cap?: number
) {
    const candidates = yield* reminderCandidates(db, now, time);
    const byLocalId = new Map(candidates.map((candidate) => [candidate.localId, candidate]));
    const plan: PendingSubscriptionReminder[] = reminderPlan({ candidates, cap, now, time }).arm.flatMap((armed) => {
        const candidate = byLocalId.get(armed.localId);
        if (candidate === undefined) {
            return [];
        }
        return [
            {
                ...armed,
                account: candidate.account,
                amount: candidate.amount,
                amountUsd: candidate.amountUsd,
                category: candidate.category,
                chargeId: candidate.chargeId,
                currency: candidate.currency,
                income: candidate.income,
                landing: candidate.landing,
                note: candidate.note,
            },
        ];
    });
    return plan;
});
