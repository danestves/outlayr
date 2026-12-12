import { entryLook } from "@outlayr/money/ledger-log";
import { wallNoon } from "@outlayr/money/ledger-zone";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { Badge } from "panelui-web/badge";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile, MerchantTile } from "@/components/ledger/tiles";
import { NEUTRAL_COLOR } from "@/lib/dashboard-series-ledger";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { photoSrc } from "@/lib/photo-src";
import type { Candidate, lastPriceChange, Seed } from "@/lib/recurring";

import { useCategoryName } from "../home/format";

export const CELL = "h-14 px-3 py-0 align-middle first:ps-4 last:pe-3";
export const HEAD = "text-app-caption! h-8 px-3 font-medium whitespace-nowrap first:ps-4 last:pe-3";
export const FIGURE = "dash-figure whitespace-nowrap";
export const MUTED = "text-muted-foreground whitespace-nowrap";

/** The newest entry a candidate was spotted from, which lends it its look. */
export const candidateDoc = (ledger: Ledger, candidate: Candidate) => {
    const id = candidate.entries.at(0)?.id;
    return ledger.books.transactions.find((row) => row.localId === id);
};

type TileSeed = Pick<Seed, "categoryId" | "customColor" | "emoji" | "icon" | "imageColor" | "imageKey">;

export function ScheduleTile({ name, seed, size = "lg" }: { name: string; seed: TileSeed; size?: "lg" | "md" | "xl" }) {
    const { ledger } = useDashboard();
    const category = ledger.books.categories.find((row) => row.localId === seed.categoryId);
    const look = entryLook(seed, category);
    if (look.icon || look.emoji) {
        return <LookTile look={look} plain size={size} />;
    }
    return <MerchantTile imageUrl={photoSrc(look.imageKey)} name={name || "?"} size={size} />;
}

export function CandidateTile({ candidate, size = "lg" }: { candidate: Candidate; size?: "lg" | "md" | "xl" }) {
    const { ledger } = useDashboard();
    const doc = candidateDoc(ledger, candidate);
    const seed = doc ?? {
        categoryId: candidate.categoryId,
        customColor: null,
        emoji: null,
        icon: null,
        imageColor: null,
        imageKey: null,
    };
    return <ScheduleTile name={candidate.name} seed={seed} size={size} />;
}

export function useAccountName() {
    const { ledger } = useDashboard();
    return (id: string | null) =>
        id === null ? "" : (ledger.books.accounts.find((row) => row.localId === id)?.name ?? "");
}

/** What a charge reads as in a table: a minus on spending, a plus on income. */
export function useChargeMoney() {
    const { ledger } = useDashboard();
    const { money } = useDisplayFormat();
    return {
        always: (amount: number) => money(amount, ledger.currency, "always"),
        plain: (amount: number) => money(amount, ledger.currency),
        signed: (amount: number, income: boolean) => money(income ? amount : -amount, ledger.currency, "always"),
    };
}

// Intl formatters cost more to build than the strings they print, and the locale fixes them for the session.
const dayFormats = (date: string) => {
    const dated = date === "en-GB" ? "en-US" : date;
    const short = new Intl.DateTimeFormat(dated, { day: "numeric", month: "short", timeZone: "UTC" });
    const year = new Intl.DateTimeFormat(dated, {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
        year: "numeric",
    });
    const month = new Intl.DateTimeFormat(date, { month: "long", timeZone: "UTC" });
    const monthYear = new Intl.DateTimeFormat(date, { month: "long", timeZone: "UTC", year: "numeric" });
    const monthShort = new Intl.DateTimeFormat(dated, { month: "short", timeZone: "UTC" });
    const monthShortYear = new Intl.DateTimeFormat(dated, { month: "short", timeZone: "UTC", year: "numeric" });
    const weekday = new Intl.DateTimeFormat(date, { timeZone: "UTC", weekday: "long" });
    const weekdayShort = new Intl.DateTimeFormat(date, { timeZone: "UTC", weekday: "short" });
    const cap = (text: string) => `${text.charAt(0).toLocaleUpperCase(date)}${text.slice(1)}`;
    return {
        /** "Nov 22", with the year once it is not this one. */
        day: (day: string, today: string) =>
            (day.slice(0, 4) === today.slice(0, 4) ? short : year).format(wallNoon(day)),
        month: (key: string) => cap(month.format(wallNoon(`${key}-15`))),
        monthShort: (key: string, today: string) =>
            (key.slice(0, 4) === today.slice(0, 4) ? monthShort : monthShortYear).format(wallNoon(`${key}-15`)),
        monthYear: (key: string) => cap(monthYear.format(wallNoon(`${key}-15`))),
        weekday: (day: string) => weekday.format(wallNoon(day)),
        weekdayShort: (day: string) => cap(weekdayShort.format(wallNoon(day))),
    };
};

type DayFormats = ReturnType<typeof dayFormats>;

const DAY_FORMATS = new Map<string, DayFormats>();

export function useDay() {
    const { locale } = useLocale();
    const { date } = LANGUAGES[locale];
    const known = DAY_FORMATS.get(date);
    if (known !== undefined) {
        return known;
    }
    const made = dayFormats(date);
    DAY_FORMATS.set(date, made);
    return made;
}

const ORDINAL = new Map([
    ["few", "rd"],
    ["one", "st"],
    ["two", "nd"],
]);

const ORDINALS = new Intl.PluralRules("en-US", { type: "ordinal" });

export function useRepeatText() {
    const { repeat } = useIntlayer("dashboard-recurring");
    const { locale } = useLocale();
    const days = useDay();
    const short = (type: number, every: number) => {
        const count = String(every);
        if (type === RECURRING_TYPE.daily) {
            return every === 1 ? repeat.daily.value : repeat.everyDays({ count }).value;
        }
        if (type === RECURRING_TYPE.weekly) {
            return every === 1 ? repeat.weekly.value : repeat.everyWeeks({ count }).value;
        }
        if (type === RECURRING_TYPE.yearly) {
            return every === 1 ? repeat.yearly.value : repeat.everyYears({ count }).value;
        }
        return every === 1 ? repeat.monthly.value : repeat.everyMonths({ count }).value;
    };
    const word = (type: number, every: number) => {
        if (every !== 1) {
            return short(type, every).toLocaleLowerCase(locale);
        }
        if (type === RECURRING_TYPE.daily) {
            return repeat.dailyWord.value;
        }
        if (type === RECURRING_TYPE.weekly) {
            return repeat.weeklyWord.value;
        }
        return type === RECURRING_TYPE.yearly ? repeat.yearlyWord.value : repeat.monthlyWord.value;
    };
    const everyText = (type: number, every: number) => {
        if (every !== 1) {
            return short(type, every);
        }
        if (type === RECURRING_TYPE.daily) {
            return repeat.long.day.value;
        }
        if (type === RECURRING_TYPE.weekly) {
            return repeat.long.week.value;
        }
        return type === RECURRING_TYPE.yearly ? repeat.long.year.value : repeat.long.month.value;
    };
    /** "Every month, on the 22nd", read off the day the chain lands on. */
    const long = (type: number, every: number, day: string) => {
        const each = everyText(type, every);
        if (type === RECURRING_TYPE.daily) {
            return each;
        }
        if (type === RECURRING_TYPE.weekly) {
            return repeat.long.onWeekday({ every: each, weekday: days.weekday(day) }).value;
        }
        const date = Number(day.slice(8, 10));
        const english = locale === "en";
        const dayText =
            type === RECURRING_TYPE.yearly
                ? days.day(day, day)
                : `${date}${english ? (ORDINAL.get(ORDINALS.select(date)) ?? "th") : ""}`;
        return repeat.long.onDay({ day: dayText, every: each }).value;
    };
    return { everyText, long, short, word };
}

// `ledger.categories` only holds categories with a past entry,
// so a schedule that starts later would read as uncategorized.
export function useCategoryLook() {
    const { ledger } = useDashboard();
    const categoryName = useCategoryName();
    const { categories } = ledger.books;
    return (id: string | null) => {
        const row = id === null ? undefined : categories.find((it) => it.localId === id && it.deletedAt === null);
        if (!row) {
            return null;
        }
        const parent = row.parentId ? categories.find((it) => it.localId === row.parentId) : undefined;
        return {
            color: row.color ?? parent?.color ?? NEUTRAL_COLOR,
            id: row.localId,
            name: categoryName({ id: row.localId, name: row.name ?? "" }),
        };
    };
}

export function CategoryBadge({ id }: { id: string | null }) {
    const look = useCategoryLook();
    const { test } = useIntlayer("dashboard-rules");
    const found = look(id);
    if (!found) {
        return (
            <span className="text-muted-foreground text-app-label block max-w-full min-w-0 truncate">
                {test.noCategory}
            </span>
        );
    }
    return (
        <Badge
            className="text-app-caption! h-6 max-w-full min-w-0 gap-1.5 overflow-hidden rounded-md px-2 font-medium"
            variant="outline"
        >
            <i className="size-1.5 flex-none rounded-full" style={{ backgroundColor: found.color }} />
            <span className="min-w-0 truncate">{found.name}</span>
        </Badge>
    );
}

export function PriceChip({
    change,
    income,
}: {
    change: NonNullable<ReturnType<typeof lastPriceChange>>;
    income: boolean;
}) {
    const { money } = useDisplayFormat();
    const worse = income ? change.change < 0 : change.change > 0;
    return (
        <span
            className={`text-app-caption rounded-md px-2 py-0.5 font-medium ${worse ? "bg-destructive/12 text-destructive" : "bg-app-income/12 text-app-income"}`}
        >
            {money(change.change, change.currency, "always")}
        </span>
    );
}

export function Row({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className="text-app-label flex min-h-9.5 items-center gap-3 border-b">
            <span className="text-muted-foreground">{label}</span>
            <span className="ml-auto flex min-w-0 items-center gap-2 text-right">{children}</span>
        </div>
    );
}

export function Section({ children, right, title }: { children: ReactNode; right?: ReactNode; title: ReactNode }) {
    return (
        <section className="mt-4">
            <div className="mb-1.5 flex items-baseline gap-2">
                <h3 className="text-muted-foreground text-app-caption">{title}</h3>
                {right ? (
                    <span className="dash-figure text-muted-foreground text-app-caption ms-auto">{right}</span>
                ) : null}
            </div>
            {children}
        </section>
    );
}
