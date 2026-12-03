import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { wallNoon } from "@outlayr/money/ledger-zone";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLayoutMirror } from "@outlayr/shared/lifecycle";
import { Button } from "panelui-web/button";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { FocusEvent, KeyboardEvent, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { titled, useDateFormat, useWeekLetters } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { shiftPeriodKey } from "@/lib/dashboard-series-period";
import { addDays } from "@/lib/ledger";
import { addMonthsClamped } from "@/lib/typed-day";

const WEEK = 7;
const MONTHS = 12;

// The range popup shows one month under `sm`, two beside it above.
const NARROW = "(max-width: 639px)";

function subscribeNarrow(onChange: () => void) {
    const query = window.matchMedia(NARROW);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

const narrowNow = () => window.matchMedia(NARROW).matches;

function useNarrow() {
    return useSyncExternalStore(subscribeNarrow, narrowNow, () => false);
}

const daysInMonthKey = (month: string) => {
    const [year = 0, number = 1] = month.split("-").map(Number);
    const cursor = new Date(0);
    cursor.setUTCFullYear(year, number, 0);
    return cursor.getUTCDate();
};

export function monthGrid(month: string, firstWeekday: number) {
    const first = `${month}-01`;
    const count = daysInMonthKey(month);
    const lead = (new Date(wallNoon(first)).getUTCDay() - firstWeekday + WEEK + 1) % WEEK;
    return {
        days: Array.from({ length: count }, (_, index) => addDays(first, index)),
        lead: Array.from({ length: lead }, (_, index) => addDays(first, index - lead)),
    };
}

export function calendarCells(month: string, firstWeekday: number) {
    const { days, lead } = monthGrid(month, firstWeekday);
    const cells = [...lead, ...days];
    const tail = (WEEK - (cells.length % WEEK)) % WEEK;
    return {
        days,
        cells: [
            ...cells,
            ...Array.from({ length: tail }, (_, index) => addDays(days.at(-1) ?? `${month}-01`, index + 1)),
        ],
    };
}

const isWeekend = (column: number, firstWeekday: number) => {
    const weekday = (firstWeekday - 1 + column) % WEEK;
    return weekday === 0 || weekday === WEEK - 1;
};

export interface RangeDraft {
    end: "from" | "to";
    from: string;
    to: string;
}

export function bandOf(day: string, { from, to }: Pick<RangeDraft, "from" | "to">) {
    if (from === to || day < from || day > to) {
        return "";
    }
    if (day === from) {
        return "bg-linear-to-r from-transparent from-50% to-app-count to-50%";
    }
    return day === to ? "bg-linear-to-l from-transparent from-50% to-app-count to-50%" : "bg-app-count";
}

interface RangeMonthProps {
    draft: Pick<RangeDraft, "from" | "to">;
    max?: string;
    min?: string;
    month: string;
    onPick: (day: string) => void;
}

export function Month({ draft, max, min, month, onPick }: RangeMonthProps) {
    const { ledger } = useDashboard();
    const date = useDateFormat();
    const letters = useWeekLetters(ledger.firstWeekday);
    const { days, lead } = monthGrid(month, ledger.firstWeekday);
    const last = max ?? ledger.today;
    const first = min;
    const weekend = (index: number) => (isWeekend(index % WEEK, ledger.firstWeekday) ? "bg-app-hover" : "");
    return (
        <div className="dash-figure text-app-label grid grid-cols-7">
            {letters.map((letter, index) => (
                <span
                    aria-hidden
                    className={`text-muted-foreground text-app-micro flex h-8 items-center justify-center ${weekend(index)}`}
                    key={`${letter}-${index}`}
                >
                    {letter}
                </span>
            ))}
            {lead.map((day, index) => (
                <span
                    aria-hidden
                    className={`text-muted-foreground/50 flex h-8 items-center justify-center ${weekend(index)}`}
                    key={day}
                >
                    {Number(day.slice(8))}
                </span>
            ))}
            {days.map((day, index) => {
                const edge = day === draft.from || day === draft.to;
                const band = bandOf(day, draft);
                return (
                    <span
                        className={`flex h-8 items-center justify-center ${band || weekend(lead.length + index)}`}
                        key={day}
                    >
                        <button
                            aria-label={date.full(day)}
                            aria-pressed={edge}
                            className={`disabled:text-muted-foreground/40 size-8 rounded-full ${edge ? "bg-app-tint text-app-on-tint" : "enabled:hover:bg-app-hover"}`}
                            disabled={day > last || (first !== undefined && day < first)}
                            onClick={() => onPick(day)}
                            type="button"
                        >
                            {Number(day.slice(8))}
                        </button>
                    </span>
                );
            })}
        </div>
    );
}

export function Calendar({
    draft,
    max,
    min,
    onPick,
}: {
    draft: RangeDraft;
    max?: string;
    min?: string;
    onPick: (day: string) => void;
}) {
    const { ledger } = useDashboard();
    const date = useDateFormat();
    const copy = useIntlayer("dashboard").filters.range;
    const { locale } = useLocale();
    const narrow = useNarrow();
    const thisMonth = (max ?? ledger.today).slice(0, 7);
    const [shown, setShown] = useState(() => (draft.to || draft.from || max || ledger.today).slice(0, 7));
    const months = narrow ? [shown] : [shiftPeriodKey(shown, -1), shown];
    return (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {months.map((month, index) => {
                const first = index === 0;
                const last = index === months.length - 1;
                return (
                    <div key={index}>
                        <div className="relative flex h-8 items-center justify-center">
                            {first ? (
                                <Button
                                    aria-label={copy.previousMonth.value}
                                    className="absolute start-0"
                                    onClick={() => setShown(shiftPeriodKey(shown, -1))}
                                    size="icon-sm"
                                    variant="ghost"
                                >
                                    <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
                                </Button>
                            ) : null}
                            {last ? (
                                <Button
                                    aria-label={copy.nextMonth.value}
                                    className="absolute end-0"
                                    disabled={shown >= thisMonth}
                                    onClick={() => setShown(shiftPeriodKey(shown, 1))}
                                    size="icon-sm"
                                    variant="ghost"
                                >
                                    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
                                </Button>
                            ) : null}
                            <span className="text-app-label font-medium">{titled(date.monthYear(month), locale)}</span>
                        </div>
                        <Month draft={draft} max={max} min={min} month={month} onPick={onPick} />
                    </div>
                );
            })}
        </div>
    );
}

const clamp = (day: string, min?: string, max?: string) => {
    if (min !== undefined && day < min) {
        return min;
    }
    return max !== undefined && day > max ? max : day;
};

const dayClass = (selected: boolean, muted: boolean) => {
    if (selected) {
        return "bg-app-tint text-app-on-tint";
    }
    return muted ? "text-app-muted opacity-55 enabled:hover:bg-app-hover" : "enabled:hover:bg-app-hover";
};

export function SingleCalendar({
    focusToken,
    footer,
    max,
    min,
    month,
    onMonth,
    onPick,
    value,
}: {
    focusToken: number;
    footer?: ReactNode;
    max?: string;
    min?: string;
    month: string;
    onMonth: (month: string) => void;
    onPick: (day: string) => void;
    value: string | null;
}) {
    const { ledger } = useDashboard();
    const date = useDateFormat();
    const copy = useIntlayer("dashboard").filters.range;
    const { locale } = useLocale();
    const letters = useWeekLetters(ledger.firstWeekday);
    const [view, setView] = useState<"day" | "month">("day");
    const [cursor, setCursor] = useState(() => value ?? ledger.today);
    const [cursorMonth, setCursorMonth] = useState(month);
    const grid = useRef<HTMLDivElement>(null);
    const wanted = useRef(false);
    const cells = calendarCells(month, ledger.firstWeekday);
    const weeks = Array.from({ length: Math.ceil(cells.cells.length / WEEK) }, (_, index) =>
        cells.cells.slice(index * WEEK, index * WEEK + WEEK)
    );
    const { today } = ledger;
    const blocked = (day: string) => (min !== undefined && day < min) || (max !== undefined && day > max);
    const enabledIn = (preferred: readonly (string | null)[]) =>
        preferred.find((day): day is string => day !== null && day.slice(0, 7) === month && !blocked(day)) ??
        cells.days.find((day) => !blocked(day)) ??
        null;
    const shownDay = enabledIn([cursor, value, today]);
    const monthNames = useMemo(
        () =>
            Array.from({ length: MONTHS }, (_, index) =>
                new Intl.DateTimeFormat(LANGUAGES[locale].date, { month: "short", timeZone: "UTC" })
                    .format(wallNoon(`${month.slice(0, 4)}-${String(index + 1).padStart(2, "0")}-15`))
                    .replace(".", "")
            ),
        [locale, month]
    );
    const focusDay = (day: string) => {
        // The cursor already there means no render, so a pending request would fire on a later month change.
        if (day === cursor) {
            grid.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
            return;
        }
        wanted.current = true;
        setCursor(day);
    };
    useLayoutMirror([focusToken], () => {
        if (focusToken === 0) {
            return;
        }
        const day = enabledIn([value, cursor, today]);
        if (day === null) {
            return;
        }
        focusDay(day);
    });
    // Move the cursor into the shown month during render, so no effect copies the prop into state.
    if (cursorMonth !== month) {
        const day = enabledIn([cursor, value, today]);
        setCursorMonth(month);
        if (day !== null && day !== cursor) {
            setCursor(day);
        }
    }
    useLayoutMirror([cursor, month], () => {
        if (!wanted.current) {
            return;
        }
        wanted.current = false;
        grid.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
    });
    const step = (day: string) => {
        const next = clamp(day, min, max);
        if (next.slice(0, 7) !== month) {
            onMonth(next.slice(0, 7));
        }
        focusDay(next);
    };
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const weekStart = ledger.firstWeekday - 1;
        const offset = (new Date(wallNoon(cursor)).getUTCDay() - weekStart + WEEK) % WEEK;
        let next: string | undefined;
        switch (event.key) {
            case "ArrowLeft": {
                next = addDays(cursor, -1);
                break;
            }
            case "ArrowRight": {
                next = addDays(cursor, 1);
                break;
            }
            case "ArrowDown": {
                next = addDays(cursor, WEEK);
                break;
            }
            case "ArrowUp": {
                next = addDays(cursor, -WEEK);
                break;
            }
            case "Home": {
                next = addDays(cursor, -offset);
                break;
            }
            case "End": {
                next = addDays(cursor, WEEK - 1 - offset);
                break;
            }
            case "PageDown": {
                next = addMonthsClamped(cursor, event.shiftKey ? MONTHS : 1);
                break;
            }
            case "PageUp": {
                next = addMonthsClamped(cursor, event.shiftKey ? -MONTHS : -1);
                break;
            }
            default: {
                break;
            }
        }
        if (next !== undefined) {
            event.preventDefault();
            step(next);
            return;
        }
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onPick(cursor);
        }
    };
    const outside = (day: string) => day.slice(0, 7) !== month;
    const onGridFocus = (event: FocusEvent<HTMLDivElement>) => {
        const day = event.target instanceof HTMLElement ? event.target.dataset.day : undefined;
        if (day !== undefined && day !== cursor) {
            setCursor(day);
        }
    };
    return (
        <div className="w-68 px-3 pt-2.5 pb-3">
            <div className="flex h-8 items-center justify-between">
                <button
                    className="rounded-app-sm text-app-label hover:bg-app-hover inline-flex h-7 items-center gap-1 px-1.5 font-medium"
                    onClick={() => setView(view === "day" ? "month" : "day")}
                    type="button"
                >
                    {titled(date.monthYear(month), locale)}
                    <HugeiconsIcon icon={ArrowDown01Icon} size={12} />
                </button>
                <div className="flex gap-0.5">
                    <Button
                        aria-label={view === "month" ? copy.previousYear.value : copy.previousMonth.value}
                        className="size-7"
                        onClick={() => onMonth(shiftPeriodKey(month, view === "month" ? -MONTHS : -1))}
                        size="icon-sm"
                        variant="ghost"
                    >
                        <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} />
                    </Button>
                    <Button
                        aria-label={view === "month" ? copy.nextYear.value : copy.nextMonth.value}
                        className="size-7"
                        onClick={() => onMonth(shiftPeriodKey(month, view === "month" ? MONTHS : 1))}
                        size="icon-sm"
                        variant="ghost"
                    >
                        <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} />
                    </Button>
                </div>
            </div>
            {view === "month" ? (
                <div className="mt-1 grid grid-cols-3 gap-1">
                    {monthNames.map((name, index) => {
                        const key = `${month.slice(0, 4)}-${String(index + 1).padStart(2, "0")}`;
                        const picked = key === month;
                        return (
                            <button
                                className={`rounded-app-sm text-app-label h-10 ${picked ? "bg-app-tint text-app-on-tint" : "hover:bg-app-hover"}`}
                                key={key}
                                onClick={() => {
                                    onMonth(key);
                                    setView("day");
                                }}
                                type="button"
                            >
                                {name}
                            </button>
                        );
                    })}
                </div>
            ) : (
                <div className="dash-figure text-app-label mt-1">
                    <div aria-hidden className="grid grid-cols-7">
                        {letters.map((letter, index) => (
                            <span
                                className="text-app-muted text-app-micro flex h-6 items-center justify-center"
                                key={`${letter}-${index}`}
                            >
                                {letter}
                            </span>
                        ))}
                    </div>
                    <div
                        className="grid grid-cols-7"
                        onFocus={onGridFocus}
                        onKeyDown={onKeyDown}
                        ref={grid}
                        role="grid"
                        tabIndex={-1}
                    >
                        {weeks.map((week) => (
                            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a table element cannot take role grid.
                            <div className="contents" key={week[0]} role="row">
                                {week.map((day) => {
                                    const selected = day === value;
                                    const current = day === today;
                                    const muted = outside(day);
                                    const disabled = blocked(day);
                                    return (
                                        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a table element cannot take role grid.
                                        <div aria-selected={selected} className="contents" key={day} role="gridcell">
                                            <button
                                                aria-label={date.full(day)}
                                                aria-pressed={selected}
                                                className={`relative flex size-8 items-center justify-center rounded-full disabled:opacity-35 ${dayClass(selected, muted)} ${current ? "font-semibold" : ""}`}
                                                data-day={day}
                                                disabled={disabled}
                                                onClick={() => onPick(day)}
                                                tabIndex={day === shownDay ? 0 : -1}
                                                type="button"
                                            >
                                                {Number(day.slice(8))}
                                                {current ? (
                                                    <span className="bg-app-tint absolute -bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full" />
                                                ) : null}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            )}
            {footer ? <div className="text-app-caption text-app-muted mt-1 border-t pt-2.5">{footer}</div> : null}
        </div>
    );
}
