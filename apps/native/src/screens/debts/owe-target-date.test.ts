import { describe, expect, it } from "vite-plus/test";

import { payDays } from "@/domain/local-day";

import { oweTargetDate } from "./owe-target-date";

const days = payDays(new Date(2026, 10, 30, 15).getTime());

describe("the quick debt's target date", () => {
    it("keeps a picked future date as it is", () => {
        const picked = new Date(2027, 0, 15);
        expect(oweTargetDate("date", days, picked)).toStrictEqual(picked);
    });

    it("maps each preset to its pay day", () => {
        expect(oweTargetDate("tomorrow", days, null)).toStrictEqual(days.tomorrow);
        expect(oweTargetDate("friday", days, null)).toStrictEqual(days.friday);
        expect(oweTargetDate("monthEnd", days, null)).toStrictEqual(days.monthEnd);
    });

    it("has no target for none, even with a date picked", () => {
        expect(oweTargetDate("none", days, new Date(2027, 0, 15))).toBeNull();
    });

    it("moves a picked date earlier than tomorrow up to tomorrow", () => {
        const today = new Date(2026, 10, 30, 9);
        const yesterday = new Date(2026, 10, 29, 9);
        expect(oweTargetDate("date", days, today)).toStrictEqual(days.tomorrow);
        expect(oweTargetDate("date", days, yesterday)).toStrictEqual(days.tomorrow);
    });
});
