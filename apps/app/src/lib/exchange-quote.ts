import { decimalsFor } from "@outlayr/money/currency";
import { roundMoney } from "@outlayr/money/round";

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

// A coarse per-USD rate fits many quotes; staying this close keeps the one the saved amounts were priced at.
const STORED_PAIR_TOLERANCE = 1e-5;

/**
 * The pair a stored per-USD hand rate stands for, quoted with the fewest decimals that store back to it. The
 * per-USD rate keeps six places, so the exact quotient shows noise such as 3.000003 for a typed 3.
 */
export function storedPair(toPerUsd: number, fromPerUsd: number): number {
    const pair = toPerUsd / fromPerUsd;
    const { operator, value } = quoteRate(pair);
    for (let places = 0; places < RATE_DECIMALS; places += 1) {
        const candidate = quotedPair({ operator, value: roundMoney(value, places) });
        const close = Math.abs(candidate - pair) <= pair * STORED_PAIR_TOLERANCE;
        if (close && roundMoney(toPerUsd / candidate, RATE_DECIMALS) === fromPerUsd) {
            return candidate;
        }
    }
    return pair;
}

export interface TypedRate {
    pair: number;
    /** The per-USD text the pair stored and the target rate it used, so a change to either drops it. */
    text: string;
    toPerUsd: number;
}

/** The pair typed this session stays as typed; only a reopened rate is rebuilt from its stored per-USD. */
export function customPairOf(
    perUsd: number | null,
    toPerUsd: number | null,
    typed: TypedRate | null,
    rateText: string
): number | null {
    if (perUsd === null || !(perUsd > 0) || toPerUsd === null) {
        return null;
    }
    const same = typed !== null && typed.text === rateText && typed.toPerUsd === toPerUsd;
    return same ? typed.pair : storedPair(toPerUsd, perUsd);
}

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
