import { currencyDisplayFor, decimalsFor } from "./currency";
import { roundMoney } from "./round";

export type AmountTextLanguage = "en" | "de" | "es" | "es-ES" | "fr" | "pt" | "pt-PT";

export interface AmountSeparators {
    readonly decimal: string;
    readonly group: string;
}

// The server has no device locale, so it uses the app's per-language fallbacks.
export const AMOUNT_SEPARATORS = {
    de: { decimal: ",", group: "." },
    en: { decimal: ".", group: "," },
    es: { decimal: ".", group: "," },
    "es-ES": { decimal: ",", group: "." },
    fr: { decimal: ",", group: "\u202F" },
    pt: { decimal: ",", group: "." },
    "pt-PT": { decimal: ",", group: "\u00A0" },
} as const satisfies Record<AmountTextLanguage, AmountSeparators>;

/** CLDR's currency spacing, which Hermes' `Intl` cannot apply. */
const SPACED_SYMBOL = /[^\p{S}]$/u;

export function symbolPrefix(symbol: string): string {
    return SPACED_SYMBOL.test(symbol) ? `${symbol}\u00A0` : symbol;
}

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

export function formatAmountText(value: number, code: string, separators: AmountSeparators): string {
    const decimals = decimalsFor(code);
    const fixed = roundMoney(Math.abs(value), decimals).toFixed(decimals);
    const [integer = "0", fraction = ""] = fixed.split(".");
    const grouped = integer.replaceAll(THOUSANDS, separators.group);
    const digits = fraction === "" ? grouped : `${grouped}${separators.decimal}${fraction}`;
    return `${symbolPrefix(currencyDisplayFor(code).symbol)}${digits}`;
}
