import { PICKABLE_CURRENCY_CODES } from "@outlayr/money/catalog";
import { decimalsFor } from "@outlayr/money/currency";
import { useOnChange, useOnUnmount } from "@outlayr/shared/lifecycle";
import { Dialog } from "panelui-web/dialog";
import { Input } from "panelui-web/input";
import { Label } from "panelui-web/label";
import { useCallback, useId, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, FocusEvent, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useSubmitGuard } from "@/components/ui/amount-draft";
import { DateField } from "@/components/ui/date-field";
import { Pick } from "@/components/ui/pick";
import { parseAmount } from "@/lib/account-writes";
import { draftAmount, readCurrencyAmount, readPastedAmount } from "@/lib/currency-amount";
import { currencyOptionsFor } from "@/lib/currency-pick";
import { useNumberLocale } from "@/lib/exchange-locale";
import { figureText } from "@/lib/exchange-quote";
import { carriesLabel } from "@/lib/labelled-amount";
import { money } from "@/lib/ledger";

export const amountText = (amount: number, currency: string, numberLocale?: string) =>
    money(amount, currency, "auto", true, numberLocale);

/** One line of a drawer: the label on the left and a control with no box on the right. */
export const QUIET_ROW = "grid! min-h-11 grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 border-b py-1";

// Base UI's trap only places focus when the dialog opens, and the check dialog swaps this field in later.
export const focusNode = (node: HTMLInputElement | null) => {
    node?.focus();
    node?.select();
};

const selectOnFocus = (event: FocusEvent<HTMLInputElement>) => event.currentTarget.select();

/** Formats on blur and leaves typing alone, so a half-typed "12." is not rewritten under the caret. */
export function AmountInput({
    autoFocus = false,
    currency,
    label,
    onDraft,
    onText,
    sign,
    size,
    text,
    unit,
}: {
    autoFocus?: boolean;
    currency: string;
    label?: string;
    onDraft?: (pending: boolean) => void;
    onText: (text: string) => void;
    sign?: string;
    size?: "lg" | "md" | "sm";
    text: string;
    unit?: string;
}) {
    const numberLocale = useNumberLocale();
    const { form } = useIntlayer("dashboard-transactions");
    const input = useRef<HTMLInputElement>(null);
    const held = useRef(false);
    const [warned, setWarned] = useState(false);
    const report = (pending: boolean) => {
        if (held.current === pending) {
            return;
        }
        held.current = pending;
        onDraft?.(pending);
    };
    const setInput = useCallback(
        (node: HTMLInputElement | null) => {
            input.current = node;
            if (autoFocus) {
                focusNode(node);
            }
        },
        [autoFocus]
    );
    useOnUnmount(() => report(false));
    useSubmitGuard(input, held, () => {
        setWarned(true);
        input.current?.focus();
    });
    return (
        <div className="flex flex-col gap-1">
            <Input.Group size={size}>
                {sign ? <Input.Addon className="dash-figure text-foreground pe-1.5!">{sign}</Input.Addon> : null}
                <Input
                    aria-invalid={warned || undefined}
                    aria-label={label}
                    className="dash-figure"
                    inputMode="decimal"
                    onBlur={() => {
                        if (held.current) {
                            setWarned(true);
                            return;
                        }
                        if (text.trim() !== "") {
                            onText(amountText(parseAmount(text, decimalsFor(currency)), currency, numberLocale));
                        }
                    }}
                    onChange={(event) => {
                        const read = readCurrencyAmount(event.target.value, currency, numberLocale);
                        if (read === null) {
                            // The state did not change, so React would not repaint the refused key away.
                            event.target.value = text;
                            return;
                        }
                        setWarned(false);
                        report(!read.publish);
                        onText(read.text);
                    }}
                    placeholder={amountText(0, currency, numberLocale)}
                    ref={setInput}
                    value={text}
                />
                {unit ? (
                    <Input.Addon align="end" className="dash-figure text-xs">
                        {unit}
                    </Input.Addon>
                ) : null}
            </Input.Group>
            {warned ? (
                <span className="text-destructive text-app-label" role="alert">
                    {form.amountRequired}
                </span>
            ) : null}
        </div>
    );
}

/** Every currency fits in a searchable Pick: the list runs past what a plain Select can show. */
export function CurrencyField({
    inUse,
    label,
    onPick,
    quiet = false,
    value,
}: {
    inUse: readonly string[];
    label: ReactNode;
    onPick: (code: string) => void;
    quiet?: boolean;
    value: string;
}) {
    const { flows } = useIntlayer("dashboard-accounts");
    const { locale } = useLocale();
    const id = useId();
    const yours = currencyOptionsFor(inUse, locale);
    const all = currencyOptionsFor(
        PICKABLE_CURRENCY_CODES.filter((code) => !inUse.includes(code)),
        locale
    );
    const groups = [
        { label: flows.currencyYours.value, options: yours },
        { label: flows.currencyAll.value, options: all },
    ].filter((group) => group.options.length > 0);
    return (
        <div className={quiet ? QUIET_ROW : "flex flex-col gap-2"}>
            <Label className={quiet ? "text-muted-foreground font-normal" : undefined} id={`${id}-label`}>
                {label}
            </Label>
            <Pick
                align="start"
                countUnit="currency"
                groups={groups}
                labelledBy={`${id}-label`}
                onPick={onPick}
                quiet={quiet}
                searchLabel={flows.currencySearch.value}
                value={value}
            />
        </div>
    );
}

/** The account balance and limit: the amount on the right, the currency it is counted in on the left. */
export function CurrencyAmountField({
    amount,
    autoFocus = false,
    codes,
    currency,
    detail,
    error,
    invalid = false,
    label,
    onAmount,
    onCurrency,
    onDraft,
}: {
    amount: number | null;
    autoFocus?: boolean;
    codes: readonly string[];
    currency: string;
    detail?: ReactNode;
    error?: ReactNode;
    invalid?: boolean;
    label: ReactNode;
    onAmount: (amount: number | null) => void;
    onCurrency?: (code: string) => void;
    onDraft?: (pending: boolean) => void;
}) {
    const { locale } = useLocale();
    const numberLocale = useNumberLocale();
    const { form } = useIntlayer("dashboard-transactions");
    const id = useId();
    const labelId = `${id}-label`;
    const inputId = `${id}-amount`;
    const input = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState<string | null>(null);
    const [warned, setWarned] = useState(false);
    const held = useRef(false);
    const shown = draft ?? (amount === null ? "" : figureText(amount, currency, numberLocale));
    const committed = useRef({ amount, currency });
    const report = (pending: boolean) => {
        if (held.current === pending) {
            return;
        }
        held.current = pending;
        onDraft?.(pending);
    };
    const setInput = useCallback(
        (node: HTMLInputElement | null) => {
            input.current = node;
            if (autoFocus) {
                focusNode(node);
            }
        },
        [autoFocus]
    );
    useOnUnmount(() => report(false));
    useSubmitGuard(input, held, () => {
        setWarned(true);
        input.current?.focus();
    });
    useOnChange([amount, currency], ([nextAmount, nextCurrency]) => {
        if (committed.current.amount === nextAmount && committed.current.currency === nextCurrency) {
            return;
        }
        committed.current = { amount: nextAmount, currency: nextCurrency };
        setDraft(null);
        setWarned(false);
        report(false);
    });
    const options = currencyOptionsFor(codes, locale);
    const typed = (event: ChangeEvent<HTMLInputElement>) => {
        const read = readCurrencyAmount(event.target.value, currency, numberLocale);
        if (read === null) {
            // The state did not change, so React would not repaint the refused key away.
            event.target.value = shown;
            return;
        }
        setDraft(read.text);
        report(!read.publish);
        if (read.publish) {
            setWarned(false);
            committed.current = { amount: read.amount, currency };
            onAmount(read.amount);
        }
    };
    const paste = (event: ClipboardEvent<HTMLInputElement>) => {
        const pasted = event.clipboardData.getData("text");
        if (!carriesLabel(pasted)) {
            return;
        }
        event.preventDefault();
        const pastedAmount = readPastedAmount(pasted, currency, numberLocale);
        if (pastedAmount === null) {
            return;
        }
        setDraft(
            pastedAmount.publish ? draftAmount(pastedAmount.amount ?? 0, currency, numberLocale) : pastedAmount.text
        );
        report(!pastedAmount.publish);
        if (pastedAmount.publish) {
            setWarned(false);
            committed.current = { amount: pastedAmount.amount, currency };
            onAmount(pastedAmount.amount);
        }
    };
    // A figure nobody changed must not reach the writer as a new amount.
    const blur = () => {
        if (held.current) {
            setWarned(true);
            return;
        }
        setDraft(null);
        setWarned(false);
    };
    const pick = (code: string) => {
        setDraft(null);
        setWarned(false);
        report(false);
        onCurrency?.(code);
    };
    const warning = error ?? (warned ? form.amountRequired : null);
    return (
        <div className="flex w-full flex-col gap-1">
            <label className="text-app-label text-app-muted" htmlFor={inputId} id={labelId}>
                {label}
            </label>
            <div className="flex items-end justify-between gap-3">
                {onCurrency ? (
                    <Pick
                        align="start"
                        className="w-auto max-w-full"
                        countUnit="currency"
                        labelledBy={labelId}
                        onPick={pick}
                        options={options}
                        quiet
                        value={currency}
                    />
                ) : (
                    <span className="text-app-body text-app-muted font-mono">{currency}</span>
                )}
                <input
                    aria-invalid={invalid || warned || undefined}
                    autoComplete="off"
                    className="dash-figure text-app-figure focus-visible:ring-ring/30 rounded-app-sm aria-invalid:text-destructive min-w-0 flex-1 bg-transparent text-right font-semibold outline-none focus-visible:ring-3"
                    id={inputId}
                    inputMode="decimal"
                    onBlur={blur}
                    onChange={typed}
                    onFocus={selectOnFocus}
                    onPaste={paste}
                    ref={setInput}
                    spellCheck={false}
                    value={shown}
                />
            </div>
            {detail}
            {warning ? (
                <span className="text-destructive text-app-label" role="alert">
                    {warning}
                </span>
            ) : null}
        </div>
    );
}

export function FlowDialog({ children, head, label }: { children: ReactNode; head?: ReactNode; label: ReactNode }) {
    return (
        <>
            <Dialog.Header>
                <div className="flex items-center gap-2">
                    {head}
                    <Dialog.Title>{label}</Dialog.Title>
                </div>
            </Dialog.Header>
            {children}
        </>
    );
}

export function Fact({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className="text-app-label flex h-9 items-center gap-2 border-b last:border-0">
            <span className="text-muted-foreground flex min-w-0 items-center gap-2 [&>svg]:flex-none">{label}</span>
            <span className="dash-figure ml-auto">{children}</span>
        </div>
    );
}

export const plainAmount = (amount: number, currency: string) => {
    const decimals = decimalsFor(currency);
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(
        amount
    );
};

export function DayField({
    invalid = false,
    label,
    max,
    min,
    onDay,
    onInvalid,
    day,
    trailing = false,
}: {
    day: string;
    invalid?: boolean;
    label: string;
    max?: string;
    min?: string;
    onDay: (day: string) => void;
    onInvalid?: (invalid: boolean) => void;
    trailing?: boolean;
}) {
    return (
        <DateField
            ariaLabel={label}
            invalid={invalid}
            max={max}
            min={min}
            onInvalid={onInvalid}
            onValue={onDay}
            trailing={trailing}
            value={day}
        />
    );
}
