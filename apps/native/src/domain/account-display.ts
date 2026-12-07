import { decimalsFor } from "@outlayr/money/currency";
import { roundMoney } from "@outlayr/money/round";

import type { Language } from "@/i18n/languages";
import { runtimeLanguage } from "@/i18n/runtime";

import { usdAtEntryRate } from "./fee-purchase";
import { amountDigits, amountParts, withCurrencySymbol } from "./money";

/** "-" only when the figure shown is below zero; never a "+". */
export function formatSignedAmount(
    amount: number,
    code: string,
    showCents = true,
    language: Language = runtimeLanguage()
): string {
    const parts = amountParts(amount, code, showCents, language);
    const magnitude = withCurrencySymbol(parts, amountDigits(parts));
    return roundMoney(-amount, parts.minorUnits) > 0 ? `-${magnitude}` : magnitude;
}

/**
 * On the paying account's own screen a split entry's row is what left the account, not the share the ledger keeps on
 * it; the loans are already transfers off the same account.
 */
export function paidFromAccount<
    T extends {
        amount: number;
        amountUsd: number | null;
        currency?: string | null;
        exchangeRate?: number | null;
        lent: number;
    },
>(row: T): T {
    if (row.lent === 0) {
        return row;
    }
    const amount = roundMoney(row.amount + row.lent, decimalsFor(row.currency ?? "USD"));
    return {
        ...row,
        amount,
        amountUsd: usdAtEntryRate(row, amount),
        lent: 0,
    };
}
