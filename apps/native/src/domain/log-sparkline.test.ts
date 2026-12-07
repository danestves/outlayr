import { describe, expect, it } from "vite-plus/test";

import { sparklineSeries } from "./log-sparkline";

const NOW = new Date("2026-07-27T13:00:00");

function row(iso: string, amount: number, income = false) {
    return { amount, date: new Date(iso), income };
}

describe("sparklineSeries", () => {
    it("counts today's rows, which are the whole point of the right-hand edge", () => {
        const points = sparklineSeries(
            [row("2026-07-26T09:00:00", 40), row("2026-07-27T09:00:00", 99)],
            "out",
            "week",
            NOW
        );

        expect(points.at(-2)?.amount).toBe(40);
        expect(points.at(-1)?.amount).toBe(99);
    });

    it("walks net forward as a running balance, including entries before the window", () => {
        const points = sparklineSeries(
            [
                // Predates the window, yet still sets the opening balance.
                row("2026-01-04T09:00:00", 500, true),
                row("2026-07-24T09:00:00", 200),
            ],
            "net",
            "week",
            NOW
        );
        expect(points.at(0)?.amount).toBe(500);
        expect(points.at(-1)?.amount).toBe(300);
    });
});
