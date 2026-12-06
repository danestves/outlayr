import { afterEach, expect, test, vi } from "vite-plus/test";

import {
    advanceBudgetWindow,
    BUDGET_TYPE,
    healSkippedMidnightStart,
    periodEnd,
    previousPeriodStart,
} from "./budget-window";
import { CALENDAR_DAY_VECTORS } from "./calendar-vectors";

afterEach(() => {
    vi.unstubAllEnvs();
});

const windows = CALENDAR_DAY_VECTORS.flatMap(({ name, window, zone }) => (window ? [{ name, window, zone }] : []));

test.each(windows)("a month budget steps between the shared window edges: $name", ({ window, zone }) => {
    vi.stubEnv("TZ", zone);
    const start = new Date(window.start);
    const end = new Date(window.end);
    expect(periodEnd(start, BUDGET_TYPE.month).toISOString()).toBe(window.end);
    expect(previousPeriodStart(end, BUDGET_TYPE.month).toISOString()).toBe(window.start);
    expect(advanceBudgetWindow(start, BUDGET_TYPE.month, end).start.toISOString()).toBe(window.end);
});

test("a day budget that opens on a day whose midnight the clocks skip closes at the next midnight", () => {
    vi.stubEnv("TZ", "America/Santiago");
    expect(periodEnd(new Date("2024-09-08T04:00:00.000Z"), BUDGET_TYPE.day).toISOString()).toBe(
        "2024-09-09T03:00:00.000Z"
    );
});

test("a budget that opens mid-day keeps its time of day", () => {
    vi.stubEnv("TZ", "America/Santiago");
    expect(periodEnd(new Date("2024-08-08T18:30:00.000Z"), BUDGET_TYPE.month).toISOString()).toBe(
        "2024-09-08T17:30:00.000Z"
    );
});

const CREATED_BEFORE_SKIP = new Date("2024-09-01T15:00:00.000Z");

test.each([
    { saved: "2024-12-01T04:00:00.000Z", type: BUDGET_TYPE.day, healed: "2024-12-01T03:00:00.000Z" },
    { saved: "2025-06-01T05:00:00.000Z", type: BUDGET_TYPE.week, healed: "2025-06-01T04:00:00.000Z" },
    { saved: "2025-01-08T04:00:00.000Z", type: BUDGET_TYPE.month, healed: "2025-01-08T03:00:00.000Z" },
])(
    "a start that drifted to 01:00 after a skipped midnight goes back to its midnight: $saved",
    ({ saved, type, healed }) => {
        vi.stubEnv("TZ", "America/Santiago");
        expect(healSkippedMidnightStart(new Date(saved), type, CREATED_BEFORE_SKIP).toISOString()).toBe(healed);
    }
);

test.each([BUDGET_TYPE.day, BUDGET_TYPE.week, BUDGET_TYPE.month])(
    "a Caracas midnight read in Santiago stays when the skip came before the budget: type %i",
    (type) => {
        vi.stubEnv("TZ", "America/Santiago");
        const caracasMidnight = new Date("2026-12-07T04:00:00.000Z");
        expect(healSkippedMidnightStart(caracasMidnight, type, new Date("2026-12-06T15:00:00.000Z"))).toStrictEqual(
            caracasMidnight
        );
    }
);

test("a 01:00 start in a zone whose midnight never skips stays where it is", () => {
    vi.stubEnv("TZ", "America/Bogota");
    const start = new Date("2025-06-01T06:00:00.000Z");
    expect(healSkippedMidnightStart(start, BUDGET_TYPE.day, new Date("2025-01-01T15:00:00.000Z"))).toStrictEqual(start);
});
