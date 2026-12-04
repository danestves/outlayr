import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import { decimalsFor } from "@outlayr/money/currency";
import { Button } from "panelui-web/button";
import { Chip } from "panelui-web/chip";
import { Input } from "panelui-web/input";
import { Menu } from "panelui-web/menu";
import { Select } from "panelui-web/select";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import type { AccountRow } from "@/components/dashboard/accounts/model";
import { AccountTile } from "@/components/ledger/tiles";
import { DateField } from "@/components/ui/date-field";
import { MenuContent } from "@/components/ui/menu-content";
import { SelectContent } from "@/components/ui/select-content";

export const FOOTER_PILL = "min-w-max! px-3.5";
export const LABEL = "data-invalid:text-foreground has-[[aria-invalid=true]]:text-foreground";
const NONE = "none";

export const plainAmount = (amount: number, currency: string) => {
    const decimals = decimalsFor(currency);
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(
        amount
    );
};

export function DayField({
    day,
    invalid = false,
    label,
    max,
    min,
    onDay,
    onInvalid,
}: {
    day: string;
    invalid?: boolean;
    label: string;
    max?: string;
    min?: string;
    onDay: (day: string) => void;
    onInvalid?: (invalid: boolean) => void;
}) {
    return (
        <DateField
            ariaLabel={label}
            invalid={invalid}
            max={max}
            min={min}
            onInvalid={onInvalid}
            onValue={onDay}
            value={day}
        />
    );
}

/** An account, or None for money that moved outside every account. */
export function AccountPick({
    label,
    onPick,
    rows,
    value,
}: {
    label: string;
    onPick: (id: string | null) => void;
    rows: readonly AccountRow[];
    value: string | null;
}) {
    const { form } = useIntlayer("dashboard-debts");
    const picked = rows.find((row) => row.id === value);
    return (
        <Select
            items={[
                { label: form.none.value, value: NONE },
                ...rows.map((row) => ({ label: row.name, value: row.id })),
            ]}
            onValueChange={(next) => next !== null && onPick(next === NONE ? null : next)}
            value={value ?? NONE}
        >
            <Select.Trigger aria-label={label} className={picked ? "" : "text-muted-foreground"}>
                {picked ? <AccountTile account={picked.look} size="sm" /> : null}
                <Select.Value />
            </Select.Trigger>
            <SelectContent>
                <Select.Item value={NONE}>{form.none}</Select.Item>
                {rows.map((row) => (
                    <Select.Item icon={<AccountTile account={row.look} size="sm" />} key={row.id} value={row.id}>
                        {row.name}
                    </Select.Item>
                ))}
            </SelectContent>
        </Select>
    );
}

export function Chips({ children }: { children: ReactNode }) {
    return <div className="flex flex-wrap gap-1.5">{children}</div>;
}

export function Pick({
    children,
    onPress,
    pressed,
    size = "lg",
}: {
    children: ReactNode;
    onPress: () => void;
    pressed: boolean;
    size?: "lg" | "md" | "sm";
}) {
    return (
        <Chip
            className="dash-figure font-sans [&>[data-slot=chip-check]]:hidden"
            onClick={onPress}
            pressed={pressed}
            size={size}
        >
            {children}
        </Chip>
    );
}

export interface PersonChoice {
    id: string;
    name: string;
}

const NO_PEOPLE: readonly PersonChoice[] = [];

/** Typed like a name: a match picks that person, anything else becomes a new one on save. */
export function PersonField({
    invalid,
    label,
    onText,
    people,
    placeholder,
    quick = NO_PEOPLE,
    text,
}: {
    invalid: boolean;
    label: string;
    onText: (text: string) => void;
    people: readonly PersonChoice[];
    placeholder: string;
    quick?: readonly PersonChoice[];
    text: string;
}) {
    const { form } = useIntlayer("dashboard-debts");
    const picked = matchPerson(people, text);
    return (
        <>
            <Input.Group className="has-[input[aria-invalid=true]]:ring-3">
                <Input
                    aria-invalid={invalid || undefined}
                    aria-label={label}
                    autoComplete="off"
                    onChange={(event) => onText(event.target.value)}
                    placeholder={placeholder}
                    value={text}
                />
                {people.length > 0 ? (
                    <Input.Addon align="end" className="pe-1!">
                        <Menu>
                            <Menu.Trigger
                                aria-label={form.people.value}
                                render={
                                    <Button className="text-muted-foreground size-7" size="icon-sm" variant="ghost" />
                                }
                            >
                                <Glyph icon={ArrowDown01Icon} size={16} />
                            </Menu.Trigger>
                            <MenuContent
                                align="end"
                                alignOffset={-6}
                                className="z-60 max-h-70 w-60 overflow-y-auto"
                                sideOffset={8}
                            >
                                {people.map((person) => (
                                    <Menu.Item key={person.id} onClick={() => onText(person.name)}>
                                        <span className="truncate">{person.name}</span>
                                    </Menu.Item>
                                ))}
                            </MenuContent>
                        </Menu>
                    </Input.Addon>
                ) : null}
            </Input.Group>
            {quick.length > 0 ? (
                <Chips>
                    {quick.map((person) => (
                        <Pick key={person.id} onPress={() => onText(person.name)} pressed={picked?.id === person.id}>
                            {person.name}
                        </Pick>
                    ))}
                </Chips>
            ) : null}
        </>
    );
}

export const matchPerson = (people: readonly PersonChoice[], text: string) => {
    const needle = text.trim().toLocaleLowerCase();
    return needle === "" ? null : (people.find((person) => person.name.trim().toLocaleLowerCase() === needle) ?? null);
};
