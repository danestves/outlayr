import { Combobox } from "@base-ui/react/combobox";
import { Select as BaseSelect } from "@base-ui/react/select";
import type { BaseUIEvent } from "@base-ui/react/types";
import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "panelui-web/button";
import { Select } from "panelui-web/select";
import { useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { useIntlayer } from "react-intlayer";

import { SelectContent } from "@/components/ui/select-content";
import { pickMarkRange, pickMatches as matches } from "@/lib/pick-match";
import { cn } from "@/lib/utils";

const SEARCH_FROM = 8;
// SAFETY: Combobox.Root's type omits the "always" mode its engine reads; the first row needs it on open.
const OPEN_HIGHLIGHT = "always" as never;
const TRIGGER = "app-pick-trigger aria-invalid:border-destructive";
const POPUP =
    "app-shell app-list ph-no-capture transition-none bg-app-float border border-app-strong rounded-app-lg shadow-(--shadow-app-popover) flex max-h-(--available-height) min-w-(--anchor-width) max-w-80 flex-col overflow-hidden p-1 outline-none";
const OPTION =
    "data-disabled:text-app-muted data-disabled:pointer-events-none data-highlighted:bg-(--color-app-highlight) data-highlighted:text-app-ink flex cursor-default items-center gap-2 rounded-app-sm text-app-body outline-none select-none";
const SEARCH_ROW =
    "border-app-rule text-app-muted -mx-1 -mt-1 mb-1 flex h-app-control shrink-0 items-center gap-2 border-b px-3";
const FOOTER =
    "border-app-rule text-app-label text-app-muted -mx-1 -mb-1 mt-1 flex h-app-control shrink-0 items-center gap-2 border-t px-2";
const LIST = "max-h-[min(18rem,var(--available-height))] min-h-0 overflow-y-auto overscroll-contain";

export const SUB_OPTION = "ps-7";

export interface PickOption {
    icon?: ReactNode;
    label: string;
    /** The language the label is written in, so a row keeps its own script. */
    lang?: string;
    /** The parent category's name, set on subcategories. */
    parent?: string;
    secondary?: string;
    balance?: string;
    /** What the trigger reads when the label is too long for one, such as a currency code. */
    short?: string;
    archived?: boolean;
    disabled?: boolean;
    value: string;
}

export interface PickGroup {
    label: string;
    total?: string;
    negative?: boolean;
    options: readonly PickOption[];
}

const optionClass = (option: PickOption, query: string, indent: boolean) =>
    cn(
        OPTION,
        indent ? cn(SUB_OPTION, "pe-2") : "px-2",
        option.secondary || (query.trim() !== "" && option.parent) ? "min-h-app-row" : "min-h-app-control-sm"
    );

type Source = { options: readonly PickOption[]; groups?: never } | { groups: readonly PickGroup[]; options?: never };

interface Selection {
    value: string | null;
    onPick: (value: string) => void;
}

interface PickBase {
    align?: "start" | "end";
    bare?: boolean;
    /** Classes for the trigger, when a caller needs it to fill its column. */
    className?: string;
    /** Classes for the popup, whose search input sits in a portal outside the caller's layout. */
    contentClassName?: string;
    /** The noun the footer counts, when it is not the plain "n of total". */
    countUnit?: "currency";
    disabled?: boolean;
    /** A label for a controlled value that the current options do not hold. */
    fallbackLabel?: string;
    /** The id of the trigger, when a visible label points at it. */
    id?: string;
    invalid?: boolean;
    /** The id of the visible label that names this trigger. */
    labelledBy?: string;
    /** The localized noun in the no-match line: "No category called ...". */
    noun?: string;
    onCreate?: (query: string) => void;
    placeholder?: string;
    quiet?: boolean;
    searchLabel?: string;
    triggerRef?: RefObject<HTMLButtonElement | null>;
}

export type PickProps = PickBase & Source & Selection;

const optionsOf = (source: Source) => {
    if (source.groups) {
        return source.groups.flatMap((group) => group.options);
    }
    return [...source.options];
};

const groupsOf = (source: Source): readonly PickGroup[] => {
    if (source.groups) {
        return source.groups;
    }
    return [{ label: "", options: source.options }];
};

const triggerText = (option: PickOption | null) => option?.short ?? option?.label;

const isComposing = (event: KeyboardEvent<HTMLInputElement>) => event.nativeEvent.isComposing || event.keyCode === 229;

const preventBaseUI = (event: KeyboardEvent<HTMLInputElement>) => {
    // SAFETY: Base UI merges this handler with an event carrying preventBaseUIHandler.
    (event as BaseUIEvent<KeyboardEvent<HTMLInputElement>>).preventBaseUIHandler();
};

/**
 * Base UI restores its open anchor only when its own input clears, so a controlled Escape clear
 * has to reach the input as an edit instead of a prop write.
 */
const clearTyped = (input: HTMLInputElement | null) => {
    const setValue =
        input === null ? undefined : Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (input === null || setValue === undefined) {
        return false;
    }
    setValue.call(input, "");
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
    return true;
};

function Marked({ label, query }: { label: string; query: string }) {
    const range = pickMarkRange(label, query);
    if (range === null) {
        return label;
    }
    return (
        <>
            {label.slice(0, range.start)}
            <mark className="bg-transparent font-semibold text-inherit">{label.slice(range.start, range.end)}</mark>
            {label.slice(range.end)}
        </>
    );
}

function Chevron({ bare }: { bare: boolean }) {
    if (bare) {
        return null;
    }
    return <HugeiconsIcon className="text-app-muted ms-auto shrink-0" icon={ArrowDown01Icon} size={16} />;
}

function Tick() {
    return <HugeiconsIcon className="text-app-tint ms-auto shrink-0" icon={Tick02Icon} size={16} />;
}

function Spacer() {
    return <span className="size-4 flex-none" />;
}

function OptionBody({ option, query, selected }: { option: PickOption; query: string; selected?: boolean }) {
    const secondary = query.trim() !== "" && option.parent ? option.parent : option.secondary;
    let balanceTone = "text-app-muted";
    if (selected) {
        balanceTone = "text-app-ink";
    }
    if (option.balance?.startsWith("-")) {
        balanceTone = "text-app-spend";
    }
    return (
        <>
            {option.icon}
            <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn("truncate", option.archived && "text-app-muted")} lang={option.lang}>
                    <Marked label={option.label} query={query} />
                </span>
                {secondary ? (
                    <span className="text-app-caption text-app-muted truncate">
                        <Marked label={secondary} query={query} />
                    </span>
                ) : null}
            </span>
            {option.balance ? (
                <span className={cn("text-app-caption flex-none font-mono tabular-nums", balanceTone)}>
                    {option.balance}
                </span>
            ) : null}
        </>
    );
}

function GroupHead({ group }: { group: PickGroup }) {
    return (
        <>
            <span className="min-w-0 truncate">{group.label}</span>
            {group.total ? (
                <span
                    className={cn(
                        "text-app-caption ms-auto font-mono font-normal tabular-nums",
                        group.negative ? "text-app-spend" : "text-app-muted"
                    )}
                >
                    {group.total}
                </span>
            ) : null}
        </>
    );
}

function GroupHeadLine({ children }: { children: ReactNode }) {
    return (
        <Combobox.GroupLabel className="text-app-caption text-app-ink flex h-7 items-baseline px-2 pt-2 font-medium">
            {children}
        </Combobox.GroupLabel>
    );
}

function EmptyState({
    createLabel,
    empty,
    label,
    onCreate,
}: {
    createLabel: string;
    empty: boolean;
    label: string;
    onCreate?: () => void;
}) {
    return (
        <>
            <Combobox.Empty className="flex flex-col">
                {empty ? (
                    <>
                        <div aria-hidden className="px-2 pt-1.5">
                            <div className="bg-app-ghost rounded-app-xs mb-2 h-2 w-3/5 opacity-50" />
                            <div className="bg-app-ghost rounded-app-xs h-2 w-2/5 opacity-50" />
                        </div>
                        <p className="text-app-label text-app-muted px-2 py-1.5">{label}</p>
                    </>
                ) : null}
            </Combobox.Empty>
            {empty && onCreate ? (
                <div className="flex flex-col">
                    <div className="border-app-rule bg-app-rule -mx-1 my-1 h-px" />
                    <button
                        className="text-app-body min-h-app-control-sm rounded-app-sm flex cursor-default items-center gap-2 px-2 text-left outline-none select-none hover:bg-(--color-app-highlight)"
                        onClick={onCreate}
                        type="button"
                    >
                        <HugeiconsIcon className="text-app-muted" icon={Add01Icon} size={16} />
                        {createLabel}
                    </button>
                </div>
            ) : null}
        </>
    );
}

function triggerClasses(quiet: boolean, align: "start" | "end") {
    if (quiet) {
        return cn(
            "text-muted-foreground data-popup-open:bg-accent data-popup-open:text-accent-foreground font-normal active:not-disabled:scale-100",
            align === "start" ? "-ms-2 me-0 min-w-0" : "-me-2 ml-auto min-w-0"
        );
    }
    return cn(TRIGGER, "w-full min-w-0 justify-start font-normal");
}

function SelectRow({ indent, option, selected }: { indent: boolean; option: PickOption; selected: boolean }) {
    if (option.disabled) {
        return (
            <div
                aria-disabled="true"
                aria-selected={selected}
                className={optionClass(option, "", indent)}
                data-disabled
                data-row={option.secondary ? "two" : undefined}
                data-slot="select-item"
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a disabled row stays outside base-ui's collection.
                role="option"
            >
                <OptionBody option={option} query="" selected={selected} />
                {selected ? (
                    <span className="text-app-tint ms-auto flex-none">
                        <HugeiconsIcon icon={Tick02Icon} size={16} />
                    </span>
                ) : (
                    <Spacer />
                )}
            </div>
        );
    }
    return (
        <BaseSelect.Item
            className={optionClass(option, "", indent)}
            data-row={option.secondary ? "two" : undefined}
            data-slot="select-item"
            disabled={option.disabled}
            value={option.value}
        >
            <OptionBody option={option} query="" selected={selected} />
            {selected ? (
                <BaseSelect.ItemIndicator className="text-app-tint ms-auto flex-none">
                    <HugeiconsIcon icon={Tick02Icon} size={16} />
                </BaseSelect.ItemIndicator>
            ) : (
                <Spacer />
            )}
        </BaseSelect.Item>
    );
}

function SingleSelect({
    align = "end",
    bare = false,
    className,
    disabled = false,
    fallbackLabel,
    id,
    invalid = false,
    labelledBy,
    onPick,
    placeholder,
    quiet = false,
    source,
    triggerRef,
    value,
}: PickBase & { source: Source; onPick: (value: string) => void; value: string | null }) {
    const generated = useId();
    const triggerId = id ?? generated;
    const groups = groupsOf(source);
    const options = optionsOf(source);
    const selected = options.find((option) => option.value === value);
    const shown = (current: string | null) => {
        const option = options.find((each) => each.value === current);
        return triggerText(option ?? null) ?? fallbackLabel ?? placeholder ?? "";
    };
    return (
        <Select
            disabled={disabled}
            items={options.map((option) => ({ label: option.label, value: option.value }))}
            onValueChange={(next) => next !== null && onPick(next)}
            value={value}
        >
            <Select.Trigger
                aria-invalid={invalid || undefined}
                aria-labelledby={labelledBy === undefined ? undefined : `${labelledBy} ${triggerId}`}
                className={cn(triggerClasses(quiet, align), className)}
                icon={bare ? null : undefined}
                id={triggerId}
                ref={triggerRef}
                variant={quiet ? "ghost" : "default"}
            >
                {selected?.icon}
                <Select.Value placeholder={placeholder}>{shown}</Select.Value>
            </Select.Trigger>
            <SelectContent align={quiet ? align : "start"}>
                {groups.map((group, index) => (
                    <Select.Group key={group.label === "" ? index : group.label}>
                        {group.label === "" ? null : (
                            <Select.GroupLabel className="flex items-baseline">
                                <GroupHead group={group} />
                            </Select.GroupLabel>
                        )}
                        {group.options.map((option) => (
                            <SelectRow
                                indent={Boolean(option.parent)}
                                key={option.value}
                                option={option}
                                selected={option.value === value}
                            />
                        ))}
                    </Select.Group>
                ))}
            </SelectContent>
        </Select>
    );
}

function SearchRow({ option, query, selected }: { option: PickOption; query: string; selected: boolean }) {
    const indent = Boolean(option.parent) && query.trim() === "";
    if (option.disabled) {
        return (
            <div
                aria-disabled="true"
                aria-selected={selected}
                className={cn(optionClass(option, query, indent), "text-app-muted pointer-events-none")}
                data-disabled
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a disabled row stays outside base-ui's collection.
                role="option"
            >
                <OptionBody option={option} query={query} selected={selected} />
                <Spacer />
            </div>
        );
    }
    return (
        <Combobox.Item className={optionClass(option, query, indent)} value={option}>
            <OptionBody option={option} query={query} selected={selected} />
            {selected ? <Tick /> : <Spacer />}
        </Combobox.Item>
    );
}

function SingleSearchPick({
    align = "end",
    bare = false,
    className,
    contentClassName,
    countUnit,
    disabled = false,
    fallbackLabel,
    id,
    invalid = false,
    labelledBy,
    noun,
    onCreate,
    onPick,
    placeholder,
    quiet = false,
    searchLabel,
    source,
    triggerRef,
    value,
}: PickBase & { source: Source; onPick: (value: string) => void; value: string | null }) {
    const copy = useIntlayer("dashboard-shell").pick;
    const generated = useId();
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const highlighted = useRef<PickOption | null>(null);
    const input = useRef<HTMLInputElement>(null);
    const triggerId = id ?? generated;
    const groups = groupsOf(source);
    const inputLabel = searchLabel ?? copy.search.value;
    const options = optionsOf(source);
    const selected = options.find((option) => option.value === value) ?? null;
    const needle = query.trim();
    const visible = options.filter((option) => matches(option, query));
    const navigable = options.filter((option) => !option.disabled);
    const total = countUnit === "currency" ? copy.currencyCount : copy.count;
    const footer = total({ done: String(visible.length), total: String(options.length) }).value;
    const emptyLabel =
        noun === undefined ? copy.noneCalled({ query: needle }).value : copy.noneNoun({ noun, query: needle }).value;
    const close = () => {
        setOpen(false);
        setQuery("");
    };
    const create = onCreate
        ? () => {
              onCreate(needle);
              setOpen(false);
          }
        : undefined;
    const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter" && isComposing(event)) {
            preventBaseUI(event);
            return;
        }
        if (isComposing(event)) {
            return;
        }
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            preventBaseUI(event);
            if (query === "") {
                close();
            } else if (!clearTyped(input.current)) {
                setQuery("");
            }
            return;
        }
        if (event.key !== "Enter" || event.defaultPrevented) {
            return;
        }
        if (create && needle !== "" && visible.length === 0) {
            event.preventDefault();
            preventBaseUI(event);
            create();
            return;
        }
        if (highlighted.current === null) {
            event.preventDefault();
            preventBaseUI(event);
        }
    };
    return (
        <Combobox.Root
            autoHighlight={selected === null || selected.disabled ? OPEN_HIGHLIGHT : true}
            disabled={disabled}
            filter={(option, next) => matches(option, next)}
            inputValue={query}
            isItemEqualToValue={(item, choice) => item.value === choice.value}
            items={navigable}
            itemToStringLabel={(item) => item.label}
            itemToStringValue={(item) => item.value}
            onInputValueChange={setQuery}
            onItemHighlighted={(option) => {
                highlighted.current = option ?? null;
            }}
            onOpenChange={(next, details) => {
                if (!next && details.reason === "escape-key" && query !== "") {
                    details.cancel();
                    if (!clearTyped(input.current)) {
                        setQuery("");
                    }
                    return;
                }
                setOpen(next);
                if (!next) {
                    setQuery("");
                }
            }}
            onValueChange={(next) => {
                if (next !== null) {
                    onPick(next.value);
                }
            }}
            open={open}
            value={selected}
        >
            <Combobox.Trigger
                aria-invalid={invalid || undefined}
                aria-labelledby={labelledBy === undefined ? undefined : `${labelledBy} ${triggerId}`}
                disabled={disabled}
                id={triggerId}
                ref={triggerRef}
                render={
                    <Button
                        className={cn(triggerClasses(quiet, align), className)}
                        variant={quiet ? "ghost" : "outline"}
                    />
                }
            >
                {selected?.icon}
                <span className="truncate" data-placeholder={selected === null ? "" : undefined}>
                    {triggerText(selected) ?? fallbackLabel ?? placeholder}
                </span>
                <Chevron bare={bare} />
            </Combobox.Trigger>
            <Combobox.Portal>
                <Combobox.Positioner align={align} className="z-60" sideOffset={6}>
                    <Combobox.Popup className={cn(POPUP, contentClassName)}>
                        <div className={SEARCH_ROW}>
                            <HugeiconsIcon className="shrink-0" icon={Search01Icon} size={16} />
                            <Combobox.Input
                                aria-label={inputLabel}
                                className="text-app-body text-app-ink placeholder:text-app-muted h-full min-w-0 flex-1 bg-transparent outline-none pointer-coarse:text-base"
                                onKeyDown={keyDown}
                                placeholder={inputLabel}
                                ref={input}
                            />
                        </div>
                        <EmptyState
                            createLabel={copy.create({ query: needle }).value}
                            empty={visible.length === 0}
                            label={emptyLabel}
                            onCreate={needle === "" ? undefined : create}
                        />
                        {visible.length === 0 ? null : (
                            <Combobox.List className={LIST}>
                                {needle === ""
                                    ? groups.map((group, index) => (
                                          <Combobox.Group key={group.label === "" ? index : group.label}>
                                              {group.label === "" ? null : (
                                                  <GroupHeadLine>
                                                      <GroupHead group={group} />
                                                  </GroupHeadLine>
                                              )}
                                              {group.options.map((option) => (
                                                  <SearchRow
                                                      key={option.value}
                                                      option={option}
                                                      query={query}
                                                      selected={option.value === value}
                                                  />
                                              ))}
                                          </Combobox.Group>
                                      ))
                                    : visible.map((option) => (
                                          <SearchRow
                                              key={option.value}
                                              option={option}
                                              query={query}
                                              selected={option.value === value}
                                          />
                                      ))}
                            </Combobox.List>
                        )}
                        <div className={FOOTER}>
                            <span className="font-mono tabular-nums">{footer}</span>
                        </div>
                    </Combobox.Popup>
                </Combobox.Positioner>
            </Combobox.Portal>
        </Combobox.Root>
    );
}

export function Pick(props: PickProps) {
    const source: Source = props.groups ? { groups: props.groups } : { options: props.options ?? [] };
    if (optionsOf(source).length <= SEARCH_FROM) {
        return <SingleSelect {...props} source={source} />;
    }
    return <SingleSearchPick {...props} source={source} />;
}
