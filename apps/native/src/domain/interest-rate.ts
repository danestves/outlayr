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
