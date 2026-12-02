import { Select } from "panelui-web/select";
import { useId } from "react";
import type { ReactNode, RefObject } from "react";

const POPUP = "app-shell z-60";

export interface PickOption {
    icon?: ReactNode;
    label: string;
    /** The parent category's name, set on subcategories. */
    parent?: string;
    value: string;
}

export const SUB_OPTION = "ps-7";

export function Pick({
    align = "end",
    bare = false,
    disabled = false,
    invalid = false,
    labelledBy,
    onPick,
    options,
    placeholder,
    quiet,
    triggerRef,
    value,
}: {
    align?: "start" | "end";
    bare?: boolean;
    disabled?: boolean;
    invalid?: boolean;
    /** The id of the visible label that names this trigger. */
    labelledBy?: string;
    onPick: (value: string) => void;
    options: readonly PickOption[];
    placeholder?: string;
    quiet: boolean;
    triggerRef?: RefObject<HTMLButtonElement | null>;
    value: string | null;
}) {
    const triggerId = useId();
    const quietClass = align === "start" ? "-ms-2 me-0 w-auto" : "-me-2 ml-auto w-auto";
    return (
        <Select
            disabled={disabled}
            items={options.map((option) => ({ label: option.label, value: option.value }))}
            onValueChange={(next) => next !== null && onPick(next)}
            value={value}
        >
            <Select.Trigger
                aria-labelledby={labelledBy === undefined ? undefined : `${labelledBy} ${triggerId}`}
                aria-invalid={invalid || undefined}
                className={quiet ? quietClass : "aria-invalid:border-destructive"}
                icon={bare ? null : undefined}
                id={triggerId}
                ref={triggerRef}
                variant={quiet ? "ghost" : "default"}
            >
                {options.find((option) => option.value === value)?.icon}
                <Select.Value placeholder={placeholder} />
            </Select.Trigger>
            <Select.Content className={POPUP}>
                {options.map((option) => (
                    <Select.Item
                        className={option.parent ? SUB_OPTION : undefined}
                        icon={option.icon}
                        key={option.value}
                        value={option.value}
                    >
                        {option.label}
                    </Select.Item>
                ))}
            </Select.Content>
        </Select>
    );
}
