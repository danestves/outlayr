import { api } from "@outlayr/backend/convex/_generated/api";
import { useQueries } from "convex/react";
import { useState } from "react";

import type { CardPaymentSuggestionView } from "@/domain/card-payments";
import { useAuthSession } from "@/lib/auth-session";

const NO_REQUEST = {};

/** Bank-suspected card payments for the signed-in user, read only while the caller's screen shows a linked bank. */
export function useCardPayments(enabled: boolean, nowMs: number): readonly CardPaymentSuggestionView[] {
    const signedIn = useAuthSession().accountId !== null;
    const [now] = useState(() => nowMs);
    const result: CardPaymentSuggestionView[] | Error | undefined = useQueries(
        enabled && signedIn ? { suggestions: { args: { now }, query: api.banking.cardPayments } } : NO_REQUEST
    ).suggestions;
    if (result === undefined || result instanceof Error) {
        return [];
    }
    return result;
}
