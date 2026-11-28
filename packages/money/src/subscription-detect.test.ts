import { describe, expect, it } from "vite-plus/test";

import { RECURRING_TYPE } from "./recurrence";
import type { DetectableEntry } from "./subscription-detect";
import { detectSubscriptions } from "./subscription-detect";

const day = (year: number, month: number, date: number, hour = 12) => new Date(year, month - 1, date, hour);

const ymd = (date: Date | undefined) =>
    date == null
        ? null
        : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const charge = (
    note: string,
    amount: number,
    date: Date,
    overrides: Partial<DetectableEntry> = {}
): DetectableEntry => ({
    amount,
    currency: "USD",
    date,
    feeForId: null,
    id: `${note}:${date.getTime()}:${amount}`,
    income: false,
    installmentId: null,
    note,
    onceRecurring: false,
    recurringType: 0,
    transferId: null,
    ...overrides,
});

describe("detectSubscriptions", () => {
    it("groups raw descriptors whose reference codes differ and dates the next monthly charge", () => {
        const first = charge("NETFLIX.COM 8442", 15.49, day(2026, 1, 5));
        const second = charge("NETFLIX.COM 1190", 15.49, day(2026, 2, 5));
        const third = charge("NETFLIX.COM 7321", 15.49, day(2026, 3, 5));

        const detected = detectSubscriptions([first, second, third], day(2026, 3, 20));

        expect(detected).toHaveLength(1);
        expect(detected[0]).toMatchObject({
            amount: 15.49,
            anchorDay: 5,
            chargeCount: 3,
            coefficient: 1,
            currency: "USD",
            key: "netflix com|USD",
            latestId: third.id,
            merchant: "NETFLIX.COM 7321",
            previousAmount: null,
            recurringType: RECURRING_TYPE.monthly,
        });
        expect(ymd(detected[0]?.nextDate)).toBe("2026-04-05");
    });

    it("dates a late charge's next landing after today, where tracking schedules it", () => {
        const charges = [
            charge("Gym Co", 24.99, day(2026, 7, 25)),
            charge("Gym Co", 24.99, day(2026, 8, 25)),
            charge("Gym Co", 24.99, day(2026, 9, 25)),
            charge("Gym Co", 24.99, day(2026, 10, 25)),
        ];

        expect(ymd(detectSubscriptions(charges, day(2026, 11, 28))[0]?.nextDate)).toBe("2026-12-25");
        expect(ymd(detectSubscriptions(charges, day(2026, 11, 25))[0]?.nextDate)).toBe("2026-12-25");
    });

    it("keeps a month-end anchor through February and lands on a clamped April 30", () => {
        const charges = [
            charge("RENT", 900, day(2026, 1, 31)),
            charge("RENT", 900, day(2026, 2, 28)),
            charge("RENT", 900, day(2026, 3, 31)),
        ];

        const detected = detectSubscriptions(charges, day(2026, 4, 15));

        expect(detected).toHaveLength(1);
        expect(detected[0]?.anchorDay).toBe(31);
        expect(ymd(detected[0]?.nextDate)).toBe("2026-04-30");
    });

    it("reports the old price when a stable charge steps up", () => {
        const charges = [
            charge("NETFLIX.COM", 10.99, day(2026, 1, 8)),
            charge("NETFLIX.COM", 10.99, day(2026, 2, 8)),
            charge("NETFLIX.COM", 10.99, day(2026, 3, 8)),
            charge("NETFLIX.COM", 11.99, day(2026, 4, 8)),
        ];

        const [detected] = detectSubscriptions(charges, day(2026, 4, 20));

        expect(detected?.amount).toBe(11.99);
        expect(detected?.previousAmount).toBe(10.99);
    });

    it("keeps a subscription whose intro price predates the steady one", () => {
        const charges = [
            charge("STREAMING", 5, day(2026, 1, 6)),
            charge("STREAMING", 10, day(2026, 2, 6)),
            charge("STREAMING", 10, day(2026, 3, 6)),
            charge("STREAMING", 10, day(2026, 4, 6)),
        ];

        const [detected] = detectSubscriptions(charges, day(2026, 4, 20));

        expect(detected?.chargeCount).toBe(3);
        expect(detected?.amount).toBe(10);
        expect(detected?.previousAmount).toBeNull();
    });

    it("lets a varying utility through without calling the last change a price increase", () => {
        const charges = [
            charge("CITY POWER", 62, day(2026, 1, 12)),
            charge("CITY POWER", 75, day(2026, 2, 12)),
            charge("CITY POWER", 68, day(2026, 3, 12)),
        ];

        const [detected] = detectSubscriptions(charges, day(2026, 3, 25));

        expect(detected?.chargeCount).toBe(3);
        expect(detected?.previousAmount).toBeNull();
    });

    it("leaves irregular and daily spending alone", () => {
        const coffee = [
            charge("COFFEE", 4, day(2026, 3, 1)),
            charge("COFFEE", 4, day(2026, 3, 4)),
            charge("COFFEE", 4, day(2026, 3, 16)),
            charge("COFFEE", 4, day(2026, 4, 5)),
            charge("COFFEE", 4, day(2026, 4, 10)),
        ];
        const daily = [1, 2, 3, 4].map((offset) => charge("CAFE", 3, day(2026, 4, offset)));

        expect(detectSubscriptions([...coffee, ...daily], day(2026, 4, 12))).toStrictEqual([]);
    });

    it("dates the next charge from billing patterns that drift across month ends", () => {
        const monthEnd = [day(2026, 4, 30), day(2026, 5, 31), day(2026, 6, 30)].map((date) =>
            charge("Rent Co", 900, date)
        );
        const yearly = [day(2025, 2, 28), day(2026, 3, 1)].map((date) => charge("Domain renew", 12, date));

        const detected = detectSubscriptions([...monthEnd, ...yearly], day(2026, 7, 5));

        expect(detected.map((found) => [found.merchant, ymd(found.nextDate)])).toStrictEqual([
            ["Rent Co", "2026-07-31"],
            ["Domain renew", "2027-03-01"],
        ]);
    });

    it("leaves a weekly grocery run alone but takes a fixed weekly price", () => {
        const groceries = [80, 95, 72, 88].map((amount, index) =>
            charge("Trader Joe's", amount, day(2026, 3, 7 + index * 7))
        );
        const paper = [4.99, 4.99, 4.99].map((amount, index) => charge("NYTimes", amount, day(2026, 3, 9 + index * 7)));

        const detected = detectSubscriptions([...groceries, ...paper], day(2026, 3, 30));

        expect(detected.map((found) => found.merchant)).toStrictEqual(["NYTimes"]);
    });

    it("recognizes a charge every two weeks", () => {
        const charges = [
            charge("GYM", 40, day(2026, 3, 2)),
            charge("GYM", 40, day(2026, 3, 16)),
            charge("GYM", 40, day(2026, 3, 30)),
        ];

        const [detected] = detectSubscriptions(charges, day(2026, 4, 2));

        expect(detected?.recurringType).toBe(RECURRING_TYPE.weekly);
        expect(detected?.coefficient).toBe(2);
        expect(ymd(detected?.nextDate)).toBe("2026-04-13");
    });

    it("recognizes a yearly charge from two payments", () => {
        const charges = [charge("DOMAIN", 14, day(2025, 6, 10)), charge("DOMAIN", 14, day(2026, 6, 10))];

        const [detected] = detectSubscriptions(charges, day(2026, 7, 1));

        expect(detected?.recurringType).toBe(RECURRING_TYPE.yearly);
        expect(detected?.anchorDay).toBe(10);
        expect(ymd(detected?.nextDate)).toBe("2027-06-10");
    });

    it("collapses two logs of the same day without losing the cadence", () => {
        const charges = [
            charge("CLOUD", 9, day(2026, 1, 14)),
            charge("CLOUD", 9, day(2026, 2, 14)),
            charge("CLOUD", 9, day(2026, 3, 14)),
            charge("CLOUD", 9, day(2026, 3, 14, 18)),
        ];

        const [detected] = detectSubscriptions(charges, day(2026, 3, 20));

        expect(detected?.chargeCount).toBe(3);
        expect(ymd(detected?.nextDate)).toBe("2026-04-14");
    });

    it("drops a monthly run whose next charge is long past", () => {
        const charges = [
            charge("STORAGE", 5, day(2025, 12, 5)),
            charge("STORAGE", 5, day(2026, 1, 5)),
            charge("STORAGE", 5, day(2026, 2, 5)),
        ];

        expect(detectSubscriptions(charges, day(2026, 5, 20))).toStrictEqual([]);
    });

    it("skips a merchant the user already tracked and stopped", () => {
        const charges = [
            charge("NEWS", 8, day(2026, 1, 3)),
            charge("NEWS", 8, day(2026, 2, 3), { onceRecurring: true }),
            charge("NEWS", 8, day(2026, 3, 3)),
        ];

        expect(detectSubscriptions(charges, day(2026, 3, 20))).toStrictEqual([]);
    });

    it("keeps the same merchant apart across currencies", () => {
        const charges = [
            charge("SPOTIFY", 10, day(2026, 1, 9), { currency: "USD" }),
            charge("SPOTIFY", 10, day(2026, 2, 9), { currency: "USD" }),
            charge("SPOTIFY", 10, day(2026, 3, 9), { currency: "USD" }),
            charge("SPOTIFY", 8, day(2026, 1, 9), { currency: "EUR" }),
            charge("SPOTIFY", 8, day(2026, 2, 9), { currency: "EUR" }),
            charge("SPOTIFY", 8, day(2026, 3, 9), { currency: "EUR" }),
        ];

        const detected = detectSubscriptions(charges, day(2026, 3, 20));

        expect(detected.map((row) => row.key).sort()).toStrictEqual(["spotify|EUR", "spotify|USD"]);
    });
});
