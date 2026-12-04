import { DAY_MS, fromWall, wallNoon } from "@outlayr/money/ledger-zone";
import type { OffsetAt } from "@outlayr/money/ledger-zone";

import { moneyFormatter } from "./money-format";

export const daysBetween = (from: string, to: string) => Math.round((wallNoon(to) - wallNoon(from)) / DAY_MS);

/** Whether a wall clock reads back unchanged after its zone maps it to an instant. */
export function wallTimeExists(text: string, offsetAt: OffsetAt) {
    const wall = Date.parse(`${text}:00Z`);
    if (Number.isNaN(wall)) {
        return false;
    }
    const instant = fromWall(wall, offsetAt);
    return new Date(instant + offsetAt(instant)).toISOString().slice(0, 16) === text;
}

/** A day and a minute that the zone skips, such as 02:30 on a spring-forward day. */
export function missingWallTime(day: string, minute: number | null, offsetAt: OffsetAt) {
    return day !== "" && minute !== null && !wallTimeExists(`${day}T${clockOf(minute)}`, offsetAt);
}

export function addDays(day: string, days: number) {
    return new Date(wallNoon(day) + days * DAY_MS).toISOString().slice(0, 10);
}

export function shortDay(day: string) {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(wallNoon(day));
}

const pad = (value: number) => String(value).padStart(2, "0");

/** A minute of the day as the "HH:MM" a time input reads and writes. */
export const clockOf = (minute: number) => `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;

export function clockTime(time: string, use24HourClock = false) {
    const [hours = 0, minutes = 0] = time.split(":").map(Number);
    return new Intl.DateTimeFormat("en-US", {
        hour: use24HourClock ? "2-digit" : "numeric",
        hourCycle: use24HourClock ? "h23" : "h12",
        minute: "2-digit",
        timeZone: "UTC",
    }).format(Date.UTC(2000, 0, 1, hours, minutes));
}

const wholeUnits = (amount: number, showCents: boolean) =>
    showCents || (amount !== 0 && Math.abs(amount) < 0.5) ? {} : { maximumFractionDigits: 0, minimumFractionDigits: 0 };

export function moneyFormat(
    amount: number,
    currency: string,
    sign: "always" | "auto" = "auto",
    showCents = true
): Intl.NumberFormatOptions {
    return {
        currency,
        signDisplay: sign === "always" ? "exceptZero" : "auto",
        style: "currency",
        ...wholeUnits(amount, showCents),
    };
}

const SPACE = /^\s+$/u;

/** A money figure split where a narrow column may wrap it: after each group separator and its symbol's space. */
export function moneyGroups(
    amount: number,
    currency: string,
    sign: "always" | "auto" = "auto",
    showCents = true,
    numberLocale = "en-US"
) {
    const parts = moneyFormatter(numberLocale, moneyFormat(amount, currency, sign, showCents)).formatToParts(amount);
    const groups = [""];
    for (const { type, value } of parts) {
        // Intl spells out the bolivar's code, or "Bs.S" under es-VE; Venezuelans write Bs.
        groups[groups.length - 1] += type === "currency" && currency === "VES" ? "Bs" : value;
        if (type === "group" || (type === "literal" && SPACE.test(value))) {
            groups.push("");
        }
    }
    return groups;
}

export const money = (...args: Parameters<typeof moneyGroups>) => moneyGroups(...args).join("");

/** The mark `money` opens a figure with: the locale's symbol, or the code where it has none. */
export function currencyMark(currency: string, numberLocale = "en-US"): string {
    // Intl spells the bolivar's code out; moneyGroups prints Bs instead.
    if (currency === "VES") {
        return "Bs";
    }
    const parts = new Intl.NumberFormat(numberLocale, moneyFormat(0, currency)).formatToParts(0);
    return parts.find((part) => part.type === "currency")?.value ?? currency;
}
