import { decimalsFor } from "@outlayr/money/currency";
import { decimalMarkOf } from "panelui-web/exchange";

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

/**
 * A pasted figure with a currency label: the label comes off, and a figure carrying both marks takes the last one
 * as the decimal, whichever locale it came from. Typed input keeps the strict locale rule.
 */
export const readPastedAmount = (text: string, code: string, locale: string): CurrencyAmountRead | null => {
    const figure = labelledFigure(text);
    if (figure === null) {
        return null;
    }
    const dot = figure.lastIndexOf(".");
    const comma = figure.lastIndexOf(",");
    if (dot === -1 || comma === -1) {
        const decimal = dot === -1 ? comma : dot;
        if (figure.includes("'") && decimal !== -1) {
            // An apostrophe groups thousands, so the single remaining mark is the decimal whatever the locale.
            return readCurrencyAmount(figure.replace(decimal === dot ? "." : ",", decimalMarkOf(locale)), code, locale);
        }
        return readCurrencyAmount(figure, code, locale);
    }
    const decimal = dot > comma ? "." : ",";
    const grouping = decimal === "." ? "," : ".";
    const localeDecimal = decimalMarkOf(locale);
    if (decimal === localeDecimal) {
        return readCurrencyAmount(figure, code, locale);
    }
    const localeGrouping = localeDecimal === "." ? "," : ".";
    const swapped = figure
        .replaceAll(decimal, "\u0000")
        .replaceAll(grouping, localeGrouping)
        .replaceAll("\u0000", localeDecimal);
    return readCurrencyAmount(swapped, code, locale);
};

/** The focused field's text for a figure: no grouping, so the next keystroke reads what it shows. */
export const draftAmount = (amount: number, code: string, locale: string) =>
    new Intl.NumberFormat(locale, {
        maximumFractionDigits: decimalsFor(code),
        useGrouping: false,
    }).format(amount);
