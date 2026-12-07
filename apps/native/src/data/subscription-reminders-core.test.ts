import { startOfDay } from "@outlayr/money/calendar";
import { occurrenceId } from "@outlayr/money/occurrence";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { eq } from "drizzle-orm";
import * as Effect from "effect/Effect";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import type { Database } from "@/db/client";
import { installmentPlans, transactions } from "@/db/schema";
import { migratedDatabase } from "@/db/test-database";

import { Meta } from "./app-meta-core";
import { backfillRecurring } from "./recurrence-backfill";
import { pendingReminderPlan, reminderCandidates } from "./subscription-reminders-core";

const NOW = new Date(2025, 5, 15, 10, 30);
const NINE_AM = { hour: 9, minute: 0 };
const at = (y: number, m: number, day: number, hour = 0, minute = 0): Date => new Date(y, m - 1, day, hour, minute);

const makeDb = () => migratedDatabase({ foreignKeys: false });

async function enablePaymentAlerts(db: Database): Promise<void> {
    await Effect.runPromise(Meta.set(db, "paymentAlerts", true));
    await Effect.runPromise(Meta.set(db, "installmentReminders", true));
    await Effect.runPromise(Meta.set(db, "subscriptionReminders", true));
}

interface CarrierOverrides {
    accountId?: string | null;
    amount?: number;
    currency?: string | null;
    /** Its last charge, clock time included; the landing must not be read off it. */
    date: Date;
    day?: Date;
    deletedAt?: Date | null;
    feeForId?: string | null;
    id?: string;
    income?: boolean;
    installmentId?: string | null;
    note?: string;
    recurringAnchorDay?: number | null;
    recurringCoefficient?: number;
    recurringEndDate?: Date | null;
    recurringType?: number;
    reminderLeadDays?: number | null;
    transferId?: string | null;
}

async function seedCarrier(db: Database, overrides: CarrierOverrides): Promise<string> {
    const id = overrides.id ?? "src";
    await db.insert(transactions).values({
        accountId: overrides.accountId ?? null,
        amount: overrides.amount ?? 9.99,
        categoryId: "bills",
        currency: overrides.currency === undefined ? "USD" : overrides.currency,
        date: overrides.date,
        day: overrides.day ?? startOfDay(overrides.date),
        deletedAt: overrides.deletedAt ?? null,
        details: null,
        feeForId: overrides.feeForId ?? null,
        id,
        income: overrides.income ?? false,
        installmentId: overrides.installmentId ?? null,
        month: startOfDay(overrides.date),
        note: overrides.note ?? "Netflix",
        onceRecurring: true,
        recurringAnchorDay: overrides.recurringAnchorDay ?? null,
        recurringCoefficient: overrides.recurringCoefficient ?? 1,
        recurringEndDate: overrides.recurringEndDate ?? null,
        recurringType: overrides.recurringType ?? RECURRING_TYPE.monthly,
        reminderLeadDays: overrides.reminderLeadDays ?? null,
        transferId: overrides.transferId ?? null,
        updatedAt: NOW,
    });
    return id;
}

describe("reminderCandidates", () => {
    let db: Database;
    beforeEach(() => {
        db = makeDb();
    });

    it("dates the landing from the ledger day, not the last charge's clock time", async () => {
        await seedCarrier(db, {
            date: at(2025, 3, 15, 23, 45),
            reminderLeadDays: 0,
        });

        const [candidate] = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(candidate?.landing.getHours()).toBe(0);
        expect(candidate?.landing.getMinutes()).toBe(0);
        expect(candidate?.landing.getTime()).toBe(at(2025, 7, 15).getTime());
    });

    it("arms from the charge's own instant, not the zone the row was written in", async () => {
        await seedCarrier(db, {
            date: at(2025, 3, 15, 8, 0),
            day: at(2025, 3, 14, 12, 0),
            reminderLeadDays: 0,
        });

        const [candidate] = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(candidate?.landing).toStrictEqual(at(2025, 7, 15));
    });

    it("advances from the day the chain was written for, not the short month it was clamped into", async () => {
        // 31 Jan monthly, clamped to 28 Feb with its anchor recorded; March has a 31st.
        await seedCarrier(db, { date: at(2025, 2, 28), recurringAnchorDay: 31, reminderLeadDays: 0 });

        const [candidate] = await Effect.runPromise(reminderCandidates(db, at(2025, 3, 5), NINE_AM));

        expect(candidate?.landing).toStrictEqual(at(2025, 3, 31));
    });

    it("keeps a future-dated pending charge as its own landing", async () => {
        await seedCarrier(db, {
            date: at(2025, 7, 15, 8, 0),
            reminderLeadDays: 3,
        });

        const [candidate] = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(candidate?.landing.getTime()).toBe(at(2025, 7, 15).getTime());
        expect(candidate?.chargeId).toBe("src");
    });

    it("stamps a row that stored no currency with the ledger's", async () => {
        await Effect.runPromise(Meta.set(db, "currency", "MXN"));
        await seedCarrier(db, {
            currency: null,
            date: at(2025, 3, 15),
            reminderLeadDays: 1,
        });

        const [candidate] = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(candidate?.currency).toBe("MXN");
    });

    it("falls back to the app default when the ledger names no currency", async () => {
        await seedCarrier(db, {
            currency: null,
            date: at(2025, 3, 15),
            reminderLeadDays: 1,
        });

        const [candidate] = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(candidate?.currency).toBe("USD");
    });

    it("yields nothing for a carrier with no notice set", async () => {
        await seedCarrier(db, { date: at(2025, 3, 15), reminderLeadDays: null });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("yields nothing for a soft-deleted carrier", async () => {
        await seedCarrier(db, {
            date: at(2025, 3, 15),
            deletedAt: NOW,
            reminderLeadDays: 2,
        });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("yields nothing for a retired row still holding a notice", async () => {
        await seedCarrier(db, {
            date: at(2025, 3, 15),
            recurringType: RECURRING_TYPE.none,
            reminderLeadDays: 2,
        });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("yields nothing once the chain has run past its end date", async () => {
        await seedCarrier(db, {
            date: at(2025, 6, 10),
            recurringEndDate: at(2025, 6, 16),
            recurringType: RECURRING_TYPE.weekly,
            reminderLeadDays: 1,
        });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("gives a repeating expense with no lead of its own a day of notice under payment alerts", async () => {
        await enablePaymentAlerts(db);
        await seedCarrier(db, { date: at(2025, 3, 15), reminderLeadDays: null });

        const [candidate] = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(candidate?.leadDays).toBe(1);
        expect(candidate?.landing.getTime()).toBe(at(2025, 7, 15).getTime());
    });

    it("keeps a stored off silent under payment alerts", async () => {
        await enablePaymentAlerts(db);
        await seedCarrier(db, { date: at(2025, 3, 15), reminderLeadDays: -1 });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("adds no default notice for income, a daily cadence, a transfer or a fee", async () => {
        await enablePaymentAlerts(db);
        await seedCarrier(db, { date: at(2025, 3, 15), id: "income", income: true, reminderLeadDays: null });
        await seedCarrier(db, {
            date: at(2025, 3, 15),
            id: "daily",
            recurringType: RECURRING_TYPE.daily,
            reminderLeadDays: null,
        });
        await seedCarrier(db, { date: at(2025, 3, 15), id: "transfer", reminderLeadDays: null, transferId: "t" });
        await seedCarrier(db, { date: at(2025, 3, 15), feeForId: "fee", id: "fee", reminderLeadDays: null });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("covers a future one-off bill only with payment alerts, and never income, a transfer or today", async () => {
        await enablePaymentAlerts(db);
        await seedCarrier(db, {
            date: at(2025, 6, 20),
            id: "bill",
            note: "Electricity",
            recurringType: RECURRING_TYPE.none,
        });
        await seedCarrier(db, {
            date: at(2025, 6, 20),
            id: "income",
            income: true,
            recurringType: RECURRING_TYPE.none,
        });
        await seedCarrier(db, {
            date: at(2025, 6, 20),
            id: "transfer",
            recurringType: RECURRING_TYPE.none,
            transferId: "t",
        });
        await seedCarrier(db, { date: at(2025, 6, 15), id: "today", recurringType: RECURRING_TYPE.none });
        await seedCarrier(db, { date: at(2025, 6, 10), id: "past", recurringType: RECURRING_TYPE.none });

        const candidates = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(
            candidates.map(({ chargeId, landing, leadDays, localId }) => ({
                chargeId,
                day: landing.getTime(),
                leadDays,
                localId,
            }))
        ).toStrictEqual([{ chargeId: "bill", day: at(2025, 6, 20).getTime(), leadDays: 1, localId: "bill" }]);
    });

    it("leaves a future one-off bill alone with payment alerts off", async () => {
        await seedCarrier(db, { date: at(2025, 6, 20), recurringType: RECURRING_TYPE.none, reminderLeadDays: null });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("adds no default notice while one alerts key is off", async () => {
        await Effect.runPromise(Meta.set(db, "paymentAlerts", true));
        await Effect.runPromise(Meta.set(db, "subscriptionReminders", true));
        await Effect.runPromise(Meta.set(db, "installmentReminders", false));
        await seedCarrier(db, { date: at(2025, 3, 15), id: "repeat", reminderLeadDays: null });
        await seedCarrier(db, { date: at(2025, 6, 20), id: "one-off", recurringType: RECURRING_TYPE.none });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);
    });

    it("leaves a future one-off purchase to its cuotas while its plan is live", async () => {
        await enablePaymentAlerts(db);
        await seedCarrier(db, { date: at(2025, 6, 20), id: "purchase", recurringType: RECURRING_TYPE.none });
        await seedCarrier(db, {
            date: at(2025, 6, 20),
            id: "cuota",
            installmentId: "installment",
            recurringType: RECURRING_TYPE.none,
        });
        await db.insert(installmentPlans).values({
            accountId: "visa",
            dateCreated: NOW,
            id: "plan",
            transactionId: "purchase",
            updatedAt: NOW,
        });

        await expect(Effect.runPromise(reminderCandidates(db, NOW, NINE_AM))).resolves.toStrictEqual([]);

        await db.update(installmentPlans).set({ deletedAt: NOW }).where(eq(installmentPlans.id, "plan"));
        const candidates = await Effect.runPromise(reminderCandidates(db, NOW, NINE_AM));

        expect(candidates.map((candidate) => candidate.localId)).toStrictEqual(["purchase"]);
    });
});

describe("pendingReminderPlan", () => {
    let db: Database;
    beforeEach(() => {
        db = makeDb();
    });

    it("arms the notice the lead and the time ask for", async () => {
        await seedCarrier(db, {
            date: at(2025, 3, 15, 14, 30),
            reminderLeadDays: 2,
        });

        const arm = await Effect.runPromise(pendingReminderPlan(db, NOW, NINE_AM));

        expect(arm).toHaveLength(1);
        expect(arm[0]?.id).toBe("outlayr.sub-due.src");
        expect(arm[0]?.localId).toBe("src");
        expect(arm[0]?.fireAt.getTime()).toBe(at(2025, 7, 13, 9, 0).getTime());
    });

    it("names the very row the backfill writes once the charge lands, evening clock time included", async () => {
        await seedCarrier(db, { date: at(2025, 6, 15, 21, 30), reminderLeadDays: 0 });

        const [reminder] = await Effect.runPromise(pendingReminderPlan(db, NOW, NINE_AM));
        await Effect.runPromise(backfillRecurring(db, "src", at(2025, 7, 15, 9, 0)));

        const [charge] = await db
            .select({ date: transactions.date })
            .from(transactions)
            .where(eq(transactions.id, reminder?.chargeId ?? ""));
        expect(charge?.date).toStrictEqual(at(2025, 7, 15, 21, 30));
    });

    it("arms an on-the-day notice through its morning, before the sweep moves the carrier and after", async () => {
        await seedCarrier(db, { date: at(2025, 5, 15, 21, 30), reminderLeadDays: 0 });
        const morning = at(2025, 6, 15, 7, 0);

        const [before] = await Effect.runPromise(pendingReminderPlan(db, morning, NINE_AM));
        await Effect.runPromise(backfillRecurring(db, "src", morning));
        const [after] = await Effect.runPromise(pendingReminderPlan(db, morning, NINE_AM));

        expect(before?.fireAt).toStrictEqual(at(2025, 6, 15, 9, 0));
        expect(before?.chargeId).toBe(occurrenceId("src", at(2025, 6, 15, 21, 30)));
        expect(after?.fireAt).toStrictEqual(at(2025, 6, 15, 9, 0));
        expect(after?.localId).toBe(before?.chargeId);
        expect(after?.chargeId).toBe(after?.localId);
    });

    it("arms the next cycle once the on-the-day notice has fired", async () => {
        await seedCarrier(db, { date: at(2025, 5, 15, 21, 30), reminderLeadDays: 0 });
        const late = at(2025, 6, 15, 10, 0);

        const [before] = await Effect.runPromise(pendingReminderPlan(db, late, NINE_AM));
        await Effect.runPromise(backfillRecurring(db, "src", late));
        const [after] = await Effect.runPromise(pendingReminderPlan(db, late, NINE_AM));

        expect(before?.fireAt).toStrictEqual(at(2025, 7, 15, 9, 0));
        expect(after?.fireAt).toStrictEqual(at(2025, 7, 15, 9, 0));
        expect(after?.chargeId).toBe(occurrenceId(after?.localId ?? "", at(2025, 7, 15, 21, 30)));
    });

    it("keeps each notice's copy with its own request under the cap", async () => {
        await seedCarrier(db, {
            amount: 9.99,
            date: at(2025, 3, 15),
            id: "netflix",
            note: "Netflix",
            reminderLeadDays: 2,
        });
        await seedCarrier(db, {
            amount: 40,
            date: at(2025, 6, 10),
            id: "gym",
            note: "Gym",
            recurringType: RECURRING_TYPE.weekly,
            reminderLeadDays: 1,
        });

        const arm = await Effect.runPromise(pendingReminderPlan(db, NOW, NINE_AM, 1));

        expect(arm).toHaveLength(1);
        expect(arm[0]?.localId).toBe("gym");
        expect(arm[0]?.note).toBe("Gym");
        expect(arm[0]?.amount).toBe(40);
    });
});
