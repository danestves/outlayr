import { BUDGET_TYPE } from "@outlayr/money/budget-window";
import { fixedOffset } from "@outlayr/money/ledger-zone";
import { describe, expect, it } from "vite-plus/test";

import { alertLevelFor, budgetAlertReadFrom, budgetAlertText, nextMark } from "./budgetAlerts";
import type { BudgetAlertPush } from "./budgetAlerts";

const alert = (overrides: Partial<BudgetAlertPush> = {}): BudgetAlertPush => ({
    budgetId: "budget",
    currency: "USD",
    effectiveLimit: 500,
    kind: "category",
    level: 80,
    name: "Groceries",
    spent: 420,
    to: "2026-03-31",
    today: "2026-03-30",
    ...overrides,
});

describe("budget alert marks", () => {
    it("stays silent on first sight, even when the budget is already over", () => {
        expect(nextMark(null, { level: 100, windowFrom: "2026-03-01" })).toStrictEqual({
            alert: null,
            mark: { level: 100, windowFrom: "2026-03-01" },
        });
    });

    it("sends only the highest alert when a single entry jumps both thresholds", () => {
        expect(nextMark({ level: 80, windowFrom: "2026-03-01" }, { level: 100, windowFrom: "2026-03-01" }).alert).toBe(
            100
        );
        expect(nextMark({ level: 0, windowFrom: "2026-03-01" }, { level: 100, windowFrom: "2026-03-01" }).alert).toBe(
            100
        );
    });

    it("starts a new window from zero", () => {
        expect(
            nextMark({ level: 100, windowFrom: "2026-02-01" }, { level: 80, windowFrom: "2026-03-01" })
        ).toStrictEqual({
            alert: 80,
            mark: { level: 80, windowFrom: "2026-03-01" },
        });
        expect(
            nextMark({ level: 100, windowFrom: "2026-02-01" }, { level: 0, windowFrom: "2026-03-01" })
        ).toStrictEqual({
            alert: null,
            mark: { level: 0, windowFrom: "2026-03-01" },
        });
    });

    it("keeps the marked level when spending drops, so a re-cross does not alert twice", () => {
        const dropped = nextMark({ level: 80, windowFrom: "2026-03-01" }, { level: 0, windowFrom: "2026-03-01" });
        expect(dropped).toStrictEqual({ alert: null, mark: { level: 80, windowFrom: "2026-03-01" } });
        expect(nextMark(dropped.mark, { level: 80, windowFrom: "2026-03-01" }).alert).toBeNull();
    });
});

describe("alert levels", () => {
    it("reaches an exact 80% only after rounding to minor units", () => {
        expect(alertLevelFor(0.36, 0.45, "USD")).toBe(80);
        expect(alertLevelFor(0.35, 0.45, "USD")).toBe(0);
        expect(alertLevelFor(0.45, 0.45, "USD")).toBe(80);
        expect(alertLevelFor(0.46, 0.45, "USD")).toBe(100);
    });

    it("treats any spending as over budget when rollover debt zeroes the limit", () => {
        expect(alertLevelFor(1, 0, "USD")).toBe(100);
        expect(alertLevelFor(0, 0, "USD")).toBe(0);
    });
});

describe("budget alert read floor", () => {
    it("reads a rollover budget from the start of the oldest carried month", () => {
        const row = {
            categoryId: "coffee",
            dateCreated: Date.UTC(2026, 2, 10),
            deletedAt: null,
            rollover: true,
            startDate: Date.UTC(2026, 2, 1),
            type: BUDGET_TYPE.month,
        };

        // Old code floored at the mid-March creation, missing the month before the April window.
        expect(budgetAlertReadFrom([row], null, fixedOffset(0), Date.UTC(2026, 3, 10))).toBe(Date.UTC(2026, 2, 1));
    });
});

describe("budget alert copy", () => {
    it("never shows an amount when the device hides them", () => {
        const shown = budgetAlertText(alert(), "en", false).body;
        const hidden = budgetAlertText(alert(), "en", true).body;
        expect(shown).toContain("420");
        expect(hidden).not.toContain("420");
        expect(hidden).not.toContain("500");
        expect(hidden).toContain("84%");
        expect(budgetAlertText(alert({ level: 100 }), "en", true).body).not.toContain("420");
    });

    it("shows the 80% that triggered the alert, not a float's 79%", () => {
        expect(budgetAlertText(alert({ effectiveLimit: 5.65, spent: 4.52 }), "en", true).body).toContain("80%");
    });

    it("writes amounts with the app's symbol and per-language separators", () => {
        const amount = alert({ effectiveLimit: 300, spent: 240 });
        expect(budgetAlertText(amount, "es", false).body).toBe("80% gastado: $240.00 de $300.00. Quedan 2 días.");

        const spain = alert({ effectiveLimit: 1550, spent: 1240 });
        expect(budgetAlertText(spain, "es-ES", false).body).toBe("80% gastado: $1.240,00 de $1.550,00. Quedan 2 días.");

        const unknown = alert({ currency: "XYZ", effectiveLimit: 300, spent: 240 });
        expect(budgetAlertText(unknown, "es", false).body).toBe(
            "80% gastado: XYZ\u00A0240.00 de XYZ\u00A0300.00. Quedan 2 días."
        );
    });

    it("counts the days left inclusively and names the window's last day", () => {
        expect(budgetAlertText(alert({ to: "2026-03-31", today: "2026-03-31" }), "en", true).body).toContain(
            "Last day"
        );
        expect(budgetAlertText(alert({ to: "2026-03-31", today: "2026-03-30" }), "en", true).body).toContain("2 days");
    });

    it("falls back from an exact language to its base and then to English", () => {
        const over = alert({ level: 100, to: "2026-03-30", today: "2026-03-30" });
        expect(budgetAlertText(over, "pt-PT", true).body).toContain("ultrapassado");
        expect(budgetAlertText(over, "pt", true).body).toContain("estourado");
        expect(budgetAlertText(alert(), "es-ES", true).body).toBe(budgetAlertText(alert(), "es", true).body);
        expect(budgetAlertText(alert(), "it", true).body).toBe(budgetAlertText(alert(), "en", true).body);
    });

    it("names a budget without a custom name in the device language", () => {
        expect(budgetAlertText(alert({ kind: "overall", name: null }), "de", true).title).toBe("Gesamtbudget");
        expect(budgetAlertText(alert({ kind: "category", name: null }), "pt", true).title).toBe("Orçamento");
    });
});
