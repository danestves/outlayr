import { decimalsFor } from "@outlayr/money/currency";

/** A currency figure and its parts, built the way Intl writes one. */
export interface MoneyFormatter {
    format: (amount: number) => string;
    formatToParts: (amount: number) => Intl.NumberFormatPart[];
    /** False when Intl rejected the code and it is carried as a plain prefix instead. */
    native: boolean;
}

const NBSP = "\u00A0";

/**
 * Intl throws a RangeError on four-letter codes such as USDT, so those read "USDT 12.50" with the code's own
 * decimals. Every other currency formats exactly as Intl does.
 */
export function moneyFormatter(locale: string, options: Intl.NumberFormatOptions): MoneyFormatter {
    try {
        const native = new Intl.NumberFormat(locale, options);
        return {
            format: (amount) => native.format(amount),
            formatToParts: (amount) => native.formatToParts(amount),
            native: true,
        };
    } catch (error) {
        if (!(error instanceof RangeError)) {
            throw error;
        }
    }
    const code = options.currency ?? "";
    const maximumFractionDigits = options.maximumFractionDigits ?? decimalsFor(code);
    const minimumFractionDigits = Math.min(options.minimumFractionDigits ?? decimalsFor(code), maximumFractionDigits);
    const decimalOptions: Intl.NumberFormatOptions = {
        ...options,
        maximumFractionDigits,
        minimumFractionDigits,
        style: "decimal",
    };
    // Decimal style still validates a supplied currency, so the rejected code has to leave the options.
    delete decimalOptions.currency;
    const decimal = new Intl.NumberFormat(locale, decimalOptions);
    const prefix = `${code}${NBSP}`;
    return {
        format: (amount) => `${prefix}${decimal.format(amount)}`,
        formatToParts: (amount) => [
            { type: "currency", value: code },
            { type: "literal", value: NBSP },
            ...decimal.formatToParts(amount),
        ],
        native: false,
    };
}
