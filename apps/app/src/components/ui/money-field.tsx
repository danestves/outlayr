import { PICKABLE_CURRENCY_CODES } from "@outlayr/money/catalog";
import { currencyDisplayFor, decimalsFor } from "@outlayr/money/currency";
import { roundMoney } from "@outlayr/money/round";
import { useOnChange, useOnMount, useOnUnmount } from "@outlayr/shared/lifecycle";
import { useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ClipboardEvent, ComponentProps, FocusEvent, ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useSubmitGuard } from "@/components/ui/amount-draft";
import { Pick } from "@/components/ui/pick";
import { draftAmount, readCurrencyAmount, readPastedAmount } from "@/lib/currency-amount";
import { currencyOptionsFor } from "@/lib/currency-pick";
import { useExchangeLocale, useNumberLocale } from "@/lib/exchange-locale";
import { figureText } from "@/lib/exchange-quote";
import { carriesLabel } from "@/lib/labelled-amount";
import { cn } from "@/lib/utils";

export interface MoneyFieldValue {
    amount: number | null;
    code: string;
}

export interface MoneyFieldProps extends Omit<ComponentProps<"div">, "defaultValue" | "onChange"> {
    codes?: readonly string[];
    /** Shown in an empty field. */
    placeholder?: string;
    /** The quieter line under the amount. */
    detail?: ReactNode;
    disabled?: boolean;
    label?: ReactNode;
    /** Set when the form already paints this field's error, so the field does not repeat it. */
    invalid?: boolean;
    /** The caller's error id, so the input still names the message that paints it. */
    describedBy?: string;
    /** The draft the caller keeps, so a remount restores a half-typed figure and its submit guard. */
    initialDraft?: string | null;
    onDraft?: (pending: boolean) => void;
    /** Reports the text the field holds as a draft, or null while it shows the published figure. */
    onDraftText?: (text: string | null) => void;
    /** Runs after this field refuses a submit, so a form holding other drafts can point at the first one. */
    onRefused?: () => void;
    onValueChange?: (value: MoneyFieldValue) => void;
    /** A changed key replaces whatever draft the field holds, as a preset amount choice does. */
    replaceKey?: number;
    value?: MoneyFieldValue;
    defaultValue?: MoneyFieldValue;
}

export function MoneyField({
    className,
    codes = PICKABLE_CURRENCY_CODES,
    defaultValue,
    describedBy,
    detail,
    disabled,
    initialDraft,
    invalid = false,
    label,
    onDraft,
    onDraftText,
    onRefused,
    onValueChange,
    placeholder,
    ref,
    replaceKey = 0,
    value,
    ...props
}: MoneyFieldProps) {
    const { form } = useIntlayer("dashboard-transactions");
    const { amountIn } = useExchangeLocale();
    const locale = useNumberLocale();
    const { locale: uiLocale } = useLocale();
    const id = useId();
    const inputId = `${id}-amount`;
    const labelId = `${id}-label`;
    const warnId = `${id}-warning`;
    const input = useRef<HTMLInputElement>(null);
    const [warned, setWarned] = useState(false);
    const [draft, setDraft] = useState<string | null>(initialDraft ?? null);
    const [uncontrolled, setUncontrolled] = useState(defaultValue);
    const current = value ?? uncontrolled;
    const code = current?.code ?? codes[0] ?? "";
    const amount = current?.amount ?? null;
    const shown = draft ?? (amount === null ? "" : figureText(amount, code, locale));
    const committed = useRef<MoneyFieldValue>({ amount, code });
    const replace = useRef(replaceKey);
    const restoredPending =
        initialDraft !== null &&
        initialDraft !== undefined &&
        readCurrencyAmount(initialDraft, code, locale)?.publish === false;
    const held = useRef(restoredPending);
    const options = useMemo(() => currencyOptionsFor(codes, uiLocale), [codes, uiLocale]);
    const ownDescription = warned ? warnId : undefined;
    const inputDescription = invalid ? describedBy : ownDescription;
    const report = (pending: boolean) => {
        if (held.current === pending) {
            return;
        }
        held.current = pending;
        onDraft?.(pending);
    };
    useOnMount(() => {
        if (restoredPending) {
            setWarned(true);
            onDraft?.(true);
        }
    });
    useOnUnmount(() => report(false));
    useSubmitGuard(input, held, () => {
        setWarned(true);
        input.current?.focus();
        onRefused?.();
    });
    useOnChange([amount, code, replaceKey], ([nextAmount, nextCode, nextKey]) => {
        const replaced = replace.current !== nextKey;
        replace.current = nextKey;
        const last = committed.current;
        if (!replaced && last.amount === nextAmount && last.code === nextCode) {
            return;
        }
        const currencyChanged = last.code !== nextCode;
        committed.current = { amount: nextAmount, code: nextCode };
        // A suggestion can move under a draft, as a fee change does in Pay; a preset or a new currency replaces it.
        if (!replaced && !currencyChanged && held.current) {
            return;
        }
        setDraft(null);
        onDraftText?.(null);
        setWarned(false);
        report(false);
    });
    if (code === "") {
        return null;
    }
    const commit = (next: MoneyFieldValue) => {
        committed.current = next;
        if (value === undefined) {
            setUncontrolled(next);
        }
        onValueChange?.(next);
    };
    const typed = (event: ChangeEvent<HTMLInputElement>) => {
        const read = readCurrencyAmount(event.target.value, code, locale);
        if (read === null) {
            // The state did not change, so React would not repaint the refused key away.
            event.target.value = shown;
            return;
        }
        setDraft(read.text);
        onDraftText?.(read.text);
        report(!read.publish);
        if (read.publish) {
            setWarned(false);
            commit({ amount: read.amount, code });
        }
    };
    const blur = () => {
        if (held.current) {
            setWarned(true);
            return;
        }
        setDraft(null);
        onDraftText?.(null);
        setWarned(false);
    };
    const focus = (event: FocusEvent<HTMLInputElement>) => {
        event.currentTarget.select();
        if (!held.current && draft === null && amount !== null) {
            const text = draftAmount(amount, code, locale);
            setDraft(text);
            onDraftText?.(text);
        }
    };
    const paste = (event: ClipboardEvent<HTMLInputElement>) => {
        const pasted = event.clipboardData.getData("text");
        if (!carriesLabel(pasted)) {
            return;
        }
        event.preventDefault();
        const pastedAmount = readPastedAmount(pasted, code, locale);
        if (pastedAmount === null) {
            setWarned(true);
            return;
        }
        const text = pastedAmount.publish ? draftAmount(pastedAmount.amount ?? 0, code, locale) : pastedAmount.text;
        setDraft(text);
        onDraftText?.(text);
        report(!pastedAmount.publish);
        if (pastedAmount.publish) {
            setWarned(false);
            commit({ amount: pastedAmount.amount, code });
        }
    };
    const pick = (next: string) => {
        setDraft(null);
        onDraftText?.(null);
        setWarned(false);
        report(false);
        commit({ amount: amount === null ? null : roundMoney(amount, decimalsFor(next)), code: next });
    };
    return (
        <div
            className={cn(
                "rounded-app-lg bg-card has-[input:focus-visible]:ring-ring/30 flex w-full max-w-sm flex-col gap-1 border px-3.5 py-2.5 has-[input:focus-visible]:ring-3",
                className
            )}
            ref={ref}
            {...props}
        >
            {label === undefined ? null : (
                <label className="text-app-label text-app-muted" htmlFor={inputId} id={labelId}>
                    {label}
                </label>
            )}
            <div className="flex items-end justify-between gap-3">
                {codes.length > 1 ? (
                    <Pick
                        align="start"
                        className="w-auto max-w-full"
                        countUnit="currency"
                        disabled={disabled}
                        fallbackLabel={code}
                        labelledBy={label === undefined ? undefined : labelId}
                        onPick={pick}
                        options={options}
                        quiet
                        value={code}
                    />
                ) : (
                    <span className="text-app-body text-app-muted font-mono">{code}</span>
                )}
                <input
                    aria-describedby={inputDescription}
                    aria-invalid={warned || invalid || undefined}
                    aria-label={label === undefined ? amountIn(currencyDisplayFor(code).name) : undefined}
                    autoComplete="off"
                    className="dash-figure text-app-figure rounded-app-sm aria-invalid:text-destructive w-full min-w-0 bg-transparent text-right font-semibold outline-none"
                    disabled={disabled}
                    id={inputId}
                    inputMode="decimal"
                    onBlur={blur}
                    onChange={typed}
                    onFocus={focus}
                    onPaste={paste}
                    placeholder={placeholder ?? "0"}
                    ref={input}
                    spellCheck={false}
                    value={shown}
                />
            </div>
            {detail ? <span className="text-app-caption text-app-muted">{detail}</span> : null}
            {warned && !invalid ? (
                <span className="text-destructive text-app-label" id={warnId} role="alert">
                    {form.amountRequired}
                </span>
            ) : null}
        </div>
    );
}
