import { afterEach, expect, test, vi } from "vite-plus/test";

import { advanceBudgetWindow, BUDGET_TYPE, periodEnd, previousPeriodStart } from "./budget-window";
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
