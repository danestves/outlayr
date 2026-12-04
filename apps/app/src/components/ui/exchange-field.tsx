import ArrowDataTransferHorizontalIcon from "@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon";
import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { decimalsFor } from "@outlayr/money/currency";
import { useOnChange, useOnUnmount } from "@outlayr/shared/lifecycle";
import { decimalMarkOf } from "panelui-web/exchange";
import { useId, useRef, useState } from "react";
import type { ClipboardEvent, ReactNode, RefObject } from "react";
import { useIntlayer } from "react-intlayer";

import { formatRate } from "@/components/dashboard/settings/currency-rates";
import { useSubmitGuard } from "@/components/ui/amount-draft";
import { Pick } from "@/components/ui/pick";
import type { PickOption } from "@/components/ui/pick";
import { parseAmount } from "@/lib/account-writes";
import { readPastedAmount } from "@/lib/currency-amount";
import { useNumberLocale } from "@/lib/exchange-locale";
import { figureText, pairOfDraft, quoteRate, RATE_DECIMALS, rateDraft, rateFigure } from "@/lib/exchange-quote";
import type { ExchangeOperator, QuotedRate } from "@/lib/exchange-quote";
import { carriesLabel } from "@/lib/labelled-amount";
import { readTyped } from "@/lib/typed-amount";
import { typedFigure } from "@/lib/typed-figure";
import { cn } from "@/lib/utils";

const RATE_ECHO = 1e-4;
const FOCUS = "focus-visible:ring-ring/30 rounded-app-sm outline-none focus-visible:ring-3";

export interface ExchangeLeg {
    countUnit?: "currency";
    detail?: ReactNode;
    disabled?: boolean;
    error?: ReactNode;
    label: string;
    onPick: (value: string) => void;
    options: readonly PickOption[];
    placeholder?: string;
    triggerRef?: RefObject<HTMLButtonElement | null>;
    value: string | null;
}

export interface ExchangeAmountInput {
    autoFocus?: boolean;
    code: string;
    describedBy?: string;
    invalid?: boolean;
    /** The leg the figure belongs to, such as "Price" or "You send". */
    label: string;
    onChange: (text: string) => void;
    onDraft?: (pending: boolean) => void;
    /** Called for every keystroke or paste the field accepts, so a stale warn can clear. */
    onEdit?: () => void;
    /** Set by ExchangeField when a refused submit must paint the field. */
    onWarn?: () => void;
    /** A changed key replaces whatever draft the field holds, as a preset amount choice does. */
    replaceKey?: number;
    text: string;
    warned?: boolean;
}

export interface ExchangeRateInput {
    direction: ExchangeOperator;
    edited: boolean;
    /** What the destination amount would be at the published rate, for the line under the result. */
    officialAmount?: number | null;
    /** The published rate the reset button restores, as target per source. */
    officialPair?: number | null;
    /** The short name shown in the reset button, such as "BCV". */
    officialSource?: string;
    onDraft?: (pending: boolean) => void;
    /** Called when the rate field starts being edited, so the result can hold the value it had before. */
    onEdit?: () => void;
    onPickSource: (value: string) => void;
    onRate: (pair: number) => void;
    onReset: () => void;
    /** The pair rate the form holds, target per source, or null when none is published. */
    pair: number | null;
    /** A changed key replaces whatever draft the field holds, as a rate preset does. */
    replaceKey?: number;
    readOnly?: boolean;
    sourceCode: string;
    sourceLabel: string;
    sourceOptions: readonly PickOption[];
    sourceValue: string;
    targetCode: string;
    error?: ReactNode;
}

export interface ExchangeResultInput {
    code: string;
    label: string;
    muted?: boolean;
    /** Set to let the figure be pinned, as a transfer's received amount can be. */
    onChange?: (text: string) => void;
    onDraft?: (pending: boolean) => void;
    onEdit?: () => void;
    replaceKey?: number;
    text?: string;
    value: number | null;
}

export interface ExchangeSwap {
    label: string;
    onSwap: () => void;
}

function figureOfText(text: string, code: string, locale: string) {
    const trimmed = text.trim();
    return trimmed === "" ? "" : figureText(parseAmount(trimmed, decimalsFor(code)), code, locale);
}

/** A field's draft report, plus the field's own warn paint when the draft clears. */
const watchDraft = (onDraft: ((pending: boolean) => void) | undefined, clear: () => void) => (pending: boolean) => {
    onDraft?.(pending);
    if (!pending) {
        clear();
    }
};

// Ungrouped, so deleting a digit mid-figure never leaves a broken thousands group the keystroke gate refuses.
function draftOfText(text: string, code: string, locale: string) {
    const trimmed = text.trim();
    return trimmed === "" ? "" : String(parseAmount(trimmed, decimalsFor(code))).replace(".", decimalMarkOf(locale));
}

/** A form error wins over the field's own refused-submit copy. */
const requiredMessage = (error: ReactNode, warned: boolean, copy: ReactNode) => {
    if (error) {
        return error;
    }
    return warned ? copy : null;
};

type ResultSnapshot = Pick<ExchangeResultInput, "text" | "value">;

/** A pending rate keeps the result it had when the edit began, so a published prefix never reprices the other side. */
const shownResultOf = (rateHeld: boolean, frozen: ResultSnapshot | null, live: ResultSnapshot): ResultSnapshot =>
    rateHeld && frozen !== null ? frozen : live;

const quoteOfPair = (pair: number | null | undefined): QuotedRate | null =>
    pair === null || pair === undefined ? null : quoteRate(pair);

function AmountInput({
    autoFocus = false,
    code,
    describedBy,
    invalid,
    label,
    onChange,
    onDraft,
    onEdit,
    onWarn,
    replaceKey = 0,
    text,
    warned = false,
}: ExchangeAmountInput) {
    const locale = useNumberLocale();
    const text$ = useIntlayer("exchange");
    const labelled = useRef(false);
    const held = useRef(false);
    const input = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState<string | null>(null);
    const shown = draft ?? figureOfText(text, code, locale);
    const committed = useRef<{ amount: number | null; code: string; text: string }>({ amount: null, code, text });
    const replace = useRef(replaceKey);
    const report = (pending: boolean) => {
        if (held.current === pending) {
            return;
        }
        held.current = pending;
        onDraft?.(pending);
    };
    useOnUnmount(() => report(false));
    useSubmitGuard(input, held, () => {
        onWarn?.();
        input.current?.focus();
    });
    useOnChange([text, code, replaceKey], ([nextText, nextCode, nextKey]) => {
        const amount = nextText.trim() === "" ? null : parseAmount(nextText, decimalsFor(nextCode));
        const replaced = replace.current !== nextKey;
        replace.current = nextKey;
        const last = committed.current;
        if (!replaced && last.amount === amount && last.code === nextCode && last.text === nextText) {
            return;
        }
        const currencyChanged = last.code !== nextCode;
        committed.current = { amount, code: nextCode, text: nextText };
        labelled.current = false;
        // A repriced figure can move under a pending draft, as the sent side does; a preset replaces it.
        if (!replaced && !currencyChanged && held.current) {
            return;
        }
        setDraft(null);
        report(false);
    });
    const typed = (event: { target: EventTarget }) => {
        if (!(event.target instanceof HTMLInputElement)) {
            return;
        }
        const figure = typedFigure(event.target.value, labelled.current);
        const read = readTyped(figure.figure, decimalsFor(code), locale);
        if (read === null) {
            // The state did not change, so React would not repaint the refused key away.
            event.target.value = shown;
            return;
        }
        labelled.current = figure.labelled;
        onEdit?.();
        setDraft(figure.figure);
        report(!read.publish);
        if (read.publish) {
            const emitted = read.amount === null ? "" : read.amount.toFixed(decimalsFor(code));
            committed.current = { amount: read.amount, code, text: emitted };
            // Fixed decimals, as the old field sent, so the writer never reads a fraction as thousands.
            onChange(emitted);
        }
    };
    const paste = (event: ClipboardEvent<HTMLInputElement>) => {
        const pasted = event.clipboardData.getData("text");
        // An apostrophe groups thousands, so its paste takes the reader's last-mark rule too.
        if (!carriesLabel(pasted)) {
            return;
        }
        event.preventDefault();
        const pastedAmount = readPastedAmount(pasted, code, locale);
        if (pastedAmount === null) {
            onWarn?.();
            return;
        }
        onEdit?.();
        setDraft(pastedAmount.text);
        report(!pastedAmount.publish);
        if (pastedAmount.publish) {
            const emitted = pastedAmount.amount === null ? "" : pastedAmount.amount.toFixed(decimalsFor(code));
            committed.current = { amount: pastedAmount.amount, code, text: emitted };
            onChange(emitted);
        }
    };
    const blur = () => {
        labelled.current = false;
        if (held.current) {
            onWarn?.();
            return;
        }
        setDraft(null);
        report(false);
        const figure = figureOfText(text, code, locale);
        if (figure === "") {
            return;
        }
        // Formatting stays in the input: a figure nobody changed must not reach the writer as a new amount.
        const decimals = decimalsFor(code);
        const heldAmount = text.trim() === "" ? null : parseAmount(text, decimals);
        if (heldAmount === null || parseAmount(figure, decimals) !== heldAmount) {
            onChange(figure);
        }
    };
    return (
        <div className="flex min-w-32 flex-1 items-baseline justify-end gap-1.5">
            <input
                aria-describedby={describedBy}
                aria-invalid={invalid || warned || undefined}
                aria-label={text$.legAmount({ leg: label, name: code }).value}
                autoComplete="off"
                autoFocus={autoFocus}
                className={cn(
                    "dash-figure text-app-figure w-full min-w-0 bg-transparent text-right font-semibold outline-none max-sm:text-[20px]",
                    FOCUS,
                    (invalid || warned) && "text-destructive"
                )}
                inputMode="decimal"
                onBlur={blur}
                onChange={typed}
                onFocus={() => {
                    if (held.current) {
                        return;
                    }
                    setDraft(draftOfText(text, code, locale));
                }}
                onPaste={paste}
                ref={input}
                size={1}
                spellCheck={false}
                value={shown}
            />
            <span className="text-app-label text-app-muted font-mono">{code}</span>
        </div>
    );
}

function RateInput({
    describedBy,
    direction,
    edited,
    onChange,
    onDraft,
    onEdit,
    onWarn,
    pair,
    replaceKey = 0,
    sourceCode,
    targetCode,
    warned = false,
}: {
    describedBy?: string;
    direction: ExchangeOperator;
    edited: boolean;
    onChange: (pair: number) => void;
    onDraft?: (pending: boolean) => void;
    onEdit?: () => void;
    onWarn?: () => void;
    pair: number | null;
    replaceKey?: number;
    sourceCode: string;
    targetCode: string;
    warned?: boolean;
}) {
    const locale = useNumberLocale();
    const text$ = useIntlayer("exchange");
    const held = useRef(false);
    const input = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState<{ direction: ExchangeOperator; text: string; touched: boolean } | null>(null);
    const committed = useRef({ edited, pair });
    const replace = useRef(replaceKey);
    const normalized = pair === null || !(pair > 0) ? null : quoteRate(pair);
    const heldDirection = normalized?.operator ?? direction;
    const shown = draft?.text ?? (normalized === null ? "" : rateFigure(normalized.value, locale));
    const operator = draft?.direction ?? heldDirection;
    const invalid = draft?.touched === true && pairOfDraft(draft.direction, draft.text, locale) === null;
    const report = (pending: boolean) => {
        if (held.current === pending) {
            return;
        }
        held.current = pending;
        onDraft?.(pending);
    };
    useOnUnmount(() => report(false));
    useSubmitGuard(input, held, () => {
        onWarn?.();
        input.current?.focus();
    });
    useOnChange([pair, edited, replaceKey], ([nextPair, nextEdited, nextKey]) => {
        const replaced = replace.current !== nextKey;
        replace.current = nextKey;
        if (!replaced && committed.current.pair === nextPair && committed.current.edited === nextEdited) {
            return;
        }
        const typed = draft === null ? null : pairOfDraft(draft.direction, draft.text, locale);
        // The form stores a per-USD rate rounded to 6 places, so a typed "3" comes back as 3.000003.
        const kept = typed !== null && nextPair !== null && Math.abs(nextPair - typed) <= typed * RATE_ECHO;
        committed.current = { pair: nextPair, edited: nextEdited };
        if (kept) {
            return;
        }
        // A repriced pair can move under a pending draft, as a changed sent amount does; a preset replaces it.
        if (!replaced && held.current) {
            return;
        }
        setDraft(null);
        report(false);
    });
    const label = text$.ratePer({
        from: operator === "×" ? targetCode : sourceCode,
        to: operator === "×" ? sourceCode : targetCode,
    });
    return (
        <span className="flex items-baseline gap-1.5">
            <span className="text-app-body text-app-muted font-mono">{operator}</span>
            <input
                aria-describedby={describedBy}
                aria-invalid={invalid || warned || undefined}
                aria-label={label.value}
                className={cn(
                    "text-app-body w-24 min-w-0 bg-transparent text-right font-mono tabular-nums outline-none",
                    FOCUS,
                    edited ? "border-app-ink border-b" : "border-app-rule border-b border-dotted",
                    (invalid || warned) && "text-destructive"
                )}
                inputMode="decimal"
                onBlur={() => {
                    if (held.current) {
                        onWarn?.();
                        return;
                    }
                    setDraft(null);
                    report(false);
                }}
                onChange={(event) => {
                    const text = event.target.value;
                    const read = readTyped(text, RATE_DECIMALS, locale);
                    if (read === null) {
                        event.target.value = shown;
                        return;
                    }
                    const next = pairOfDraft(operator, text, locale);
                    report(!read.publish || next === null);
                    setDraft({ direction: operator, text, touched: true });
                    if (read.publish && next !== null) {
                        committed.current = { edited: true, pair: next };
                        onChange(next);
                    }
                }}
                onFocus={() => {
                    if (held.current) {
                        return;
                    }
                    onEdit?.();
                    setDraft({
                        direction: heldDirection,
                        text: normalized === null ? "" : rateDraft(normalized.value, locale),
                        touched: false,
                    });
                }}
                ref={input}
                spellCheck={false}
                value={shown}
            />
        </span>
    );
}

function Leg({ className, leg }: { className?: string; leg: ExchangeLeg }) {
    const text = useIntlayer("exchange");
    const labelId = useId();
    return (
        <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
            <span className="text-app-label text-app-muted truncate" id={labelId}>
                {leg.label}
            </span>
            <Pick
                align="start"
                className="w-full min-w-0"
                countUnit={leg.countUnit}
                disabled={leg.disabled}
                invalid={Boolean(leg.error)}
                labelledBy={labelId}
                onPick={leg.onPick}
                options={leg.options}
                placeholder={leg.placeholder ?? text.currency.value}
                quiet
                triggerRef={leg.triggerRef}
                value={leg.value}
            />
            {leg.detail ? <span className="text-app-muted text-app-caption font-mono">{leg.detail}</span> : null}
            {leg.error ? (
                <span className="text-destructive text-app-label" role="alert">
                    {leg.error}
                </span>
            ) : null}
        </div>
    );
}

export function ExchangeField({
    amount,
    error,
    from,
    rate,
    result,
    swap,
    to,
}: {
    amount: ExchangeAmountInput;
    error?: ReactNode;
    from: ExchangeLeg;
    rate?: ExchangeRateInput | null;
    result: ExchangeResultInput;
    swap?: ExchangeSwap;
    to: ExchangeLeg;
}) {
    const text = useIntlayer("exchange");
    const { form } = useIntlayer("dashboard-transactions");
    const locale = useNumberLocale();
    const errorId = useId();
    const amountWarnId = useId();
    const rateWarnId = useId();
    const [amountWarned, setAmountWarned] = useState(false);
    const [resultWarned, setResultWarned] = useState(false);
    const [rateWarned, setRateWarned] = useState(false);
    const [rateHeld, setRateHeld] = useState(false);
    const [editResult, setEditResult] = useState<ResultSnapshot | null>(null);
    const amountDraft = watchDraft(amount.onDraft, () => setAmountWarned(false));
    const resultDraft = watchDraft(result.onDraft, () => setResultWarned(false));
    const rateReport = watchDraft(rate?.onDraft, () => setRateWarned(false));
    const ratePending = (pending: boolean) => {
        setRateHeld(pending);
        rateReport(pending);
    };
    const shownResult = shownResultOf(rateHeld, editResult, result);
    const quoted = quoteOfPair(rate?.pair);
    const official = quoteOfPair(rate?.officialPair);
    const edited = rate?.edited === true;
    const rateMessage = requiredMessage(rate?.error, rateWarned, form.rateRequired);
    const amountMessage = requiredMessage(error, amountWarned || resultWarned, form.amountRequired);
    const amountMessageId = error ? errorId : amountWarnId;
    return (
        <div className="flex w-full flex-col">
            <div className="flex items-end justify-between gap-3">
                <Leg leg={from} />
                <AmountInput
                    {...amount}
                    describedBy={amountMessage ? amountMessageId : amount.describedBy}
                    onDraft={amountDraft}
                    onEdit={() => setAmountWarned(false)}
                    onWarn={() => setAmountWarned(true)}
                    warned={amountWarned}
                />
            </div>
            {rate ? (
                <div className="app-rate-in flex flex-col">
                    <div className="mt-1 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                            {edited ? (
                                <>
                                    <span className="text-app-label text-app-muted">{text.myRate}</span>
                                    {official && rate.officialPair ? (
                                        <button
                                            aria-label={text.useOfficialRate.value}
                                            className={cn(
                                                "bg-app-fill text-app-caption text-app-muted hover:text-app-ink inline-flex items-center gap-1 px-1.5 py-0.5 font-mono tabular-nums",
                                                FOCUS
                                            )}
                                            onClick={() => {
                                                // The click replaces the draft, so Save must not stay refused.
                                                ratePending(false);
                                                rate.onReset();
                                            }}
                                            type="button"
                                        >
                                            <HugeiconsIcon icon={RefreshIcon} size={12} />
                                            {rate.officialSource ? `${rate.officialSource} ` : ""}
                                            {formatRate(official.value, locale)}
                                        </button>
                                    ) : null}
                                </>
                            ) : (
                                <Pick
                                    align="start"
                                    onPick={rate.onPickSource}
                                    options={rate.sourceOptions}
                                    placeholder={rate.sourceLabel}
                                    quiet
                                    value={rate.sourceValue}
                                />
                            )}
                        </div>
                        {rate.readOnly ? (
                            <span className="flex items-baseline gap-1.5">
                                <span className="text-app-body text-app-muted font-mono">
                                    {quoted?.operator ?? rate.direction}
                                </span>
                                <span className="text-app-body border-app-rule border-b border-dotted font-mono tabular-nums">
                                    {quoted === null ? "" : rateFigure(quoted.value, locale)}
                                </span>
                            </span>
                        ) : (
                            <RateInput
                                describedBy={rateMessage ? rateWarnId : undefined}
                                direction={rate.direction}
                                edited={edited}
                                onChange={rate.onRate}
                                onDraft={ratePending}
                                onEdit={() => setEditResult({ text: result.text, value: result.value })}
                                onWarn={() => setRateWarned(true)}
                                pair={rate.pair}
                                replaceKey={rate.replaceKey}
                                sourceCode={rate.sourceCode}
                                targetCode={rate.targetCode}
                                warned={rateWarned}
                            />
                        )}
                    </div>
                    {rateMessage ? (
                        <span className="text-destructive text-app-label text-right" id={rateWarnId} role="alert">
                            {rateMessage}
                        </span>
                    ) : null}
                    <div className="app-rule-in border-app-rule ms-auto mt-1.5 w-1/2 border-t" />
                </div>
            ) : null}
            <div className="flex flex-wrap items-end gap-3 pt-1">
                <Leg className="w-full sm:w-auto" leg={to} />
                <div className="flex min-w-0 flex-1 flex-col items-end gap-0.5">
                    <div className="flex w-full min-w-0 items-baseline justify-end gap-1.5">
                        {swap ? (
                            <button
                                aria-label={swap.label}
                                className={cn(
                                    "text-app-muted hover:text-app-ink focus-visible:ring-ring/30 inline-flex size-6 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-3",
                                    "bg-app-fill"
                                )}
                                onClick={swap.onSwap}
                                type="button"
                            >
                                <HugeiconsIcon icon={ArrowDataTransferHorizontalIcon} size={14} />
                            </button>
                        ) : null}
                        <span className="text-app-body text-app-muted font-mono">=</span>
                        {result.onChange && result.text !== undefined ? (
                            <AmountInput
                                code={result.code}
                                describedBy={amountMessage ? amountMessageId : undefined}
                                label={result.label}
                                onChange={result.onChange}
                                onDraft={resultDraft}
                                onEdit={() => setResultWarned(false)}
                                onWarn={() => setResultWarned(true)}
                                replaceKey={result.replaceKey}
                                text={shownResult.text ?? ""}
                                warned={resultWarned}
                            />
                        ) : (
                            <>
                                <span
                                    className={cn(
                                        "dash-figure text-app-heading font-medium tabular-nums",
                                        result.muted && "text-app-muted"
                                    )}
                                >
                                    {shownResult.value === null
                                        ? ""
                                        : figureText(shownResult.value, result.code, locale)}
                                </span>
                                <span className="text-app-label text-app-muted font-mono">{result.code}</span>
                            </>
                        )}
                    </div>
                    {rate?.officialAmount != null && edited ? (
                        <span className="text-app-caption text-app-muted font-mono">
                            {text.officialRate({
                                amount: figureText(rate.officialAmount, result.code, locale),
                            })}
                        </span>
                    ) : null}
                </div>
            </div>
            {amountMessage ? (
                <span className="text-destructive text-app-label mt-1" id={amountMessageId} role="alert">
                    {amountMessage}
                </span>
            ) : null}
        </div>
    );
}
