import { Popover } from "@base-ui/react/popover";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { wallNoon } from "@outlayr/money/ledger-zone";
import { useEventListener, useLatest, useWhen } from "@outlayr/shared/lifecycle";
import { useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { flushSync } from "react-dom";
import { useLocale } from "react-intlayer";

import { titled, useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { SingleCalendar } from "@/components/ui/calendar";
import { useFieldWords } from "@/components/ui/field-words";
import { clockOf, daysBetween } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { dayLexicon, dayPresets, formatDayInput, parseDay, parseDayTime, readDayDraft } from "@/lib/typed-day";
import type { DayLexicon, DayPreset, DayTimeParse, Lean } from "@/lib/typed-day";

const POPUP =
    "app-shell ph-no-capture transition-none bg-app-float border border-app-rule rounded-app-lg shadow-(--shadow-app-popover) flex max-h-(--available-height) w-max max-w-[calc(100vw-2rem)] flex-col overflow-y-auto overscroll-contain sm:flex-row";
const BOX =
    "@container group flex h-app-control w-full items-center gap-2 overflow-hidden rounded-app-sm border border-app-rule bg-app-input px-3 text-start shadow-(--shadow-app-panel) transition-none hover:border-app-strong focus-visible:border-app-tint focus-visible:ring-3 focus-visible:ring-app-tint/22 data-popup-open:border-app-tint data-popup-open:ring-3 data-popup-open:ring-app-tint/22 disabled:pointer-events-none disabled:opacity-50";
const QUIET =
    "inline-flex h-7 w-auto items-center gap-1.5 rounded-app-sm px-2 text-app-label font-normal hover:bg-app-hover focus-visible:ring-3 focus-visible:ring-app-tint/22 disabled:opacity-50";

interface DateFieldBase {
    ariaLabel?: string;
    disabled?: boolean;
    footer?: ReactNode;
    invalid?: boolean;
    label?: string;
    labelledBy?: string;
    max?: string;
    min?: string;
    note?: string;
    onDateTime?: (day: string, minute: number | null) => void;
    onInvalid?: (invalid: boolean) => void;
    quiet?: boolean;
    rail?: boolean;
    time?: number | null;
    trailing?: boolean;
}

interface RequiredDateField extends DateFieldBase {
    onValue: (day: string) => void;
    optional?: false;
    value: string;
}

interface OptionalDateField extends DateFieldBase {
    onValue: (day: string | null) => void;
    optional: true;
    value: string | null;
}

export type DateFieldProps = RequiredDateField | OptionalDateField;

const reasonText = (reason: ParseReason, lexicon: DayLexicon) => {
    const { words } = lexicon;
    if (reason === "noSuchDay") {
        return words.noSuchDay;
    }
    if (reason === "required") {
        return words.required;
    }
    return reason === "outOfBounds" ? words.outOfBounds : words.unreadable;
};

const leanOf = (min: string | undefined, today: string): Lean => (min !== undefined && min > today ? "future" : "past");

const monthOf = (value: string | null, min: string | undefined, today: string) =>
    (value ?? (min !== undefined && min > today ? min : today)).slice(0, 7);

const shortDay = (day: string, lexicon: DayLexicon) =>
    `${new Intl.DateTimeFormat(lexicon.dateLocale, { timeZone: "UTC", weekday: "short" })
        .format(wallNoon(day))
        .replace(".", "")} ${Number(day.slice(8))}`;

type ParseReason = "unreadable" | "noSuchDay" | "outOfBounds" | "required";
type DateFormat = ReturnType<typeof useDateFormat>;

const previewOf = (
    parsed: ReturnType<typeof parseDay> | DayTimeParse | null,
    reason: ParseReason | null,
    date: DateFormat,
    clockTime: (time: string) => string,
    lexicon: DayLexicon
) => {
    if (parsed?.kind === "dayTime") {
        return parsed.minute === null
            ? date.weekday(parsed.day)
            : `${date.weekday(parsed.day)}, ${clockTime(clockOf(parsed.minute))}`;
    }
    if (parsed?.kind === "day") {
        return date.weekday(parsed.day);
    }
    return reason === null ? null : reasonText(reason, lexicon);
};

const relativeOf = (day: string, today: string, locale: string) => {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    const days = daysBetween(today, day);
    if (Math.abs(days) < 31) {
        return titled(rtf.format(days, "day"), locale);
    }
    if (Math.abs(days) < 365) {
        return titled(rtf.format(Math.round(days / 30), "month"), locale);
    }
    return titled(rtf.format(Math.round(days / 365), "year"), locale);
};

const MUTED_VALUE = "text-app-body text-app-muted grow shrink-0 truncate";
const QUIET_VALUE = "text-app-body grow shrink-0 truncate font-mono tabular-nums";
const SHOWN_VALUE = "text-app-body text-app-ink grow shrink-0 truncate font-mono tabular-nums";

const displayOf = ({
    clockTime,
    date,
    quiet,
    time,
    today,
    value,
    words,
}: {
    clockTime: (time: string) => string;
    date: DateFormat;
    quiet: boolean;
    time: number | null | undefined;
    today: string;
    value: string | null;
    words: DayLexicon["words"];
}) => {
    if (value === null) {
        return { display: words.noDate, displayClass: MUTED_VALUE };
    }
    const quietValue = `${value === today ? words.presets.today : date.day(value)}${
        time === undefined || time === null ? "" : `, ${clockTime(clockOf(time))}`
    }`;
    return quiet
        ? { display: quietValue, displayClass: QUIET_VALUE }
        : {
              display: value.slice(0, 4) === today.slice(0, 4) ? date.day(value) : date.full(value),
              displayClass: SHOWN_VALUE,
          };
};

const sideOf = (quiet: boolean, note: string | undefined, relative: string | null): ReactNode => {
    if (quiet) {
        return null;
    }
    const text = note !== undefined && note !== "" ? note : relative;
    if (text === null) {
        return null;
    }
    // The date keeps its width; the tag appears only when the trigger is wide enough for both.
    return (
        <span className="hidden min-w-0 overflow-hidden @min-[13rem]:block">
            <span className="text-app-label text-app-muted block truncate">{text}</span>
        </span>
    );
};

const railDateOf = (day: string, key: DayPreset["key"], lexicon: DayLexicon, date: DateFormat) =>
    key === "today" || key === "yesterday" ? shortDay(day, lexicon) : date.day(day);

const onRailKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
        return;
    }
    event.preventDefault();
    const items = [...(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const current = items.indexOf(event.currentTarget);
    const next = event.key === "ArrowDown" ? current + 1 : current - 1;
    items[(next + items.length) % items.length]?.focus();
};

const presetLabel = (key: DayPreset["key"], lexicon: DayLexicon, locale: string) => {
    const word = lexicon.words.presets[key];
    return key === "today" || key === "yesterday" ? titled(word, locale) : word;
};

export function DateField(props: DateFieldProps) {
    const {
        disabled,
        footer,
        invalid,
        label,
        labelledBy,
        max,
        min,
        note,
        onDateTime,
        onInvalid,
        quiet,
        rail = true,
        time,
        trailing,
    } = props;
    const { ledger } = useDashboard();
    const { locale } = useLocale();
    const words = useFieldWords();
    const lexicon = useMemo(() => dayLexicon(locale, words), [locale, words]);
    const date = useDateFormat();
    const { clockTime } = useDisplayFormat();
    const typedId = useId();
    const labelId = useId();
    const valueId = useId();
    const input = useRef<HTMLInputElement>(null);
    const typedOpen = useRef(false);
    const popup = useRef<HTMLDivElement>(null);
    const skipBlur = useRef(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const typedFrom = useRef<string | null>(null);
    const dirty = useRef(false);
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState("");
    const [rejected, setRejected] = useState(false);
    const [focusToken, setFocusToken] = useState(0);
    const [focusReason, setFocusReason] = useState<ParseReason | null>(null);
    const lean = leanOf(min, ledger.today);
    const { value } = props;
    const labelText = label ?? props.ariaLabel;
    const nameId = labelledBy ?? (labelText === undefined ? undefined : labelId);
    const [month, setMonth] = useState(() => monthOf(value, min, ledger.today));
    const presets = dayPresets({
        firstDayOfMonth: ledger.firstDayOfMonth,
        lean,
        max,
        min,
        optional: props.optional === true,
        today: ledger.today,
    });
    const parse = (text: string): ReturnType<typeof parseDay> | DayTimeParse => {
        if (onDateTime !== undefined) {
            return parseDayTime(text, { lean, lexicon, max, min, today: ledger.today });
        }
        return parseDay(text, { lean, lexicon, max, min, today: ledger.today });
    };
    const parsed = typed === "" ? null : parse(typed);
    const preview = previewOf(parsed, focusReason, date, clockTime, lexicon);
    const draftOf = (text: string) =>
        readDayDraft(text, {
            allowsTime: onDateTime !== undefined,
            context: { lean, lexicon, max, min, today: ledger.today },
            optional: props.optional === true,
        });
    const settleDraft = () => {
        // An untouched value may sit below a minimum that only new text has to respect.
        if (!dirty.current) {
            setRejected(false);
            setFocusReason(null);
            onInvalid?.(false);
            return true;
        }
        const read = draftOf(typed);
        if (read.kind === "invalid") {
            setRejected(true);
            setFocusReason(read.reason);
            onInvalid?.(true);
            return false;
        }
        // The parent's onValue can save at once, so its invalid flag must clear before that runs.
        dirty.current = false;
        setRejected(false);
        setFocusReason(null);
        onInvalid?.(false);
        if (read.kind === "empty") {
            if (props.optional) {
                props.onValue(null);
            }
        } else if (onDateTime === undefined) {
            props.onValue(read.day);
        } else {
            onDateTime(read.day, read.minute ?? time ?? null);
        }
        return true;
    };
    const settleLatest = useLatest(settleDraft);
    // A press on the submit button must settle the draft in this event, before the click reads the form.
    useWhen(open, () => {
        const onDown = (event: PointerEvent) => {
            const { target } = event;
            if (target instanceof Node && (popup.current?.contains(target) || trigger.current?.contains(target))) {
                return;
            }
            settleLatest.current();
        };
        document.addEventListener("pointerdown", onDown, true);
        return () => document.removeEventListener("pointerdown", onDown, true);
    });
    // A native listener on the form runs before the event reaches React's root, so stopping it there
    // keeps onSubmit from saving a date the field refused. Capture runs before any bubble handler.
    useEventListener(
        (listener) => {
            const form = trigger.current?.closest("form");
            if (form === null || form === undefined) {
                return () => undefined;
            }
            form.addEventListener("submit", listener, true);
            return () => form.removeEventListener("submit", listener, true);
        },
        (event: Event) => {
            if (disabled || !dirty.current) {
                return;
            }
            const read = draftOf(typed);
            if (read.kind === "invalid") {
                event.preventDefault();
                event.stopPropagation();
                setRejected(true);
                setFocusReason(read.reason);
                onInvalid?.(true);
                setOpen(true);
                input.current?.focus();
                return;
            }
            // The parent's onSubmit runs later in this same dispatch, so the draft must land before it reads.
            let settled = false;
            flushSync(() => {
                settled = settleDraft();
            });
            if (!settled) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
    );
    const accept = (day: string | null, minute?: number) => {
        skipBlur.current = true;
        dirty.current = false;
        // The parent's onValue can save at once, so its invalid flag must clear before that runs.
        setRejected(false);
        setFocusReason(null);
        onInvalid?.(false);
        if (day === null) {
            if (props.optional) {
                props.onValue(null);
            }
            setOpen(false);
            return;
        }
        if (onDateTime === undefined) {
            props.onValue(day);
        } else {
            onDateTime(day, minute ?? time ?? null);
        }
        setOpen(false);
    };
    const openWith = (next: boolean, details?: { reason?: string }) => {
        const reason = details?.reason;
        if (!next) {
            // Every dismissal but Escape commits the typed date, exactly like Enter.
            const leaving =
                reason === undefined ||
                reason === "focus-out" ||
                reason === "outside-press" ||
                reason === "trigger-press";
            if (reason === "escape-key") {
                skipBlur.current = true;
                dirty.current = false;
                setTyped(value === null ? "" : formatDayInput(value, lexicon));
                setRejected(false);
                setFocusReason(null);
                onInvalid?.(false);
            } else if (leaving && !settleDraft()) {
                // Unreadable text stays in the open field, with its hint, until it is fixed or Escaped.
                return;
            }
            setOpen(false);
            return;
        }
        if (open) {
            // Unreadable text keeps the field open; coming back through the trigger must not reset it.
            input.current?.focus();
            return;
        }
        skipBlur.current = false;
        dirty.current = false;
        // A token left from the last open would move focus into the grid as the calendar remounts.
        setFocusToken(0);
        setOpen(true);
        setTyped(value === null ? "" : formatDayInput(value, lexicon));
        setRejected(false);
        setFocusReason(null);
        const opened = monthOf(value, min, ledger.today);
        typedFrom.current = opened;
        setMonth(opened);
    };
    useWhen(open, () => {
        const box = input.current;
        box?.focus();
        if (!typedOpen.current) {
            box?.select();
            return;
        }
        // Opened by a typed key: keep the caret after it so the next keys append.
        typedOpen.current = false;
        box?.setSelectionRange(box.value.length, box.value.length);
    });
    const onTyped = (text: string) => {
        skipBlur.current = false;
        dirty.current = true;
        setTyped(text);
        const read = draftOf(text);
        setRejected(read.kind === "invalid");
        onInvalid?.(read.kind === "invalid");
        const next = text === "" ? null : parse(text);
        if (next?.kind === "day" || next?.kind === "dayTime") {
            setFocusReason(null);
            setMonth(next.day.slice(0, 7));
            return;
        }
        // A half-typed date can read as a real one ("6/3/00"); an invalid end goes back to the month it started on.
        if (next?.kind === "invalid" && typedFrom.current !== null) {
            setMonth(typedFrom.current);
        }
        setFocusReason(read.kind === "invalid" ? read.reason : null);
    };
    const onTypedKey = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Escape") {
            // The input closes the popover itself, so the dialog around it must not also see this Escape.
            event.preventDefault();
            event.stopPropagation();
            openWith(false, { reason: "escape-key" });
            return;
        }
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setFocusToken((last) => last + 1);
            return;
        }
        if (event.key !== "Enter") {
            return;
        }
        event.preventDefault();
        if (settleDraft()) {
            setOpen(false);
        }
    };
    const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.metaKey || event.ctrlKey || event.altKey) {
            return;
        }
        if (event.key.length === 1 && event.key !== " ") {
            event.preventDefault();
            typedOpen.current = !open;
            openWith(true);
            onTyped(event.key);
            return;
        }
        if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
            event.preventDefault();
            openWith(true);
        }
    };
    const relative = value === null ? null : relativeOf(value, ledger.today, locale);
    const { display, displayClass } = displayOf({
        clockTime,
        date,
        quiet: quiet === true,
        time,
        today: ledger.today,
        value,
        words,
    });
    const side = sideOf(quiet === true, note, relative);
    return (
        <Popover.Root onOpenChange={openWith} open={open}>
            <div className="relative flex min-w-0">
                <Popover.Trigger
                    aria-invalid={invalid || rejected || undefined}
                    aria-labelledby={nameId === undefined ? undefined : `${nameId} ${valueId}`}
                    className={`${quiet ? QUIET : BOX} ${props.optional === true && value !== null && !quiet ? "pe-8" : ""}`}
                    disabled={disabled}
                    onKeyDown={onTriggerKey}
                    ref={trigger}
                    type="button"
                >
                    {labelText === undefined || labelledBy !== undefined ? null : (
                        <span className="sr-only" id={labelId}>
                            {labelText}
                        </span>
                    )}
                    {quiet || trailing ? null : (
                        <HugeiconsIcon className="text-app-muted flex-none" icon={Calendar03Icon} size={16} />
                    )}
                    <span className={displayClass} id={valueId}>
                        {display}
                    </span>
                    {quiet || !trailing ? null : (
                        <HugeiconsIcon className="text-app-muted ms-auto flex-none" icon={Calendar03Icon} size={16} />
                    )}
                    {side}
                </Popover.Trigger>
                {props.optional === true && value !== null && !quiet ? (
                    <button
                        aria-label={words.clear}
                        className="text-app-muted hover:text-app-ink absolute end-2 top-1/2 -translate-y-1/2"
                        onClick={(event) => {
                            event.stopPropagation();
                            skipBlur.current = true;
                            dirty.current = false;
                            setRejected(false);
                            setTyped("");
                            setFocusReason(null);
                            setOpen(false);
                            onInvalid?.(false);
                            props.onValue(null);
                        }}
                        type="button"
                    >
                        <HugeiconsIcon icon={Cancel01Icon} size={14} />
                    </button>
                ) : null}
            </div>
            <Popover.Portal>
                <Popover.Positioner align="start" className="z-60" sideOffset={4}>
                    <Popover.Popup className={POPUP} initialFocus={input} ref={popup}>
                        {rail ? (
                            <fieldset
                                aria-label={label}
                                className="border-app-rule order-2 m-0 w-full min-w-0 flex-none border-t p-1 sm:order-1 sm:w-max sm:max-w-64 sm:border-t-0 sm:border-r"
                            >
                                {presets.map((preset) => {
                                    const picked = preset.day === value;
                                    let railEnd: ReactNode = null;
                                    if (picked) {
                                        railEnd = (
                                            <span className="text-app-tint ms-auto flex-none">
                                                <HugeiconsIcon icon={Tick02Icon} size={14} />
                                            </span>
                                        );
                                    } else if (preset.day !== null) {
                                        railEnd = (
                                            <span className="text-app-caption text-app-muted ms-auto flex-none font-mono tabular-nums">
                                                {railDateOf(preset.day, preset.key, lexicon, date)}
                                            </span>
                                        );
                                    }
                                    return (
                                        <button
                                            className="rounded-app-sm text-app-label hover:bg-app-fill focus-visible:bg-app-fill flex min-h-8 w-full items-center gap-2 px-2 py-1.5 text-start"
                                            key={preset.key}
                                            onKeyDown={onRailKey}
                                            onClick={() => {
                                                if (preset.day === null) {
                                                    skipBlur.current = true;
                                                    dirty.current = false;
                                                    setRejected(false);
                                                    onInvalid?.(false);
                                                    if (props.optional) {
                                                        props.onValue(null);
                                                    }
                                                    setOpen(false);
                                                    return;
                                                }
                                                setMonth(preset.day.slice(0, 7));
                                                accept(preset.day);
                                            }}
                                            type="button"
                                        >
                                            <span className="min-w-0 flex-1 leading-tight">
                                                {presetLabel(preset.key, lexicon, locale)}
                                            </span>
                                            {railEnd}
                                        </button>
                                    );
                                })}
                            </fieldset>
                        ) : null}
                        <div className="order-1 flex w-68 flex-none flex-col sm:order-2">
                            <div className="px-3 pt-2.5">
                                <label
                                    className="rounded-app-sm border-app-tint ring-app-tint/22 h-app-control-sm flex items-center gap-2 border px-2.5 ring-3"
                                    data-slot="date-typed-box"
                                    htmlFor={typedId}
                                >
                                    <input
                                        aria-describedby={`${typedId}-hint`}
                                        aria-invalid={focusReason !== null || undefined}
                                        aria-label={labelText ?? words.dateLabel}
                                        autoComplete="off"
                                        className="text-app-label min-w-0 flex-1 bg-transparent font-mono tabular-nums outline-none"
                                        id={typedId}
                                        onBlur={(event) => {
                                            // Focus moving into the calendar is still picking; only leaving commits.
                                            const within =
                                                event.relatedTarget instanceof Node &&
                                                popup.current?.contains(event.relatedTarget) === true;
                                            if (!skipBlur.current && !within) {
                                                settleDraft();
                                            }
                                        }}
                                        onChange={(event) => onTyped(event.target.value)}
                                        onFocus={() => {
                                            typedFrom.current = month;
                                        }}
                                        onKeyDown={onTypedKey}
                                        ref={input}
                                        spellCheck={false}
                                        value={typed}
                                    />
                                    <span
                                        className={`text-app-micro min-w-0 truncate ${focusReason === null ? "text-app-muted" : "text-app-warn"}`}
                                        id={`${typedId}-hint`}
                                    >
                                        {preview ?? words.hint}
                                    </span>
                                </label>
                            </div>
                            <SingleCalendar
                                focusToken={focusToken}
                                footer={footer}
                                max={max}
                                min={min}
                                month={month}
                                onMonth={setMonth}
                                onPick={accept}
                                value={value}
                            />
                        </div>
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    );
}
