import { describe, expect, it } from "vite-plus/test";

import { debtReminderMessage } from "./debt-reminder";

const NOW = new Date("2026-12-04T12:00:00");
const base = { amount: 120.5, currency: "USD", language: "en", name: "Ana", now: NOW } as const;

describe("the debt reminder text", () => {
    it("leaves the due date out when the person has no live plan", () => {
        const message = debtReminderMessage({ ...base, dueDate: null });
        expect(message).toBe("Hi Ana, just a reminder that you owe me $120.50. Sent from Outlayr.");
    });

    it("names the due date without the year while it is the current one", () => {
        const message = debtReminderMessage({ ...base, dueDate: new Date("2026-12-15T12:00:00") });
        expect(message).toContain("due December 15.");
        expect(message).not.toContain("2026");
    });

    it("adds the year once the due date leaves the current one", () => {
        const message = debtReminderMessage({ ...base, dueDate: new Date("2027-01-15T12:00:00") });
        expect(message).toContain("due January 15, 2027.");
    });
});
