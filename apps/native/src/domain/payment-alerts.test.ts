import { describe, expect, it } from "vite-plus/test";

import type { PaymentAlertAsk } from "./payment-alerts";
import { mayAskPaymentAlerts } from "./payment-alerts";

const READY: PaymentAlertAsk = {
    consentDue: false,
    covered: false,
    hasPayments: true,
    logInFront: false,
    lockOpen: true,
    neverAnswered: true,
    noticeDue: false,
    onboardingPending: false,
    onTabs: true,
    paymentInWeek: false,
    reminderPending: false,
    requested: false,
    reviewPending: false,
    tourRunning: false,
    updateDue: false,
};

describe("mayAskPaymentAlerts", () => {
    it("asks when a form requested it, even outside the Log", () => {
        expect(mayAskPaymentAlerts({ ...READY, requested: true })).toBe(true);
    });

    it("asks from the Log only with a payment inside the week", () => {
        expect(mayAskPaymentAlerts({ ...READY, logInFront: true, paymentInWeek: true })).toBe(true);
        expect(mayAskPaymentAlerts({ ...READY, logInFront: true, paymentInWeek: false })).toBe(false);
    });

    it("never asks once answered or with nothing to show", () => {
        expect(mayAskPaymentAlerts({ ...READY, requested: true, neverAnswered: false })).toBe(false);
        expect(mayAskPaymentAlerts({ ...READY, requested: true, hasPayments: false })).toBe(false);
    });

    it("stands aside for launch sheets, the first run, a tour and the other unprompted asks", () => {
        for (const blocked of [
            { updateDue: true },
            { consentDue: true },
            { noticeDue: true },
            { tourRunning: true },
            { onboardingPending: true },
            { reviewPending: true },
            { reminderPending: true },
            { lockOpen: false },
            { covered: true },
            { onTabs: false },
        ] satisfies Partial<PaymentAlertAsk>[]) {
            expect(mayAskPaymentAlerts({ ...READY, ...blocked, requested: true })).toBe(false);
        }
    });
});
