import { decimalsFor } from "@outlayr/money/currency";

import { labelledFigure } from "./labelled-amount";
import { readTyped } from "./typed-amount";

export interface CurrencyAmountRead {
    /** What the form holds for this text: null while the figure is empty or still being typed. */
    amount: number | null;
    /** False for an incomplete draft: the form keeps the last amount it published. */
    publish: boolean;
    text: string;
}

/**
 * One keystroke in an amount field, read at the currency's precision. Null holds the key back,
 * as the panelui CurrencyInput did for a third decimal or a broken thousands group.
 */
export function readCurrencyAmount(text: string, code: string, locale: string): CurrencyAmountRead | null {
    const read = readTyped(text, decimalsFor(code), locale);
    return read === null ? null : { ...read, text };
}

/** A pasted figure with a currency label: the label comes off, the figure goes through the typed-amount rule. */
export const readPastedAmount = (text: string, code: string, locale: string): CurrencyAmountRead | null => {
    const figure = labelledFigure(text);
    return figure === null ? null : readCurrencyAmount(figure, code, locale);
};

/** The focused field's text for a figure: no grouping, so the next keystroke reads what it shows. */
export const draftAmount = (amount: number, code: string, locale: string) =>
    new Intl.NumberFormat(locale, {
        maximumFractionDigits: decimalsFor(code),
        useGrouping: false,
    }).format(amount);
