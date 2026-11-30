import type { Language } from "@/i18n/languages";

import { numberLocale } from "./money";

const MAX_PERCENT = 100;
const FRACTION_DIGITS = 6;
// A comma or a dot is the decimal mark; a space survives only before a trailing `%`.
const PERCENT = /^\d+(?:[.,]\d+)?$/;

/** `undefined` rejects the text, `null` means no rate. Accepts a comma or a dot as the decimal mark. */
export function readInterestRate(text: string): number | null | undefined {
    const trimmed = text.trim();
    if (trimmed === "") {
        return null;
    }
    const percentText = (trimmed.endsWith("%") ? trimmed.slice(0, -1).trimEnd() : trimmed).replace(",", ".");
    if (!PERCENT.test(percentText)) {
        return undefined;
    }
    const percent = Number(percentText);
    if (!Number.isFinite(percent) || percent > MAX_PERCENT) {
        return undefined;
    }
    return Number((percent / 100).toFixed(FRACTION_DIGITS));
}

export function interestRateText(rate: number, language: Language): string {
    return String(Number((rate * 100).toFixed(FRACTION_DIGITS))).replace(".", numberLocale(language).decimal);
}

// Prefilled from the person the debt lands on until the user types, so editing a debt starts from its rate.
export type RateIntent =
    | { kind: "unchanged" }
    | { kind: "set"; rate: number }
    | { kind: "clear" }
    | { kind: "invalid" };

export interface RateDraft {
    intent: RateIntent;
    personId: string | null;
    text: string;
}

export const UNCHANGED_RATE: RateIntent = { kind: "unchanged" };

export function intentFor(text: string): RateIntent {
    const rate = readInterestRate(text);
    if (rate === undefined) {
        return { kind: "invalid" };
    }
    if (rate === null) {
        return { kind: "clear" };
    }
    return { kind: "set", rate };
}

// The form puts the rate above the name, so one typed before any person waits for the first one.
// A rate typed for Ana never follows to Bo.
export function rateDraftFor(draft: RateDraft, personId: string | null): RateDraft {
    if (draft.personId === personId) {
        return draft;
    }
    if (draft.personId === null && draft.intent.kind !== "unchanged") {
        return { ...draft, personId };
    }
    return { intent: UNCHANGED_RATE, personId, text: "" };
}
