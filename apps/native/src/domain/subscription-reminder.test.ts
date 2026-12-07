import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { normalizeLead, REMINDER_LEAD_OFF } from "@outlayr/money/entry-row";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { describe, expect, it } from "vite-plus/test";

import {
    effectiveLead,
    MAX_PENDING_SUBSCRIPTION_REMINDERS,
    orphanedReminderIds,
    reminderFireAt,
    reminderPlan,
    subscriptionReminderId,
} from "./subscription-reminder";

const NINE_AM = { hour: 9, minute: 0 };

const wallClock = (d: Date): [number, number, number, number, number, number] => [
    d.getFullYear(),
    d.getMonth() + 1,
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
];

describe("normalizing a stored lead", () => {
    it("refuses a lead that is not a real number", () => {
        expect(normalizeLead(Number.NaN)).toBeNull();
        expect(normalizeLead(Number.POSITIVE_INFINITY)).toBeNull();
        expect(normalizeLead(Number.NEGATIVE_INFINITY)).toBeNull();
    });

    it("keeps a negative lead as the explicit off", () => {
        expect(normalizeLead(-3)).toBe(REMINDER_LEAD_OFF);
    });
});

describe("the effective lead", () => {
    const { monthly } = RECURRING_TYPE;

    it("uses a lead the person chose even with payment alerts on", () => {
        expect(effectiveLead({ cadence: monthly, every: 1, income: false, leadDays: 3, paymentAlerts: true })).toBe(3);
    });

    it("keeps an explicit off when payment alerts are on", () => {
        expect(
            effectiveLead({
                cadence: monthly,
                every: 1,
                income: false,
                leadDays: REMINDER_LEAD_OFF,
                paymentAlerts: true,
            })
        ).toBeNull();
    });

    it("gives an untouched repeating expense a day when payment alerts are on", () => {
        expect(effectiveLead({ cadence: monthly, every: 1, income: false, leadDays: null, paymentAlerts: true })).toBe(
            1
        );
    });

    it("leaves an untouched entry off without payment alerts, for income, and for an every-day cadence", () => {
        expect(
            effectiveLead({ cadence: monthly, every: 1, income: false, leadDays: null, paymentAlerts: false })
        ).toBeNull();
        expect(
            effectiveLead({ cadence: monthly, every: 1, income: true, leadDays: null, paymentAlerts: true })
        ).toBeNull();
        expect(
            effectiveLead({
                cadence: RECURRING_TYPE.daily,
                every: 1,
                income: false,
                leadDays: null,
                paymentAlerts: true,
            })
        ).toBeNull();
    });

    it("alerts on a bill that repeats every ten days, which is stored as a daily cadence", () => {
        expect(
            effectiveLead({
                cadence: RECURRING_TYPE.daily,
                every: 10,
                income: false,
                leadDays: null,
                paymentAlerts: true,
            })
        ).toBe(1);
    });
});

describe("when a reminder fires", () => {
    it("lands on the due day at the configured hour with no lead", () => {
        const fire = reminderFireAt(new Date(2026, 4, 14, 23, 12), 0, NINE_AM);
        expect(wallClock(fire)).toStrictEqual([2026, 5, 14, 9, 0, 0]);
    });

    // A subprocess with `TZ` set: the host zone may have no DST, and Jest caches the zone on first `Date` use, so
    // mutating `process.env.TZ` here would be ignored.
    it("keeps the chosen hour across a DST change", () => {
        const probe = join(import.meta.dirname, "dst-probe.ts");
        const out = execFileSync(
            process.execPath,
            [
                "--import",
                "tsx",
                probe,
                "reminder",
                JSON.stringify([
                    [2026, 2, 15],
                    [2026, 2, 1],
                ]),
            ],
            { encoding: "utf-8", env: { ...process.env, TZ: "America/New_York" } }
        );
        const { landingOffset, earlierOffset, fire } = JSON.parse(out) as {
            landingOffset: number;
            earlierOffset: number;
            fire: [number, number, number, number, number, number];
        };

        expect(landingOffset).not.toBe(earlierOffset);
        expect(fire).toStrictEqual([2026, 3, 8, 9, 0, 0]);
    });
});

describe("planning what to arm", () => {
    const now = new Date(2026, 2, 10, 12, 0);

    it("drops a charge whose reminder hour has already gone by", () => {
        const plan = reminderPlan({
            candidates: [
                { landing: new Date(2026, 2, 10), leadDays: 0, localId: "past" },
                { landing: new Date(2026, 2, 12), leadDays: 0, localId: "ahead" },
            ],
            now,
            time: NINE_AM,
        });
        expect(plan.arm.map((armed) => armed.localId)).toStrictEqual(["ahead"]);
    });

    it("arms nothing for a candidate whose lead is off", () => {
        const plan = reminderPlan({
            candidates: [{ landing: new Date(2026, 2, 12), leadDays: null, localId: "off" }],
            now,
            time: NINE_AM,
        });
        expect(plan.arm).toStrictEqual([]);
    });

    it("arms nothing for a stored off instead of firing after the charge", () => {
        const landing = new Date(2026, 2, 12);
        const plan = reminderPlan({
            candidates: [{ landing, leadDays: REMINDER_LEAD_OFF, localId: "backwards" }],
            now,
            time: NINE_AM,
        });
        expect(plan.arm).toStrictEqual([]);
    });

    it("keeps the soonest charges when it has to truncate", () => {
        const plan = reminderPlan({
            candidates: [
                { landing: new Date(2026, 2, 20), leadDays: 0, localId: "third" },
                { landing: new Date(2026, 2, 11), leadDays: 0, localId: "first" },
                { landing: new Date(2026, 2, 15), leadDays: 0, localId: "second" },
            ],
            cap: 2,
            now,
            time: NINE_AM,
        });
        expect(plan.arm.map((armed) => armed.localId)).toStrictEqual(["first", "second"]);
    });

    it("arms nothing at all rather than one request at a cap of zero", () => {
        const plan = reminderPlan({
            candidates: [{ landing: new Date(2026, 2, 12), leadDays: 0, localId: "ahead" }],
            cap: 0,
            now,
            time: NINE_AM,
        });
        expect(plan.arm).toStrictEqual([]);
    });

    it("caps at the iOS budget when no cap is given", () => {
        const candidates = Array.from({ length: 80 }, (_, index) => ({
            landing: new Date(2026, 2, 11 + index),
            leadDays: 0,
            localId: `sub-${index}`,
        }));
        const plan = reminderPlan({ candidates, now, time: NINE_AM });
        expect(plan.arm).toHaveLength(MAX_PENDING_SUBSCRIPTION_REMINDERS);
        expect(plan.arm.at(0)?.localId).toBe("sub-0");
    });
});

describe("reconciling what iOS still holds", () => {
    it("returns a subscription request the plan no longer covers", () => {
        const armed = [subscriptionReminderId("keep")];
        const pending = [subscriptionReminderId("keep"), subscriptionReminderId("stale")];
        expect(orphanedReminderIds(armed, pending)).toStrictEqual([subscriptionReminderId("stale")]);
    });

    it("never touches the daily reminder", () => {
        const pending = ["outlayr.daily-reminder", subscriptionReminderId("stale"), "some.other.app.request"];
        expect(orphanedReminderIds([], pending)).toStrictEqual([subscriptionReminderId("stale")]);
        expect(orphanedReminderIds([subscriptionReminderId("stale")], pending)).toStrictEqual([]);
    });
});
