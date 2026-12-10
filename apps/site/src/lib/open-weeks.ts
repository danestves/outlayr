import { LANGUAGES } from "@outlayr/shared/i18n";
import type { SiteLocale } from "@outlayr/shared/i18n";

import type { OpenStats } from "./open-stats";

export interface OpenWeek {
    readonly accounts: number;
    readonly countries: number;
    readonly end: number;
    readonly entries: number;
    readonly label: string;
    readonly people: number;
}

type PosthogWeek = NonNullable<OpenStats["posthog"]>["weeks"][number];

interface WeekSource {
    readonly accounts: readonly number[];
    readonly computedAt: number;
    readonly locale: SiteLocale;
    readonly posthog: readonly PosthogWeek[] | null;
}

const CROWD_CAP = 600;
const CROWD_STEPS = [1, 2, 5] as const;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function crowdScale(people: number): number {
    for (let unit = 1; ; unit *= 10) {
        const step = CROWD_STEPS.find((candidate) => people / (unit * candidate) <= CROWD_CAP);
        if (step) {
            return unit * step;
        }
    }
}

export function oriCount(people: number, scale: number): number {
    return people > 0 ? Math.max(1, Math.round(people / scale)) : 0;
}

export function openWeeks({ accounts, computedAt, locale, posthog }: WeekSource): OpenWeek[] {
    const total = posthog?.length ?? accounts.length;
    const label = new Intl.DateTimeFormat(LANGUAGES[locale].date, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    });
    return Array.from({ length: total }, (_, index) => {
        const end = computedAt - (total - 1 - index) * WEEK_MS;
        const week = posthog?.[index];
        return {
            accounts: accounts[index] ?? 0,
            countries: week?.countries ?? 0,
            end,
            entries: week?.entries ?? 0,
            label: label.format(end),
            people: week?.people ?? 0,
        };
    });
}

export function visibleWeeks(weeks: readonly OpenWeek[], posthog: boolean): OpenWeek[] {
    const first = weeks.findIndex((week) =>
        posthog ? week.people > 0 || week.entries > 0 || week.countries > 0 : week.accounts > 0
    );
    return first === -1 ? [] : weeks.slice(first);
}
