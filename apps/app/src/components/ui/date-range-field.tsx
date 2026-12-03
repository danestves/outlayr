import { Popover } from "@base-ui/react/popover";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "panelui-web/button";
import { useId, useMemo, useState } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { Calendar } from "@/components/ui/calendar";
import type { RangeDraft } from "@/components/ui/calendar";
import { useFieldWords } from "@/components/ui/field-words";
import { daysBetween } from "@/lib/ledger";
import { dayLexicon, formatDayInput, parseRange } from "@/lib/typed-day";
import type { RangeParse } from "@/lib/typed-day";

const POPUP =
    "app-shell ph-no-capture transition-none bg-app-float border border-app-rule rounded-app-lg shadow-(--shadow-app-popover) flex max-h-(--available-height) w-max max-w-[calc(100vw-2rem)] flex-col overflow-y-auto overscroll-contain sm:flex-row";
const BOX =
    "flex h-app-control w-full items-center gap-2 rounded-app-sm border border-app-rule bg-app-input px-3 text-start shadow-(--shadow-app-panel) transition-none hover:border-app-strong focus-visible:border-app-tint focus-visible:ring-3 focus-visible:ring-app-tint/22 data-popup-open:border-app-tint data-popup-open:ring-3 data-popup-open:ring-app-tint/22";

export interface DateRangeValue<K extends string> {
    from: string;
    key: K | "custom";
    to: string;
}

export interface DateRangePreset<K extends string> {
    from: string;
    key: K;
    label: string;
    to: string;
}

const merge = (base: RangeDraft, parsed: Exclude<RangeParse, { kind: "invalid" }>, end: "from" | "to"): RangeDraft => {
    if (parsed.kind === "empty") {
        return end === "from" ? { ...base, from: "" } : { ...base, to: "" };
    }
    if (parsed.single) {
        return end === "from" ? { end, from: parsed.from, to: base.to } : { end, from: base.from, to: parsed.from };
    }
    return { end, from: parsed.from, to: parsed.to };
};

export function DateRangeField<K extends string>({
    max,
    min,
    onValue,
    presets,
    value,
}: {
    max?: string;
    min?: string;
    onValue: (value: DateRangeValue<K>) => void;
    presets: readonly DateRangePreset<K>[];
    value: DateRangeValue<K>;
}) {
    const { ledger } = useDashboard();
    const { locale } = useLocale();
    const words = useFieldWords();
    const lexicon = useMemo(() => dayLexicon(locale, words), [locale, words]);
    const date = useDateFormat();
    const copy = useIntlayer("dashboard").filters.range;
    const [open, setOpen] = useState(false);
    const [first] = presets;
    const fallback = { from: value.from || ledger.today, to: value.to || ledger.today };
    const [draft, setDraft] = useState<RangeDraft>(() => ({ end: "from", from: value.from, to: value.to }));
    const [fromText, setFromText] = useState(() => (value.from === "" ? "" : formatDayInput(value.from, lexicon)));
    const [toText, setToText] = useState(() => (value.to === "" ? "" : formatDayInput(value.to, lexicon)));
    const [picked, setPicked] = useState<K | "custom">(value.key);
    const matched = presets.find(
        (preset) => preset.key === value.key && preset.from === value.from && preset.to === value.to
    );
    const openEnded = value.from === "" || value.to === "";
    let shown = matched?.label ?? "";
    if (matched === undefined) {
        if (openEnded) {
            if (value.from === "" && value.to === "") {
                shown = copy.allTime.value;
            } else {
                shown =
                    value.from === ""
                        ? `${words.until} ${date.day(value.to || ledger.today)}`
                        : `${words.from} ${date.day(value.from)}`;
            }
        } else if (fallback.from === fallback.to) {
            shown = date.full(fallback.from);
        } else {
            shown =
                fallback.from.slice(0, 4) === fallback.to.slice(0, 4)
                    ? `${date.day(fallback.from)} – ${date.full(fallback.to)}`
                    : `${date.full(fallback.from)} – ${date.full(fallback.to)}`;
        }
    }
    const context = { lexicon, lean: "past" as const, today: ledger.today };
    const textOf = (day: string) => (day === "" ? "" : formatDayInput(day, lexicon));
    const problemText = (reason: "unreadable" | "noSuchDay" | "outOfBounds" | "reversed") => {
        if (reason === "noSuchDay") {
            return words.noSuchDay;
        }
        if (reason === "reversed") {
            return words.endBeforeStart;
        }
        return reason === "outOfBounds" ? words.outOfBounds : words.unreadable;
    };
    const problemOf = (text: string) => {
        const parsed = parseRange(text, context);
        return parsed.kind === "invalid" ? parsed.reason : null;
    };
    const fromProblem = problemOf(fromText);
    const toProblem = problemOf(toText);
    const problemId = useId();
    const writeTexts = (next: Pick<RangeDraft, "from" | "to">) => {
        setFromText(textOf(next.from));
        setToText(textOf(next.to));
    };
    // The typed text, not the last committed draft, is what Apply resolves and what the order check reads.
    const settle = (base: RangeDraft) => {
        const from = parseRange(fromText, context);
        const to = parseRange(toText, context);
        if (from.kind === "invalid" || to.kind === "invalid") {
            return null;
        }
        let next = base;
        if (fromText !== textOf(base.from)) {
            next = merge(next, from, "from");
        }
        if (toText !== textOf(base.to)) {
            next = merge(next, to, "to");
        }
        return next;
    };
    const resolved = settle(draft);
    const reversed = resolved !== null && resolved.from !== "" && resolved.to !== "" && resolved.to < resolved.from;
    const problem = fromProblem ?? toProblem ?? (reversed ? "reversed" : null);
    // An invalid range has no band to paint; keep only its typed start as the anchor.
    const painted: RangeDraft =
        problem === null
            ? (resolved ?? draft)
            : { end: draft.end, from: problem === "reversed" ? (resolved?.from ?? "") : "", to: "" };
    const reset = (next: boolean) => {
        setOpen(next);
        if (next) {
            setDraft({ end: "from", from: value.from, to: value.to });
            setFromText(textOf(value.from));
            setToText(textOf(value.to));
            setPicked(value.key);
        }
    };
    const pickPreset = (preset: DateRangePreset<K>) => {
        setDraft({ end: "from", from: preset.from, to: preset.to });
        writeTexts(preset);
        setPicked(preset.key);
    };
    const pickDay = (day: string) => {
        const last = max ?? ledger.today;
        if ((min !== undefined && day < min) || day > last) {
            return;
        }
        const base = resolved ?? draft;
        let next: RangeDraft;
        if (base.end === "from") {
            next = { end: "to", from: day, to: base.to === "" || day > base.to ? day : base.to };
        } else if (day < base.from) {
            next = { end: "to", from: day, to: base.from };
        } else {
            next = { end: "to", from: base.from, to: day };
        }
        setDraft(next);
        writeTexts(next);
        setPicked("custom");
    };
    const commit = (end: "from" | "to") => {
        if ((end === "from" ? fromText : toText) === textOf(draft[end])) {
            return;
        }
        const next = settle(draft);
        if (next === null) {
            return;
        }
        setDraft(next);
        writeTexts(next);
        setPicked("custom");
    };
    const type = (end: "from" | "to", text: string) => {
        if (end === "from") {
            setFromText(text);
        } else {
            setToText(text);
        }
        setDraft((last) => ({ ...last, end }));
    };
    const apply = () => {
        if (problem !== null || resolved === null) {
            return;
        }
        const preset = presets.find((each) => each.from === resolved.from && each.to === resolved.to);
        onValue({
            from: resolved.from,
            key: picked === "custom" ? "custom" : (preset?.key ?? "custom"),
            to: resolved.to,
        });
    };
    const applyAndClose = () => {
        apply();
        setOpen(false);
    };
    const count =
        resolved === null || resolved.from === "" || resolved.to === "" || resolved.to < resolved.from
            ? null
            : daysBetween(resolved.from, resolved.to) + 1;
    const field = (end: "from" | "to") => {
        const issue = (end === "from" ? fromProblem : toProblem) ?? (reversed ? "reversed" : null);
        let tone = "border-app-rule";
        if (draft.end === end) {
            tone = "border-app-tint ring-app-tint/22 ring-3";
        }
        if (issue !== null) {
            tone = "border-app-warn ring-app-warn/20 ring-3";
        }
        return (
            <input
                aria-describedby={issue === null ? undefined : problemId}
                aria-invalid={issue !== null || undefined}
                aria-label={end === "from" ? copy.firstDay.value : copy.lastDay.value}
                className={`rounded-app-sm bg-app-input text-app-label h-app-control-sm w-28 border px-2 font-mono tabular-nums outline-none max-sm:w-24 ${tone}`}
                onBlur={() => commit(end)}
                onChange={(event) => type(end, event.target.value)}
                onFocus={() => setDraft((last) => ({ ...last, end }))}
                onKeyDown={(event) => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        commit(end);
                    }
                }}
                placeholder={words.hint}
                value={end === "from" ? fromText : toText}
            />
        );
    };
    return (
        <Popover.Root onOpenChange={reset} open={open}>
            <Popover.Trigger className={BOX} type="button">
                <HugeiconsIcon className="text-app-muted flex-none" icon={Calendar03Icon} size={16} />
                <span
                    className={`text-app-body text-app-ink min-w-0 flex-1 truncate ${matched === undefined ? "font-mono tabular-nums" : ""}`}
                >
                    {shown}
                </span>
            </Popover.Trigger>
            <Popover.Portal>
                <Popover.Positioner align="start" className="z-60" sideOffset={4}>
                    <Popover.Popup className={POPUP}>
                        <div className="border-app-rule order-2 w-full min-w-0 flex-none border-t p-1 sm:order-1 sm:w-max sm:max-w-64 sm:border-t-0 sm:border-r">
                            {presets.map((preset) => (
                                <button
                                    className="rounded-app-sm text-app-label hover:bg-app-fill flex min-h-8 w-full items-center gap-2 px-2 py-1.5 text-start"
                                    key={preset.key}
                                    onClick={() => pickPreset(preset)}
                                    type="button"
                                >
                                    <span className="min-w-0 flex-1 leading-tight">{preset.label}</span>
                                    {picked === preset.key ? (
                                        <span className="text-app-tint ms-auto flex-none">
                                            <HugeiconsIcon icon={Tick02Icon} size={14} />
                                        </span>
                                    ) : null}
                                </button>
                            ))}
                            <button
                                className="rounded-app-sm text-app-label hover:bg-app-fill flex min-h-8 w-full items-center gap-2 px-2 py-1.5 text-start"
                                onClick={() => setPicked("custom")}
                                type="button"
                            >
                                <span className="min-w-0 flex-1 leading-tight">{words.custom}</span>
                                {picked === "custom" ? (
                                    <span className="text-app-tint ms-auto flex-none">
                                        <HugeiconsIcon icon={Tick02Icon} size={14} />
                                    </span>
                                ) : null}
                            </button>
                        </div>
                        <div className="order-1 flex min-w-0 flex-col sm:order-2">
                            <div className="p-2">
                                <Calendar draft={painted} max={max ?? ledger.today} min={min} onPick={pickDay} />
                            </div>
                            <div className="border-app-rule flex flex-wrap items-center gap-2 border-t px-3 py-2.5">
                                {field("from")}
                                <span className="text-app-label text-app-muted">{words.to}</span>
                                {field("to")}
                                {count === null ? null : (
                                    <span className="text-app-label text-app-muted px-1 font-mono whitespace-nowrap">
                                        {count === 1 ? copy.oneDay : copy.manyDays({ count: String(count) })}
                                    </span>
                                )}
                                <Button
                                    className="ms-auto"
                                    onClick={() => {
                                        if (first) {
                                            pickPreset(first);
                                        }
                                    }}
                                    size="sm"
                                    variant="ghost"
                                >
                                    {words.clear}
                                </Button>
                                <Button disabled={problem !== null} onClick={applyAndClose} size="sm">
                                    {copy.apply}
                                </Button>
                            </div>
                            {problem === null ? null : (
                                <p
                                    className="text-app-warn text-app-caption border-app-rule border-t px-3 py-2"
                                    id={problemId}
                                >
                                    {problemText(problem)}
                                </p>
                            )}
                        </div>
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    );
}
