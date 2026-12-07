import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { goalProgress, goalRequiredLine } from "@outlayr/money/savings-goal";
import { describe, expect, it } from "vite-plus/test";

const inNewYork = (...args: (number | string)[]): string =>
    execFileSync(
        process.execPath,
        ["--import", "tsx", join(import.meta.dirname, "dst-probe.ts"), ...args.map(String)],
        {
            encoding: "utf-8",
            env: { ...process.env, TZ: "America/New_York" },
        }
    );

const NOW = new Date("2026-08-13T12:00:00Z");

// 100 days, 60 elapsed at NOW, opened at zero: the line the date demands sits at three fifths.
const SPAN = {
    now: NOW,
    startAmount: 0,
    startDate: new Date("2026-06-14T12:00:00Z"),
    targetDate: new Date("2026-09-22T12:00:00Z"),
};

describe("where an account stands against its target", () => {
    it("reports the fraction saved", () => {
        const progress = goalProgress(1200, 5000);
        expect(progress.fraction).toBeCloseTo(0.24, 5);
        expect(progress.remaining).toBe(3800);
        expect(progress.reached).toBe(false);
    });

    it("does not report over-saving as more than done", () => {
        const progress = goalProgress(7000, 5000);
        expect(progress.fraction).toBe(1);
        expect(progress.remaining).toBe(0);
    });

    it("refuses a target of zero rather than dividing by it", () => {
        expect(goalProgress(100, 0)).toStrictEqual({
            fraction: 0,
            pace: null,
            reached: false,
            remaining: 0,
            standing: null,
        });
    });
});

describe("the pace a target demands", () => {
    it("says what to set aside each month", () => {
        const progress = goalProgress(1000, 4000, { ...SPAN, targetDate: new Date("2026-12-13T12:00:00Z") });
        expect(progress.pace?.monthsLeft).toBe(4);
        expect(progress.pace?.perMonth).toBe(750);
    });

    it("asks for the whole remainder on the target date rather than dividing by zero", () => {
        const progress = goalProgress(1000, 4000, { ...SPAN, targetDate: NOW });
        expect(progress.pace).toStrictEqual({ monthsLeft: 0, perMonth: 3000 });
    });
});

describe("standing against the line the date demands", () => {
    it("is ahead when the balance beats the elapsed share of the target", () => {
        const progress = goalProgress(3000, 4000, SPAN);
        expect(progress.standing?.expected).toBe(2400);
        expect(progress.standing?.against).toBe(600);
    });

    it("measures from the balance the account already held, not from zero", () => {
        const progress = goalProgress(2800, 4000, { ...SPAN, startAmount: 1000 });
        expect(progress.standing?.expected).toBe(2800);
        expect(progress.standing?.against).toBe(0);
    });

    it("still calls a goal set yesterday on pace, having had no day to save in", () => {
        const oneDayOff = goalProgress(2360, 4000, SPAN);
        expect(oneDayOff.standing?.against).toBe(-40);
        expect(oneDayOff.standing?.onPace).toBe(true);
    });

    it("holds the band at a day of what the goal demands, not a fixed unit", () => {
        const withinADay = goalProgress(2361, 4000, SPAN);
        expect(withinADay.standing?.against).toBe(-39);
        expect(withinADay.standing?.onPace).toBe(true);

        const beyond = goalProgress(2359, 4000, SPAN);
        expect(beyond.standing?.against).toBe(-41);
        expect(beyond.standing?.onPace).toBe(false);
    });

    it("floors the band at one unit, so a tiny goal is not given a sub-cent one", () => {
        const progress = goalProgress(6.5, 10, { ...SPAN, startAmount: 0 });
        expect(progress.standing?.against).toBe(0.5);
        expect(progress.standing?.onPace).toBe(true);
    });

    it("refuses a span that starts on its own target date rather than dividing by it", () => {
        expect(goalProgress(1000, 4000, { ...SPAN, startDate: NOW, targetDate: NOW }).standing).toBeNull();
    });
});

describe("the clock the standing is read on", () => {
    it("does not drift through the day, since nothing tells the app the hour changed", () => {
        const morning = goalProgress(2000, 4000, { ...SPAN, now: new Date("2026-08-13T06:00:00Z") });
        const evening = goalProgress(2000, 4000, { ...SPAN, now: new Date("2026-08-13T22:00:00Z") });

        expect(morning.standing).toStrictEqual(evening.standing);
    });
});

describe("a goal opened on an account in the red", () => {
    it("does not read the debt's own size as a lead", () => {
        const progress = goalProgress(-1000, 4000, { ...SPAN, startAmount: -1000 });
        expect(progress.standing?.expected).toBe(2400);
        expect(progress.standing?.against).toBe(-2400);
    });

    it("draws its required line from the same anchor the standing uses", () => {
        const line = goalRequiredLine(
            { startAmount: -1000, startDate: SPAN.startDate, targetDate: SPAN.targetDate },
            4000
        );
        expect(line.at(0)?.value).toBe(0);
    });
});

describe("the calendar a goal is measured on", () => {
    it("keeps a one-day goal measurable", () => {
        const opened = new Date(2026, 7, 13, 0, 0, 0);
        const due = new Date(2026, 7, 14, 0, 0, 0);
        const progress = goalProgress(0, 100, { now: opened, startAmount: 0, startDate: opened, targetDate: due });

        expect(progress.standing).not.toBeNull();
        expect(progress.standing?.elapsed).toBe(0);
    });

    it("advances on the reader's midnight, not the epoch's", () => {
        const opened = new Date(2026, 7, 13, 0, 0, 0);
        const due = new Date(2026, 7, 23, 0, 0, 0);
        const span = { startAmount: 0, startDate: opened, targetDate: due };

        const lateToday = goalProgress(0, 100, { ...span, now: new Date(2026, 7, 13, 23, 59) });
        const earlyTomorrow = goalProgress(0, 100, { ...span, now: new Date(2026, 7, 14, 0, 1) });

        expect(lateToday.standing?.elapsed).toBe(0);
        expect(earlyTomorrow.standing?.elapsed).toBeCloseTo(0.1, 10);
    });
});

describe("a goal spanning a clock change", () => {
    it("counts calendar days, not the hours between midnights", () => {
        expect(inNewYork("goal-elapsed", 2027, 2, 13, 0, 0, 2027, 2, 15, 0, 0, 2027, 2, 14, 0, 0)).toBe("0.5");
    });
});

describe("the required line", () => {
    it("runs between day boundaries, so it agrees with the standing it is drawn against", () => {
        const opened = new Date(2026, 7, 13, 12, 0, 0);
        const due = new Date(2026, 7, 23, 12, 0, 0);
        const line = goalRequiredLine({ startAmount: 0, startDate: opened, targetDate: due }, 100);

        expect(line.at(0)?.time).toBe(new Date(2026, 7, 13, 0, 0, 0).getTime());
        expect(line.at(-1)?.time).toBe(new Date(2026, 7, 23, 0, 0, 0).getTime());
    });
});

describe("a goal held in a 3-decimal currency", () => {
    it("is not reached while it is still four fils short", () => {
        const twoDecimals = goalProgress(999.996, 1000);
        const threeDecimals = goalProgress(999.996, 1000, undefined, 3);

        expect(twoDecimals.remaining).toBe(0);
        expect(twoDecimals.reached).toBe(true);

        expect(threeDecimals.remaining).toBe(0.004);
        expect(threeDecimals.reached).toBe(false);
    });

    it("keeps the third decimal in what it asks for per month", () => {
        const span = {
            now: new Date(2026, 0, 1),
            startAmount: 0,
            startDate: new Date(2026, 0, 1),
            targetDate: new Date(2026, 3, 1),
        };

        expect(goalProgress(0, 100.005, span).pace?.perMonth).toBe(50);
        expect(goalProgress(0, 100.005, span, 3).pace?.perMonth).toBe(50.002);
    });
});

describe("a payoff plan", () => {
    it("climbs a debt you owe to zero, measuring what is paid", () => {
        const progress = goalProgress(-500, 0, { ...SPAN, startAmount: -1000 });
        expect(progress).toMatchObject({ fraction: 0.5, reached: false, remaining: 500 });
        expect(progress.standing).toMatchObject({ against: -100, expected: -400, onPace: false });
        expect(progress.pace).toStrictEqual({ monthsLeft: 1, perMonth: 500 });
    });

    it("brings what a person owes you down to zero", () => {
        const progress = goalProgress(200, 0, { ...SPAN, startAmount: 800 });
        expect(progress).toMatchObject({ fraction: 0.75, reached: false, remaining: 200 });
        expect(progress.standing).toMatchObject({ against: 120, expected: 320 });
    });

    it("owes a debt that grew in full, not just its start", () => {
        const progress = goalProgress(-1200, 0, { ...SPAN, startAmount: -1000 });
        expect(progress.fraction).toBe(0);
        expect(progress.remaining).toBe(1200);
    });

    it("is reached when paid past zero, from either side", () => {
        const done = { fraction: 1, pace: null, reached: true, remaining: 0, standing: null };
        expect(goalProgress(50, 0, { ...SPAN, startAmount: -1000 })).toStrictEqual(done);
        expect(goalProgress(-30, 0, { ...SPAN, startAmount: 800 })).toStrictEqual(done);
    });
});
