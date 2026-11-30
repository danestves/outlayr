import { api } from "@outlayr/backend/convex/_generated/api";
import { startOfDay } from "@outlayr/money/calendar";
import { useQueries } from "convex/react";

import type { CardPaymentSuggestionView } from "@/domain/card-payments";
import { useAuthSession } from "@/lib/auth-session";

const NO_REQUEST = {};

/** Bank-suspected card payments for the signed-in user, read only while the caller's screen shows a linked bank. */
export function useCardPayments(enabled: boolean, nowMs: number): readonly CardPaymentSuggestionView[] {
    const signedIn = useAuthSession().accountId !== null;
    // The window is a read bound, so a day bucket keeps the query still while the screen renders. `useNow` moves it
    // at local midnight and whenever the app returns to the foreground.
    const now = startOfDay(new Date(nowMs)).getTime();
    const result: CardPaymentSuggestionView[] | Error | undefined = useQueries(
        enabled && signedIn ? { suggestions: { args: { now }, query: api.banking.cardPayments } } : NO_REQUEST
    ).suggestions;
    if (result === undefined || result instanceof Error) {
        return [];
    }
    return result;
}
