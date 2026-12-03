import { decimalsFor } from "@outlayr/money/currency";

import { readTyped } from "./typed-amount";

export type ExchangeOperator = "×" | "÷";

export const RATE_DECIMALS = 6;

export interface QuotedRate {
    operator: ExchangeOperator;
    value: number;
}

/** The pair rate written as the bigger number per unit, the way a person quotes it. */
export function quoteRate(rate: number): QuotedRate {
    return rate >= 1 ? { operator: "×", value: rate } : { operator: "÷", value: 1 / rate };
}

export const quotedPair = (quoted: QuotedRate) => (quoted.operator === "×" ? quoted.value : 1 / quoted.value);

/** × when one unit of the source buys more than one of the target, ÷ when it buys less. */
export function quoteDirection(fromPerUsd: number | null, toPerUsd: number | null): ExchangeOperator {
    return fromPerUsd !== null && toPerUsd !== null && toPerUsd < fromPerUsd ? "÷" : "×";
}

/**
 * A rate draft read in the direction the field holds, so a divisor starting at 1 stays a divisor.
 * Blank, zero and negative drafts are not rates.
 */
export function pairOfDraft(operator: ExchangeOperator, text: string, locale: string): number | null {
    const amount = readTyped(text, RATE_DECIMALS, locale)?.amount ?? null;
    return amount !== null && amount > 0 ? quotedPair({ operator, value: amount }) : null;
}

/** The rate as the focused field holds it: no grouping, so the next keystroke reads what is shown. */
export const rateDraft = (value: number, locale: string) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: RATE_DECIMALS, useGrouping: false }).format(value);

/** Enough decimals for a hand rate to survive a round trip through the field. */
export const rateFigure = (value: number, locale: string) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: RATE_DECIMALS }).format(value);

export const figureText = (amount: number, currency: string, locale: string) =>
    new Intl.NumberFormat(locale, {
        maximumFractionDigits: decimalsFor(currency),
        minimumFractionDigits: decimalsFor(currency),
        // Spanish leaves four-digit numbers ungrouped by default; every locale reads the same here.
        useGrouping: "always",
    }).format(amount);
