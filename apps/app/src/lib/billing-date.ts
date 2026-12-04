const DATE = { day: "numeric", month: "short", year: "numeric" } as const;
const DAY = { day: "numeric", month: "short" } as const;

/** Billing instants are shown in a named zone so the server's UTC render and the browser agree. */
export function billingDate(ms: number, locale: string, timeZone: string): string {
    return new Intl.DateTimeFormat(locale, { ...DATE, timeZone }).format(ms);
}

export function billingDay(ms: number, locale: string, timeZone: string): string {
    return new Intl.DateTimeFormat(locale, { ...DAY, timeZone }).format(ms);
}
