import { Combobox } from "@base-ui/react/combobox";
import type { ComboboxRootActions } from "@base-ui/react/combobox";
import type { BaseUIEvent } from "@base-ui/react/types";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import KeyboardIcon from "@hugeicons/core-free-icons/KeyboardIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEventListener, useLatest, useWhen } from "@outlayr/shared/lifecycle";
import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useLocale } from "react-intlayer";

import { useFieldWords } from "@/components/ui/field-words";
import { clockOf } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { dayLexicon, readClockDraft } from "@/lib/typed-day";

const NOW = "now";
const STEP = 15;
const SLOTS = (24 * 60) / STEP;
const BOX =
    "@container flex h-app-control w-full items-center gap-2 rounded-app-sm border border-app-rule bg-app-input px-3 shadow-(--shadow-app-panel) transition-none hover:border-app-strong focus-within:border-app-tint focus-within:ring-3 focus-within:ring-app-tint/22";

interface TimeFieldProps {
    disabled?: boolean;
    error?: string;
    id?: string;
    invalid?: boolean;
    label?: string;
    labelledBy?: string;
    now?: () => number | undefined;
    onInvalid?: (invalid: boolean) => void;
    onValue: (minute: number | null) => void;
    value: number | null;
    zone?: string;
}

export function TimeField({
    disabled = false,
    error,
    id,
    invalid = false,
    label,
    labelledBy,
    now,
    onInvalid,
    onValue,
    value,
    zone,
}: TimeFieldProps) {
    const { locale } = useLocale();
    const words = useFieldWords();
    const lexicon = useMemo(() => dayLexicon(locale, words), [locale, words]);
    const { clockTime } = useDisplayFormat();
    const actions = useRef<ComboboxRootActions | null>(null);
    const input = useRef<HTMLInputElement>(null);
    const popup = useRef<HTMLDivElement>(null);
    const selectedRow = useRef<HTMLDivElement>(null);
    const selectOnClick = useRef(false);
    const format = (minute: number | null) => (minute === null ? "" : clockTime(clockOf(minute)));
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState<{ invalid: boolean; query: string | null; typing: boolean }>(() => ({
        invalid: false,
        query: null,
        typing: false,
    }));
    const [nowMinute, setNowMinute] = useState<number | null>(() => now?.() ?? null);
    const query = draft.query ?? format(value);
    const markInvalid = (next: boolean) => {
        setDraft((last) => ({ ...last, invalid: next }));
        onInvalid?.(next);
    };
    const slots = useMemo(() => {
        const times = Array.from({ length: SLOTS }, (_, index) => clockOf(index * STEP));
        if (value !== null && !times.includes(clockOf(value))) {
            times.push(clockOf(value));
            times.sort();
        }
        return nowMinute === null ? times : [NOW, ...times];
    }, [nowMinute, value]);
    useWhen(open, () => {
        input.current?.focus();
        selectedRow.current?.scrollIntoView({ block: "nearest" });
    });
    const pick = (minute: number) => {
        // The parent's onValue can save at once, so its invalid flag must clear before that runs.
        setDraft({ invalid: false, query: null, typing: false });
        onInvalid?.(false);
        onValue(minute);
    };
    const pickNow = () => {
        const minute = now?.();
        if (minute === undefined) {
            return false;
        }
        setNowMinute(minute);
        pick(minute);
        return true;
    };
    const commitTyped = (): "committed" | "rejected" | "unchanged" => {
        if (!draft.typing) {
            return "unchanged";
        }
        const read = readClockDraft(query, lexicon, now !== undefined);
        if (read.kind === "now") {
            if (pickNow()) {
                return "committed";
            }
            markInvalid(true);
            return "rejected";
        }
        if (read.kind !== "minute") {
            markInvalid(true);
            return "rejected";
        }
        if (read.minute === value) {
            return "unchanged";
        }
        pick(read.minute);
        return "committed";
    };
    const commitLatest = useLatest(commitTyped);
    const commitNow = (): "committed" | "rejected" | "unchanged" => {
        let outcome: "committed" | "rejected" | "unchanged" = "unchanged";
        flushSync(() => {
            outcome = commitTyped();
        });
        return outcome;
    };
    // A press on the submit button must settle the draft in this event, before the click reads the form.
    useWhen(open, () => {
        const onDown = (event: PointerEvent) => {
            const { target } = event;
            if (target instanceof Node && (popup.current?.contains(target) || input.current?.contains(target))) {
                return;
            }
            commitLatest.current();
        };
        document.addEventListener("pointerdown", onDown, true);
        return () => document.removeEventListener("pointerdown", onDown, true);
    });
    // A native listener on the form runs before the event reaches React's root, so stopping it there
    // keeps onSubmit from saving a time the field refused. Capture runs before any bubble handler.
    useEventListener(
        (listener) => {
            const form = input.current?.form;
            if (form === null || form === undefined) {
                return () => undefined;
            }
            form.addEventListener("submit", listener, true);
            return () => form.removeEventListener("submit", listener, true);
        },
        (event: Event) => {
            if (disabled || !draft.typing) {
                return;
            }
            const read = readClockDraft(query, lexicon, now !== undefined);
            if (read.kind === "empty" || read.kind === "invalid") {
                event.preventDefault();
                event.stopPropagation();
                markInvalid(true);
                input.current?.focus();
                return;
            }
            // The parent's onSubmit runs later in this same dispatch, so the draft must land before it reads.
            if (commitNow() === "rejected") {
                event.preventDefault();
                event.stopPropagation();
                input.current?.focus();
            }
        }
    );
    const change = (next: boolean, reason?: string) => {
        if (next) {
            setOpen(true);
            setNowMinute(now?.() ?? null);
            if (reason === "input-change") {
                selectOnClick.current = false;
            } else if (reason === "input-press") {
                // Selecting here loses the selection to the click's mouseup, so the click handler does it.
                selectOnClick.current = true;
            } else {
                input.current?.select();
            }
            return;
        }
        // Clearing the text closes the list by itself; the blank stays visible and blocks save.
        if (reason === "inputClear") {
            setOpen(false);
            markInvalid(true);
            return;
        }
        // Leaving the field commits the draft; picking an item or Escape already settled it.
        const leaving =
            reason === undefined ||
            reason === "focus-out" ||
            reason === "input-blur" ||
            reason === "outside-press" ||
            reason === "trigger-press";
        if (leaving && commitTyped() === "rejected") {
            // Unreadable text stays in the open field, with its error, until it is fixed or Escaped.
            return;
        }
        setDraft({ invalid: false, query: null, typing: false });
        onInvalid?.(false);
        setOpen(false);
    };
    const onKeyDown = (event: BaseUIEvent<KeyboardEvent<HTMLInputElement>>) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            // Arrows only move through the list; the typed draft is still the value.
            return;
        }
        if (event.key === "Escape") {
            setDraft({ invalid: false, query: null, typing: false });
            onInvalid?.(false);
            return;
        }
        if (event.key !== "Enter") {
            return;
        }
        if (!draft.typing) {
            return;
        }
        // A highlighted slot is Base UI's pick; Enter belongs to the list while one is active.
        if (input.current?.getAttribute("aria-activedescendant")) {
            return;
        }
        event.preventDefault();
        event.preventBaseUIHandler();
        if (commitTyped() !== "rejected") {
            actions.current?.close();
        }
    };
    const bad = invalid || draft.invalid || error !== undefined;
    const message = draft.invalid ? words.clockError : error;
    const zoneLabel = zone?.includes("/") ? (zone.split("/").at(-1)?.replaceAll("_", " ") ?? zone) : zone;
    return (
        <div className="min-w-0">
            <Combobox.Root
                actionsRef={actions}
                disabled={disabled}
                filter={() => true}
                inputValue={query}
                itemToStringLabel={(item: string) => (item === NOW ? format(nowMinute) : clockTime(item))}
                items={slots}
                onInputValueChange={(next, details) => {
                    // A close restores the selected label with reason "none"; only typing may replace the text.
                    if (details.reason !== "input-change") {
                        return;
                    }
                    const read = readClockDraft(next, lexicon, now !== undefined);
                    const unreadable = read.kind === "empty" || read.kind === "invalid";
                    setDraft({ invalid: unreadable, query: next, typing: true });
                    onInvalid?.(unreadable);
                }}
                onOpenChange={(next, details) => change(next, details.reason)}
                onValueChange={(next) => {
                    if (next === null) {
                        return;
                    }
                    if (next === NOW) {
                        pickNow();
                        return;
                    }
                    const [hours = 0, minutes = 0] = next.split(":").map(Number);
                    pick(hours * 60 + minutes);
                }}
                value={value === null ? null : clockOf(value)}
            >
                <div
                    className={`${BOX} ${bad ? "border-app-warn ring-app-warn/20 ring-3" : ""} ${disabled ? "pointer-events-none opacity-50" : ""}`}
                >
                    <HugeiconsIcon className="text-app-muted flex-none" icon={Clock01Icon} size={16} />
                    <Combobox.Input
                        aria-invalid={bad || undefined}
                        aria-label={label}
                        aria-labelledby={labelledBy}
                        autoComplete="off"
                        className="text-app-body text-app-ink w-19 shrink-0 bg-transparent font-mono tabular-nums outline-none"
                        id={id}
                        onClick={(event) => {
                            if (!selectOnClick.current) {
                                return;
                            }
                            selectOnClick.current = false;
                            event.currentTarget.select();
                        }}
                        onKeyDown={onKeyDown}
                        placeholder={words.addTime}
                        ref={input}
                        spellCheck={false}
                    />
                    {zoneLabel ? (
                        <span className="text-app-label text-app-muted hidden min-w-0 truncate @min-[11rem]:block">
                            {zoneLabel}
                        </span>
                    ) : null}
                </div>
                <Combobox.Portal>
                    <Combobox.Positioner align="start" className="z-60" sideOffset={4}>
                        <Combobox.Popup
                            className="app-shell ph-no-capture bg-app-float border-app-rule rounded-app-lg flex max-h-72 w-[max(var(--anchor-width),12rem)] flex-col border p-1 shadow-(--shadow-app-popover)"
                            ref={popup}
                        >
                            <Combobox.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                                {(item: string) => {
                                    const current = item !== NOW && value !== null && clockOf(value) === item;
                                    const nowText = nowMinute === null ? "" : clockTime(clockOf(nowMinute));
                                    const text = item === NOW ? nowText : clockTime(item);
                                    return (
                                        <Combobox.Item
                                            className={`rounded-app-sm text-app-label data-highlighted:bg-app-fill flex h-8 cursor-default items-center gap-2 px-2 font-mono tabular-nums outline-none select-none ${current ? "bg-app-fill" : ""}`}
                                            key={item}
                                            ref={current ? selectedRow : undefined}
                                            value={item}
                                        >
                                            <span className="flex-1 truncate">{item === NOW ? words.now : text}</span>
                                            {item === NOW ? (
                                                <span className="text-app-muted text-app-label">{text}</span>
                                            ) : null}
                                            {current ? (
                                                <span className="text-app-tint flex-none">
                                                    <HugeiconsIcon icon={Tick02Icon} size={14} />
                                                </span>
                                            ) : null}
                                        </Combobox.Item>
                                    );
                                }}
                            </Combobox.List>
                            <div className="bg-app-rule my-1 h-px" />
                            <div className="text-app-caption text-app-muted flex items-center gap-2 px-2 py-1.5">
                                <HugeiconsIcon className="flex-none" icon={KeyboardIcon} size={14} />
                                <span>{words.timeHint}</span>
                            </div>
                        </Combobox.Popup>
                    </Combobox.Positioner>
                </Combobox.Portal>
            </Combobox.Root>
            {message ? <p className="text-app-warn text-app-caption mt-1">{message}</p> : null}
        </div>
    );
}
