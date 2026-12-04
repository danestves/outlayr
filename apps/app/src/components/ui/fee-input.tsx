import { useOnChange, useOnMount, useOnUnmount } from "@outlayr/shared/lifecycle";
import { Input } from "panelui-web/input";
import { useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useIntlayer } from "react-intlayer";

import { useSubmitGuard } from "@/components/ui/amount-draft";
import { readFee } from "@/lib/entry-writes";
import { useNumberLocale } from "@/lib/exchange-locale";

/**
 * A card fee: an amount in `currency` or a percent. The typed-amount rule holds a group still being written as a
 * draft, refuses one that can never close, and warns on blur or submit without dropping what was typed.
 */
export function FeeInput({
    ariaLabel,
    className,
    currency,
    disabled,
    invalid = false,
    onDraft,
    onChange,
    onWarn,
    placeholder,
    value,
}: {
    ariaLabel?: string;
    className?: string;
    currency: string;
    disabled?: boolean;
    /** Set by the form when a submit already refused the pending draft. */
    invalid?: boolean;
    onDraft?: (pending: boolean) => void;
    onChange: (text: string, publish: boolean) => void;
    onWarn?: () => void;
    placeholder?: string;
    value: string;
}) {
    const { form } = useIntlayer("dashboard-transactions");
    const locale = useNumberLocale();
    const warnId = useId();
    const input = useRef<HTMLInputElement>(null);
    const held = useRef(false);
    const [warned, setWarned] = useState(false);
    const committed = useRef({ currency, value });
    const pendingOf = (text: string, code: string) => {
        const read = readFee(text, code, locale);
        return read === null || !read.publish;
    };
    const pending = pendingOf(value, currency);
    const report = (next: boolean) => {
        held.current = next;
        onDraft?.(next);
    };
    useOnMount(() => {
        report(pendingOf(value, currency));
    });
    useOnUnmount(() => report(false));
    useSubmitGuard(input, held, () => {
        setWarned(true);
        onWarn?.();
        input.current?.focus();
    });
    useOnChange([value, currency], ([nextValue, nextCurrency]) => {
        const last = committed.current;
        if (last.value === nextValue && last.currency === nextCurrency) {
            return;
        }
        committed.current = { currency: nextCurrency, value: nextValue };
        setWarned(false);
        report(pendingOf(nextValue, nextCurrency));
    });
    const change = (event: ChangeEvent<HTMLInputElement>) => {
        const next = event.target.value;
        const read = readFee(next, currency, locale);
        if (read === null) {
            // The state did not change, so React would not repaint the refused key away.
            event.target.value = value;
            return;
        }
        committed.current = { currency, value: next };
        onChange(next, read.publish);
        report(!read.publish);
        if (read.publish) {
            setWarned(false);
        }
    };
    const blur = () => {
        if (!held.current) {
            return;
        }
        setWarned(true);
        onWarn?.();
    };
    const shown = (invalid && pending) || warned;
    return (
        <div className="flex min-w-0 flex-col gap-0.5">
            <Input
                aria-describedby={shown ? warnId : undefined}
                aria-invalid={shown || undefined}
                aria-label={ariaLabel}
                className={className}
                disabled={disabled}
                inputMode="decimal"
                onBlur={blur}
                onChange={change}
                placeholder={placeholder}
                ref={input}
                value={value}
            />
            {shown ? (
                <span className="text-destructive text-app-label" id={warnId} role="alert">
                    {form.amountRequired}
                </span>
            ) : null}
        </div>
    );
}
