import { CATALOGS, EN } from "@/i18n/catalog";
import type { Language } from "@/i18n/languages";
import { translate } from "@/i18n/translate";

import { formatAmount, numberLocale } from "./money";

export interface DebtReminderInput {
    /** Positive when the person owes you. */
    amount: number;
    currency: string;
    /** The live payoff plan's target date, or null when the person has no plan. */
    dueDate: Date | null;
    language: Language;
    name: string;
    now: Date;
}

export function reminderDate(date: Date, now: Date, language: Language): string {
    const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" };
    if (date.getFullYear() !== now.getFullYear()) {
        options.year = "numeric";
    }
    return new Intl.DateTimeFormat(numberLocale(language).tag, options).format(date);
}

export function debtReminderMessage({ amount, currency, dueDate, language, name, now }: DebtReminderInput): string {
    const params = { amount: formatAmount(Math.abs(amount), currency, true, language), name };
    return translate(dueDate === null ? "debts.send.message" : "debts.send.messageDue", {
        catalog: CATALOGS[language] ?? EN,
        fallback: EN,
        params: dueDate === null ? params : { ...params, date: reminderDate(dueDate, now, language) },
    });
}
