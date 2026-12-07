export interface PaymentAlertAsk {
    /** The AI consent sheet is unanswered. */
    consentDue: boolean;
    covered: boolean;
    hasPayments: boolean;
    /** The Log tab is the one in front. */
    logInFront: boolean;
    lockOpen: boolean;
    /** Neither alerts key was ever stored, so the person has not answered. */
    neverAnswered: boolean;
    /** A policy notice is waiting its turn. */
    noticeDue: boolean;
    onboardingPending: boolean;
    /** A payment lands in the next 7 days. */
    paymentInWeek: boolean;
    /** The chosen reminder prompt is on its way or on screen. */
    reminderPending: boolean;
    /** The person asked from a form and the request is waiting for the tabs. */
    requested: boolean;
    reviewPending: boolean;
    onTabs: boolean;
    tourRunning: boolean;
    updateDue: boolean;
}

/**
 * Whether the payment alerts sheet may take the screen now. A request waits for the tabs; an unprompted ask only comes
 * from the Log with a payment in the week ahead, and never over another sheet, prompt or the first run.
 */
export function mayAskPaymentAlerts(ask: PaymentAlertAsk): boolean {
    if (!ask.neverAnswered || !ask.hasPayments) {
        return false;
    }
    if (!ask.onTabs || !ask.lockOpen || ask.covered) {
        return false;
    }
    if (ask.updateDue || ask.consentDue || ask.noticeDue || ask.tourRunning || ask.onboardingPending) {
        return false;
    }
    if (ask.reviewPending || ask.reminderPending) {
        return false;
    }
    return ask.requested || (ask.logInFront && ask.paymentInWeek);
}
