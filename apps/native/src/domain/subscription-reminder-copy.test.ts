import { describe, expect, it } from "vite-plus/test";

import { subscriptionReminderId } from "./subscription-reminder";
import { reminderCopy, reminderNotices } from "./subscription-reminder-copy";

const PRIME = {
    account: "Payoneer USD",
    amount: 7.06,
    category: "Streaming",
    currency: "USD",
    fireAt: new Date(2026, 9, 8, 8, 0),
    income: false,
    landing: new Date(2026, 9, 9),
    note: "Prime Video",
};

describe("reminderCopy", () => {
    it("leaves the amount and its sign off the title when amounts are hidden", () => {
        expect(reminderCopy(PRIME, true, "en")).toStrictEqual({
            body: "Tomorrow · Streaming · Payoneer USD",
            title: "Prime Video",
        });
        expect(reminderCopy({ ...PRIME, income: true }, true, "en").title).toBe("Prime Video");
    });
});

const armed = (localId: string, overrides: Partial<typeof PRIME & { amountUsd: number | null }> = {}) => ({
    ...PRIME,
    amountUsd: PRIME.amount,
    chargeId: `${localId}.next`,
    id: subscriptionReminderId(localId),
    localId,
    ...overrides,
});

describe("reminderNotices", () => {
    it("folds expenses due the same day at the same time into one notice, priciest in dollars first", () => {
        expect(
            reminderNotices(
                [
                    armed("prime"),
                    armed("icloud", { amount: 2.99, amountUsd: 2.99, note: "iCloud+" }),
                    armed("spotify", { amount: 10.99, amountUsd: 10.99, note: "Spotify" }),
                    armed("hulu", { note: "", category: "Hulu" }),
                    armed("vix", { amount: 99, amountUsd: 5.5, currency: "MXN", note: "ViX" }),
                    armed("max", { amount: 1, amountUsd: null, note: "Max" }),
                ],
                false,
                "en"
            )
        ).toStrictEqual([
            {
                body: "Spotify $10.99 · Hulu $7.06 · Prime Video $7.06 · ViX MX$99.00 · iCloud+ $2.99 · Max $1.00",
                data: { open: "log" },
                fireAt: PRIME.fireAt,
                id: `outlayr.sub-due.digest.${PRIME.fireAt.getTime()}.${PRIME.landing.getTime()}`,
                title: "6 charges tomorrow",
            },
        ]);
    });

    it("leaves a lone expense, every income and a charge due another day as their own notices", () => {
        const notices = reminderNotices(
            [
                armed("prime"),
                armed("salary", { income: true }),
                armed("bonus", { income: true }),
                armed("adobe", { landing: new Date(2026, 9, 15) }),
            ],
            false,
            "en"
        );

        expect(notices.map(({ data, id }) => ({ data, id }))).toStrictEqual(
            ["prime", "salary", "bonus", "adobe"].map((localId) => ({
                data: { charge: `${localId}.next`, subscription: localId },
                id: subscriptionReminderId(localId),
            }))
        );
        expect(notices[0]?.title).toBe("$7.06 · Prime Video");
    });
});
