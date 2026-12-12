import { wallNoon } from "@outlayr/money/ledger-zone";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLocale } from "react-intlayer";

const WEEKDAY_LEAD = /^([^\s,]+),?\s/u;

/** "Sat, Nov 7" in English: the site's en-GB date locale would flip it to "Sat, 7 Nov". */
export function useWeekday() {
    const { locale } = useLocale();
    const { date } = LANGUAGES[locale];
    const format = new Intl.DateTimeFormat(date === "en-GB" ? "en-US" : date, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
        weekday: "short",
    });
    return (day: string) => format.format(wallNoon(day)).replace(WEEKDAY_LEAD, "$1, ");
}
