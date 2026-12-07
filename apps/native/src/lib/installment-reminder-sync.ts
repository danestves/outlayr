import { toAccountKind } from "@outlayr/money/account-kind";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

import { settledCellsAt } from "@/data/accounts";
import { accountsRepo } from "@/data/accounts-core";
import { Meta } from "@/data/app-meta-core";
import { cardStatement } from "@/data/card-statement";
import type { CardDueInput } from "@/data/due-payments";
import { duePayments, withoutBilledCuotas } from "@/data/due-payments";
import { readPlans } from "@/data/installments-core";
import type { PlanWithStanding } from "@/data/installments-core";
import { owedPayoffPlans } from "@/data/payoff-plans";
import { loadValuationIn } from "@/data/valuation-source";
import type { Database } from "@/db/client";
import {
    cardCloseNotice,
    cardCloseReminders,
    cardNotice,
    cuotaNotice,
    cuotaReminders,
    debtNotice,
    debtReminders,
    installmentReminderCap,
    orphanedInstallmentReminderIds,
} from "@/domain/installment-reminder";
import type { TimeOfDay } from "@/domain/reminder";
import { paymentAlertsOn, reminderReconcile } from "@/domain/reminder";
import { reminderFireAt } from "@/domain/subscription-reminder";

import { armReminders, readReminderTime } from "./reminder-sync";
import { Reminders } from "./reminders";
import type { DatedReminder } from "./reminders";

export class InstallmentReminderError extends Schema.TaggedError<InstallmentReminderError>()(
    "InstallmentReminderError",
    { cause: Schema.Defect() }
) {
    // oxlint-disable-next-line class-methods-use-this -- one cause, no attribute: the message has nothing on the instance to read
    override get message(): string {
        return "Reading the cuotas to remind failed";
    }
}

const readDuePlans = Effect.fn("InstallmentReminderSync.readDuePlans")(function* readDuePlans(db: Database, now: Date) {
    return yield* Effect.try({
        catch: (cause) => new InstallmentReminderError({ cause }),
        try: () => readPlans(db, now),
    });
});

const cardStatements = Effect.fn("InstallmentReminderSync.cardStatements")(function* cardStatements(
    db: Database,
    now: Date,
    plans: readonly PlanWithStanding[]
) {
    const cards = (yield* accountsRepo.listActive(db)).filter(
        (account) =>
            toAccountKind(account.kind) === "liability" && account.paymentDay !== null && account.statementDay !== null
    );
    const inputs: CardDueInput[] = [];
    for (const card of cards) {
        const [cells, { rates }] = yield* Effect.all(
            [settledCellsAt(db, card.id, now), loadValuationIn(db, card.currency)],
            { concurrency: "unbounded" }
        );
        const own = plans.filter(({ plan }) => plan.accountId === card.id);
        inputs.push({ account: card, statement: cardStatement(card, cells, rates, own, now.getTime()) });
    }
    return inputs;
});

const cardCloseNotices = Effect.fn("InstallmentReminderSync.cardCloseNotices")(function* cardCloseNotices(
    db: Database,
    now: Date,
    time: TimeOfDay
) {
    const cards = (yield* accountsRepo.listActive(db))
        .filter((account) => toAccountKind(account.kind) === "liability")
        .map((account) => ({ accountId: account.id, card: account.name, statementDay: account.statementDay }));
    return cardCloseReminders(cards, now, time).map((notice) => cardCloseNotice(notice));
});

const byTime = (a: DatedReminder, b: DatedReminder) => a.fireAt.getTime() - b.fireAt.getTime();

const dueNotices = Effect.fn("InstallmentReminderSync.dueNotices")(function* dueNotices(
    db: Database,
    now: Date,
    time: TimeOfDay,
    cap: number,
    hideAmounts: boolean,
    dropBilledCuotas: boolean
) {
    const plans = yield* readDuePlans(db, now);
    const [payoffs, cards] = yield* Effect.all([owedPayoffPlans(db, now), cardStatements(db, now, plans)], {
        concurrency: "unbounded",
    });
    const dues = duePayments({ cards, now, payoffs, plans });
    const notifiable = dropBilledCuotas ? withoutBilledCuotas(dues) : dues;

    const cuotas = cuotaReminders(
        notifiable.flatMap((due) => (due.kind === "cuota" ? [{ ...due, dueDate: due.dueOn, order: due.name }] : [])),
        now,
        time,
        cap
    ).map((cuota) => cuotaNotice(cuota, hideAmounts));

    const debts = debtReminders(
        notifiable.flatMap((due) => (due.kind === "debt" ? [{ ...due, targetDate: due.dueOn }] : [])),
        now,
        time
    ).map((debt) =>
        debtNotice(
            {
                accountId: debt.accountId,
                amount: debt.amount,
                currency: debt.currency,
                dueOn: debt.dueOn,
                fireAt: debt.fireAt,
                id: debt.id,
                name: debt.name,
                person: debt.person,
            },
            hideAmounts
        )
    );

    const cardNotices = notifiable.flatMap((due) => {
        if (due.kind !== "card") {
            return [];
        }
        const fireAt = reminderFireAt(due.dueOn, 1, time);
        if (fireAt.getTime() <= now.getTime()) {
            return [];
        }
        return [
            cardNotice(
                {
                    accountId: due.accountId,
                    amount: due.amount,
                    card: due.name,
                    currency: due.currency,
                    dueOn: due.dueOn,
                    fireAt,
                },
                hideAmounts
            ),
        ];
    });

    const closes = yield* cardCloseNotices(db, now, time);
    // Payment notices claim the cap first: a missed due date costs money, a missed close only a heads-up.
    const payments = [...cuotas, ...debts, ...cardNotices].sort(byTime).slice(0, cap);
    return [...payments, ...closes.sort(byTime).slice(0, cap - payments.length)].sort(byTime);
});

const reconcileInstallmentReminders = Effect.fn("InstallmentReminderSync.reconcile")(
    function* reconcileInstallmentReminders(db: Database) {
        const reminders = yield* Reminders;
        const [enabled, permission, hideAmounts, alerts, subscriptions] = yield* Effect.all(
            [
                Meta.get(db, "installmentReminders"),
                reminders.permission(),
                Meta.get(db, "hideAmounts"),
                Meta.get(db, "paymentAlerts"),
                Meta.get(db, "subscriptionReminders"),
            ],
            { concurrency: "unbounded" }
        );
        if (enabled && permission === "unknown") {
            return;
        }
        const decision = reminderReconcile(enabled, permission);
        const dropBilledCuotas = paymentAlertsOn({
            installmentReminders: enabled,
            paymentAlerts: alerts,
            subscriptionReminders: subscriptions,
        });
        const pending = yield* reminders.pendingIds();
        const notices =
            decision === "schedule"
                ? yield* dueNotices(
                      db,
                      yield* DateTime.nowAsDate,
                      yield* readReminderTime(db),
                      installmentReminderCap(pending),
                      hideAmounts,
                      dropBilledCuotas
                  )
                : [];

        yield* reminders.cancel(
            orphanedInstallmentReminderIds(
                notices.map((notice) => notice.id),
                pending
            )
        );
        yield* armReminders(notices);

        if (decision === "disable") {
            yield* Meta.set(db, "installmentReminders", false);
        }
    }
);

/** One pass at a time, for the reason `subscription-reminder-sync.ts` gives. */
const inFlight = Semaphore.makeUnsafe(1);

export const syncInstallmentReminders = Effect.fn("InstallmentReminderSync.sync")(function* syncInstallmentReminders(
    db: Database
) {
    yield* reconcileInstallmentReminders(db).pipe(inFlight.withPermits(1));
});
