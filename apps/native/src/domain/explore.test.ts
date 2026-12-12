import { describe, expect, it } from "vite-plus/test";

import { recommendations, KEEP_FOR } from "./explore";
import type { Signals, Preferences } from "./explore";

const now = new Date(2026, 5, 10).getTime();
const starting: Signals = {
    budgets: false,
    wallet: false,
    months: 0,
    manual: false,
    subscriptions: 0,
    due: 0,
    overdue: 0,
    progress: null,
};
const prefs: Preferences = { previous: null, pins: [], dismissed: [], visits: {} };
const active = { ...starting, months: 6, subscriptions: 2, due: 1 };

describe("Explore suggestions", () => {
    it("keeps the two places after a visit, then adapts to new payment and subscription signals", () => {
        const ids = recommendations(starting, prefs, now);
        expect(ids).toStrictEqual(["budgets", "wallet"]);
        const viewed = { ...prefs, previous: { at: now, ids }, visits: { wallet: now } };
        expect(recommendations(active, viewed, now + 1000)).toStrictEqual(ids);
        expect(recommendations(active, viewed, now + KEEP_FOR)).toStrictEqual(["installments", "subscriptions"]);
    });

    it("replaces a dismissed card without moving its neighbor and never suggests a pin", () => {
        expect(
            recommendations(
                active,
                {
                    ...prefs,
                    previous: { at: now, ids: ["year", "wallet"] },
                    dismissed: ["year"],
                    pins: ["installments"],
                },
                now
            )
        ).toStrictEqual(["subscriptions", "wallet"]);
    });

    it("drops stale actions even inside the stability window and never invents a second card", () => {
        const finished = { ...starting, budgets: true, wallet: true, progress: 100, months: 4 };
        expect(
            recommendations(finished, { ...prefs, previous: { at: now, ids: ["subscriptions", "wallet"] } }, now)
        ).toStrictEqual(["year"]);
        expect(recommendations(finished, { ...prefs, dismissed: ["year"] }, now)).toStrictEqual([]);
    });

    it("uses a recent related visit to surface the yearly plan, then ages the signal out", () => {
        const visits = { ...prefs, visits: { budgets: now } };
        const history = { ...starting, months: 3, subscriptions: 1 };
        expect(recommendations(history, visits, now)).toContain("year");
        expect(recommendations(history, visits, now + 20 * 86_400_000)).not.toContain("year");
    });
});
