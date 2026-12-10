import { decimalsFor } from "@outlayr/money/currency";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { useRef, useState } from "react";
import type { ClipboardEvent, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { editableDoc, entryEdit, toAmount } from "@/lib/bulk-writes";
import type { EditRefusal } from "@/lib/bulk-writes";
import { draftAmount, readCurrencyAmount, readPastedAmount } from "@/lib/currency-amount";
import type { Ledger, LedgerRow } from "@/lib/dashboard-series-ledger";
import { useNumberLocale } from "@/lib/exchange-locale";
import { carriesLabel } from "@/lib/labelled-amount";
import { recordBooks } from "@/lib/ledger-db";
import { cn } from "@/lib/utils";

import { merchantOf } from "./entry-form";
import { entryNotices } from "./use-delete";
import { useHandler } from "./use-handler";

export type InlineField = "amount" | "tags";

export interface Editing {
    field: InlineField;
    id: string;
}

/** The entry an amount edit rewrites, with its figure as typed text, or null when the drawer's rules lock it. */
export function amountDraft(ledger: Ledger, row: LedgerRow, locale: string) {
    const doc = editableDoc(ledger.books, row.id);
    if (!doc) {
        return null;
    }
    const currency = doc.currency ?? ledger.currency;
    return { amount: doc.amount, currency, text: draftAmount(doc.amount, currency, locale) };
}

/** Each write answers with the message to show in the cell, or null once it has gone through. */
export function useInlineWrites() {
    const committer = useLedgerCommitter(entryNotices);
    const db = useLedgerDb();
    const locale = useNumberLocale();
    const { form } = useIntlayer("dashboard-transactions");
    const { inline } = useIntlayer("dashboard-ledger");
    const refusalText = (refusal: EditRefusal) => {
        if (refusal === "amount") {
            return form.amountRequired.value;
        }
        if (refusal === "split") {
            return form.splitOff.value;
        }
        return refusal === "rateMissing" ? form.rateMissing.value : form.saveFailed.value;
    };
    const amount = useHandler((row: LedgerRow, text: string): string | null => {
        const current = committer.current();
        const draft = amountDraft(current, row, locale);
        if (draft === null) {
            return form.saveFailed.value;
        }
        const read = readCurrencyAmount(text, draft.currency, locale);
        if (read === null || !read.publish || read.amount === null) {
            return form.amountRequired.value;
        }
        if (read.amount === draft.amount) {
            return null;
        }
        const edit = entryEdit(
            current,
            recordBooks(db),
            row.id,
            // Fixed decimals, or a metals figure's three-decimal tail would be read back as thousands.
            toAmount(read.amount.toFixed(decimalsFor(draft.currency))),
            (values) => form.feeNote({ merchant: merchantOf(current, values) }).value
        );
        if ("refusal" in edit) {
            return refusalText(edit.refusal);
        }
        committer.commitWithUndo(edit.rows, { failed: form.saveFailed.value, text: inline.amountSaved.value });
        return null;
    });
    return { amount };
}

export type InlineWrites = ReturnType<typeof useInlineWrites>;

interface EditorProps {
    addon: string | null;
    align: "end" | "start";
    code: string;
    initial: string;
    label: string;
    numeric: boolean;
    onCancel: () => void;
    onCommit: (text: string) => string | null;
    placeholder?: string;
}

function CellEditor({ addon, align, code, initial, label, numeric, onCancel, onCommit, placeholder }: EditorProps) {
    const locale = useNumberLocale();
    const { form } = useIntlayer("dashboard-transactions");
    const [text, setText] = useState(initial);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const field = useRef<HTMLInputElement>(null);
    // autoFocus only took on the first editor after a load, so the field focuses itself on attach.
    const attach = (node: HTMLInputElement | null) => {
        field.current = node;
        node?.focus();
        node?.select();
    };
    // Enter and Escape unmount the field, and a blur on the way out must not write a second time.
    const settled = useRef(false);
    const commit = () => {
        if (settled.current) {
            return;
        }
        // A draft still missing its last group keeps the field open instead of saving a partial figure.
        if (pending) {
            setError(form.amountRequired.value);
            field.current?.focus();
            return;
        }
        if (text === initial) {
            settled.current = true;
            onCancel();
            return;
        }
        const refused = onCommit(text);
        settled.current = refused === null;
        setError(refused);
    };
    const paste = (event: ClipboardEvent<HTMLInputElement>) => {
        const pasted = event.clipboardData.getData("text");
        // An apostrophe groups thousands, so its paste takes the reader's last-mark rule too.
        if (!carriesLabel(pasted)) {
            return;
        }
        event.preventDefault();
        const read = readPastedAmount(pasted, code, locale);
        if (read === null) {
            setError(form.amountRequired.value);
            return;
        }
        const shown = read.amount === null ? "" : draftAmount(read.amount, code, locale);
        setText(read.publish ? shown : read.text);
        setPending(!read.publish);
        setError(null);
    };
    const input = (
        <Input
            aria-label={label}
            className={align === "end" ? "text-end font-mono tabular-nums" : undefined}
            inputMode={numeric ? "decimal" : "text"}
            onBlur={commit}
            onChange={(event) => {
                const next = event.target.value;
                const read = readCurrencyAmount(next, code, locale);
                if (read === null) {
                    // The state did not change, so React would not repaint the refused key away.
                    event.target.value = text;
                    return;
                }
                setText(next);
                setPending(!read.publish);
                setError(null);
            }}
            onKeyDown={(event) => {
                if (event.key === "Enter") {
                    event.preventDefault();
                    commit();
                } else if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    settled.current = true;
                    onCancel();
                }
            }}
            onPaste={paste}
            placeholder={placeholder}
            ref={attach}
            size={addon === null ? "sm" : undefined}
            value={text}
        />
    );
    return (
        <Field
            className={`relative z-1 -my-1.5 gap-1 ${align === "end" ? "items-end" : "items-start"}`}
            invalid={error !== null}
        >
            {addon === null ? (
                input
            ) : (
                <Input.Group size="sm">
                    {input}
                    <Input.Addon align="end">
                        <span className="text-app-caption font-mono">{addon}</span>
                    </Input.Addon>
                </Input.Group>
            )}
            {error === null ? null : (
                <Field.Error className="max-w-full font-sans wrap-anywhere" match>
                    {error}
                </Field.Error>
            )}
        </Field>
    );
}

interface InlineCellProps extends Omit<EditorProps, "onCancel"> {
    children: ReactNode;
    editing: boolean;
    onEnd: () => void;
    onStart: () => void;
}

/** A cell's value that turns into its editor on click. */
export function CellButton({
    align,
    autoFocus = false,
    children,
    className,
    label,
    onFocus,
    onStart,
}: {
    align: "end" | "start";
    autoFocus?: boolean;
    children: ReactNode;
    className?: string;
    label: string;
    onFocus?: () => void;
    onStart: () => void;
}) {
    return (
        <button
            autoFocus={autoFocus}
            className={cn(
                "rounded-app-sm hover:bg-app-hover focus-visible:ring-ring/30 relative z-1 -mx-1.5 box-content flex min-h-6 w-full min-w-0 items-center px-1.5 outline-none focus-visible:ring-3",
                align === "end" ? "justify-end" : "justify-start",
                className
            )}
            onClick={onStart}
            onFocus={onFocus}
            type="button"
        >
            <span className="sr-only">{label}</span>
            {children}
        </button>
    );
}

/** A cell that shows its value and turns into a field on click, the way the drawer's own fields write. */
export function InlineCell({ children, editing, onEnd, onStart, ...editor }: InlineCellProps) {
    // A commit remounts the button, so the flash plays once and leaves no state behind.
    const [saved, setSaved] = useState(false);
    if (editing) {
        return (
            <CellEditor
                {...editor}
                onCancel={onEnd}
                onCommit={(text) => {
                    const refused = editor.onCommit(text);
                    if (refused === null) {
                        setSaved(true);
                        onEnd();
                    }
                    return refused;
                }}
            />
        );
    }
    return (
        <CellButton
            align={editor.align}
            className={saved ? "app-tint-flash" : undefined}
            label={editor.label}
            onStart={() => {
                setSaved(false);
                onStart();
            }}
        >
            {children}
        </CellButton>
    );
}
