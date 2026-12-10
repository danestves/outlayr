import { describe, expect, it } from "vite-plus/test";

import { monthlyRecapOfferMonth, recapOfferMark } from "./monthly-recap-offer";

const open = { blocked: false, locked: true, seen: 0 };

describe("monthlyRecapOfferMonth", () => {
    it("opens once per month, for the month that just ended", () => {
        const now = new Date(2026, 11, 2, 9);
        const month = monthlyRecapOfferMonth({ ...open, now });
        expect(month).toStrictEqual(new Date(2026, 10, 1));
        expect(monthlyRecapOfferMonth({ ...open, now, seen: recapOfferMark(new Date(2026, 10, 1)) })).toBeNull();
        expect(monthlyRecapOfferMonth({ ...open, now, seen: recapOfferMark(new Date(2026, 9, 1)) })).not.toBeNull();
    });

    it("recaps December in January, after December's mark from the year before", () => {
        const now = new Date(2027, 0, 3);
        expect(monthlyRecapOfferMonth({ ...open, now, seen: recapOfferMark(new Date(2026, 10, 1)) })).toStrictEqual(
            new Date(2026, 11, 1)
        );
        expect(monthlyRecapOfferMonth({ ...open, now, seen: recapOfferMark(new Date(2026, 11, 1)) })).toBeNull();
    });

    it("stays shut after the first week and for Pro", () => {
        expect(monthlyRecapOfferMonth({ ...open, now: new Date(2026, 11, 8) })).toBeNull();
        expect(monthlyRecapOfferMonth({ ...open, locked: false, now: new Date(2026, 11, 2) })).toBeNull();
    });
});
