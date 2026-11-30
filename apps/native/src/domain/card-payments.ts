import type { CardPaymentSuggestion } from "@outlayr/backend/confect/banking.spec";

export type CardPaymentSuggestionView = typeof CardPaymentSuggestion.Type;

/** The newest payment the bank suspects landed in this account, from any other ledger account. */
export function paymentSuggestionFor(
    suggestions: readonly CardPaymentSuggestionView[],
    accountId: string
): CardPaymentSuggestionView | null {
    let found: CardPaymentSuggestionView | null = null;
    for (const suggestion of suggestions) {
        if (suggestion.inflow.accountId !== accountId) {
            continue;
        }
        if (found === null || suggestion.inflow.date > found.inflow.date) {
            found = suggestion;
        }
    }
    return found;
}
