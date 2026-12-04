import { CATALOGS, EN } from "@/i18n/catalog";
import type { Language } from "@/i18n/languages";
import { translate } from "@/i18n/translate";

import { formatAmount, numberLocale, symbolIsShared } from "./money";

export interface DebtReminderInput {
    /** Positive when the person owes you. */
    amount: number;
    currency: string;
    /** The live payoff plan's target date, or null when the person has no plan. */
    dueDate: Date | null;
    language: Language;
    name: string;
}

// The recipient has no account context, so a "$" that several currencies share needs its code.
function reminderAmount(amount: number, currency: string, language: Language): string {
    const formatted = formatAmount(Math.abs(amount), currency, true, language);
    return symbolIsShared(currency) ? `${formatted} ${currency}` : formatted;
}

function reminderDate(date: Date, language: Language): string {
    return new Intl.DateTimeFormat(numberLocale(language).tag, {
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(date);
}

export function debtReminderMessage({ amount, currency, dueDate, language, name }: DebtReminderInput): string {
    const params = { amount: reminderAmount(amount, currency, language), name };
    return translate(dueDate === null ? "debts.send.message" : "debts.send.messageDue", {
        catalog: CATALOGS[language] ?? EN,
        fallback: EN,
        params: dueDate === null ? params : { ...params, date: reminderDate(dueDate, language) },
    });
}
