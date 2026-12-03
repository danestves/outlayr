import { Button } from "panelui-web/button";
import { Input } from "panelui-web/input";
import { Menu } from "panelui-web/menu";
import { useState } from "react";
import { useIntlayer } from "react-intlayer";

import { useDateFormat, usePeriodTitle } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import type { FilterPatch } from "@/components/dashboard/shell/filters";
import { Calendar } from "@/components/ui/calendar";
import { customKeyOf, isCustomKey, periodOf, shiftPeriodKey } from "@/lib/dashboard-series-period";
import type { RangeChoice } from "@/lib/dashboard-series-period";
import { daysBetween } from "@/lib/ledger";

const ITEM = "data-checked:bg-app-fill";
const GROUP =
    "flex w-36 min-w-0 shrink-0 flex-col gap-0.5 border-e pe-1 max-lg:w-full max-lg:flex-row max-lg:flex-wrap max-lg:border-e-0 max-lg:border-b max-lg:pe-0 max-lg:pb-1";
const SHEET_ITEM =
    "text-app-label flex min-h-8 cursor-default items-center whitespace-nowrap rounded-lg px-2 py-1.5 text-left text-sm outline-none select-none hover:bg-app-hover focus-within:ring-2 focus-within:ring-ring/40";

type Preset = "today" | "week" | "current" | "previous" | "30d" | "year" | "all" | "custom";

type End = "from" | "to";

interface Draft {
    end: End;
    from: string;
    to: string;
}

function presetOf(choice: RangeChoice | null, periodKey: string, currentKey: string): Preset | "" {
    if (choice === null) {
        if (periodKey === currentKey) {
            return "current";
        }
        return periodKey === shiftPeriodKey(currentKey, -1) ? "previous" : "";
    }
    if (choice === "quarter") {
        return "";
    }
    if (choice === "year") {
        return periodKey === currentKey ? "year" : "";
    }
    return isCustomKey(choice) ? "custom" : choice;
}

export function PeriodPicker({ onDone, variant = "menu" }: { onDone: () => void; variant?: "menu" | "sheet" }) {
    const { filters, ledger, setFilters } = useDashboard();
    const copy = useIntlayer("dashboard").filters;
    const date = useDateFormat();
    const title = usePeriodTitle(ledger.firstDayOfMonth, filters.currentKey);
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState<Draft>(() => ({
        end: "from",
        from: filters.range.from < ledger.today ? filters.range.from : ledger.today,
        to: filters.range.to < ledger.today ? filters.range.to : ledger.today,
    }));
    const previousKey = shiftPeriodKey(filters.currentKey, -1);
    const presets: readonly { label: string; patch: FilterPatch; value: Preset }[] = [
        { label: copy.range.today.value, patch: { period: null, range: "today" }, value: "today" },
        { label: copy.range.thisWeek.value, patch: { period: null, range: "week" }, value: "week" },
        {
            label: title(periodOf(filters.currentKey, ledger.firstDayOfMonth)),
            patch: { period: null, range: null },
            value: "current",
        },
        {
            label: title(periodOf(previousKey, ledger.firstDayOfMonth)),
            patch: { period: previousKey, range: null },
            value: "previous",
        },
        { label: copy.range.last30.value, patch: { period: null, range: "30d" }, value: "30d" },
        { label: copy.range.thisYear.value, patch: { period: null, range: "year" }, value: "year" },
        { label: copy.range.allTime.value, patch: { period: null, range: "all" }, value: "all" },
    ];
    const pick = (day: string) => {
        setEditing(true);
        setDraft(({ end, from, to }) => {
            if (end === "from") {
                return { end: "to", from: day, to: day > to ? day : to };
            }
            return day < from ? { end: "to", from: day, to: from } : { end: "to", from, to: day };
        });
    };
    const apply = (patch: FilterPatch) => {
        setFilters(patch);
        onDone();
    };
    const count = daysBetween(draft.from, draft.to) + 1;
    const field = (end: End) => (
        <Input
            aria-label={end === "from" ? copy.range.firstDay.value : copy.range.lastDay.value}
            className={`dash-figure w-32 ${draft.end === end ? "border-ring ring-ring/30 ring-3" : ""}`}
            data-active={draft.end === end || undefined}
            onFocus={() => setDraft((last) => ({ ...last, end }))}
            // A printable key must not reach the menu's typeahead and move focus away from the field.
            onKeyDown={(event) => {
                if (event.key.length === 1) {
                    event.stopPropagation();
                }
            }}
            readOnly
            size="sm"
            value={date.full(draft[end])}
        />
    );
    const selected = editing ? "custom" : presetOf(filters.choice, filters.period.key, filters.currentKey);
    const choose = (value: string) => {
        const preset = presets.find((each) => each.value === value);
        if (preset) {
            apply(preset.patch);
        } else if (value === "custom") {
            setEditing(true);
            setDraft((last) => ({ ...last, end: "from" }));
        }
    };
    const panels = (
        <div className="flex flex-col p-2">
            <div className="px-1 pb-2">
                <Calendar draft={draft} onPick={pick} />
            </div>
            <div className="flex items-center gap-2 border-t px-1 pt-3 max-lg:flex-wrap">
                {field("from")}
                <span className="text-muted-foreground text-app-label">{copy.range.to}</span>
                {field("to")}
                <span className="dash-figure text-muted-foreground text-app-label px-1 whitespace-nowrap">
                    {count === 1 ? copy.range.oneDay : copy.range.manyDays({ count: String(count) })}
                </span>
                <Button
                    className="ms-auto"
                    onClick={() => apply({ period: null, range: null })}
                    size="sm"
                    variant="ghost"
                >
                    {copy.clear}
                </Button>
                <Button onClick={() => apply({ period: null, range: customKeyOf(draft.from, draft.to) })} size="sm">
                    {copy.range.apply}
                </Button>
            </div>
        </div>
    );
    if (variant === "sheet") {
        return (
            <div className="flex max-lg:flex-col">
                <fieldset aria-label={copy.period.value} className={GROUP}>
                    {presets.map((preset) => {
                        const on = selected === preset.value;
                        return (
                            <button
                                aria-pressed={on}
                                className={`${SHEET_ITEM} ${on ? "bg-app-fill" : ""}`}
                                key={preset.value}
                                onClick={() => choose(preset.value)}
                                type="button"
                            >
                                {preset.label}
                            </button>
                        );
                    })}
                    <button
                        aria-pressed={selected === "custom"}
                        className={`${SHEET_ITEM} ${selected === "custom" ? "bg-app-fill" : ""}`}
                        onClick={() => choose("custom")}
                        type="button"
                    >
                        {copy.range.custom}
                    </button>
                </fieldset>
                {panels}
            </div>
        );
    }
    return (
        <div className="flex max-lg:flex-col">
            <Menu.RadioGroup className={GROUP} onValueChange={choose} value={selected}>
                {presets.map((preset) => (
                    <Menu.RadioItem className={ITEM} closeOnClick key={preset.value} value={preset.value}>
                        {preset.label}
                    </Menu.RadioItem>
                ))}
                <Menu.RadioItem className={ITEM} value="custom">
                    {copy.range.custom}
                </Menu.RadioItem>
            </Menu.RadioGroup>
            {panels}
        </div>
    );
}
