import { describe, expect, it } from "vite-plus/test";

import { debtReminderMessage } from "./debt-reminder";

const base = { amount: 120.5, currency: "EUR", dueDate: null, language: "en", name: "Ana" } as const;

describe("the debt reminder text", () => {
    it("leaves the due date out when the person has no live plan", () => {
        expect(debtReminderMessage(base)).toBe("Hi Ana, just a reminder that you owe me €120.50. Sent from Outlayr.");
    });

    it("names the due date with its year", () => {
        const message = debtReminderMessage({ ...base, dueDate: new Date("2026-12-15T12:00:00") });
        expect(message).toContain("due December 15, 2026.");
    });

    it("adds the code when the symbol is shared with another currency", () => {
        expect(debtReminderMessage({ ...base, currency: "USD" })).toContain("$120.50 USD.");
    });
});
