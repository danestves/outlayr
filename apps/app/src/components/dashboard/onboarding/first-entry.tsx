import { decimalsFor } from "@outlayr/money/currency";
import { Button } from "panelui-web/button";
import { useId, useState } from "react";
import type { CSSProperties } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { useCategoryOptions } from "@/components/dashboard/transactions/entry-form";
import { Pick } from "@/components/ui/pick";
import { parseAmount } from "@/lib/account-writes";
import { blankAccount, blankValues, createdEntry, draftOf, entryProblem } from "@/lib/entry-writes";
import type { EntryProblem } from "@/lib/entry-writes";
import { useNumberLocale } from "@/lib/exchange-locale";
import { track } from "@/lib/launch-analytics";
import { currencyMark } from "@/lib/ledger";

import { Frame, HEADLINE, QUIET, focusOnMount, slotted } from "./chrome";
import { LedgerBand, LedgerPanel } from "./ledger-panel";
import type { ReminderAnswer } from "./ledger-panel";

const SLOT = "border-app-rule bg-app-input shadow-(--shadow-app-panel) h-11 rounded-app-sm border";
const SLOT_FOCUS = "has-focus-visible:border-app-tint has-focus-visible:ring-app-tint/22 has-focus-visible:ring-3";

export function FirstEntry({
    onLater,
    onSaved,
    reminder,
}: {
    onLater: () => void;
    onSaved: () => void;
    reminder: ReminderAnswer;
}) {
    const { firstEntry } = useIntlayer("dashboard-onboarding");
    const { ledger } = useDashboard();
    const committer = useLedgerCommitter();
    const options = useCategoryOptions(ledger, false);
    const [amountText, setAmountText] = useState("");
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [problem, setProblem] = useState<EntryProblem | null>(null);
    const amountId = useId();
    const categoryLabelId = useId();
    const numberLocale = useNumberLocale();
    const account = blankAccount(ledger, null);
    const currency = account?.currency ?? ledger.currency;
    const decimals = decimalsFor(currency);
    const amount = parseAmount(amountText, decimals);
    const ready = amount > 0 && categoryId !== null;
    const blank = (0).toFixed(decimals);
    const draft = amount > 0 || categoryId !== null ? { amount, categoryId } : null;
    // SAFETY: `--amount-width` is a valid inline custom property that the width utility reads.
    const amountWidth = { "--amount-width": `${Math.max(amountText.length, blank.length)}ch` } as CSSProperties;

    const save = () => {
        const at = Date.now();
        const current = committer.current();
        const values = { ...blankValues(current, account?.localId ?? null, at), amountText, categoryId };
        const draftRow = { ...draftOf(current, values, null, ""), date: at };
        const found = entryProblem(current, draftRow, null, at);
        setProblem(found);
        if (found === null) {
            void committer
                .commit(createdEntry(current, crypto.randomUUID(), draftRow, at), { failed: firstEntry.failed.value })
                .then((saved) => {
                    if (saved) {
                        track({
                            event: "transaction_saved",
                            properties: { mode: "create", source: "onboarding", transaction_type: "expense" },
                        });
                    }
                });
            onSaved();
        }
    };

    const parts = slotted(firstEntry.sentence.value, {
        amount: (
            <span className="flex flex-col gap-1.5 lg:contents" key="amount">
                <label className="text-app-label mb-0.5 block font-medium lg:sr-only" htmlFor={amountId}>
                    {firstEntry.amount}
                </label>
                <label
                    className={`dash-figure flex w-full cursor-text items-center px-3 lg:w-auto ${SLOT} ${SLOT_FOCUS}`}
                    htmlFor={amountId}
                >
                    <span className={amountText === "" ? "text-muted-foreground" : undefined}>
                        {currencyMark(currency, numberLocale)}
                    </span>
                    <input
                        aria-label={firstEntry.amount.value}
                        autoComplete="off"
                        className="placeholder:text-muted-foreground w-full min-w-0 flex-1 bg-transparent outline-none lg:w-[var(--amount-width)] lg:flex-none"
                        id={amountId}
                        inputMode="decimal"
                        onChange={(event) => {
                            setAmountText(event.target.value);
                            setProblem(null);
                        }}
                        placeholder={blank}
                        ref={focusOnMount}
                        style={amountWidth}
                        value={amountText}
                    />
                </label>
            </span>
        ),
        category: (
            <span className="flex flex-col gap-1.5 lg:contents" key="category">
                <span className="text-app-label mb-0.5 block font-medium lg:sr-only" id={categoryLabelId}>
                    {firstEntry.category}
                </span>
                <Pick
                    className="h-11 w-full lg:w-auto"
                    contentClassName="max-lg:[&_input]:text-app-field!"
                    labelledBy={categoryLabelId}
                    onPick={(next) => {
                        setCategoryId(next);
                        setProblem(null);
                    }}
                    options={options}
                    placeholder={firstEntry.category.value}
                    value={categoryId}
                />
            </span>
        ),
    });
    const tail = parts.at(-1);
    const tailIndex = parts.length - 1;
    // Keep the closing words on the same line as the last control, so a widening field cannot leave them alone.
    const tailJoins = tail !== undefined && !tail.key.startsWith("{") && parts.at(-2)?.key.startsWith("{") === true;

    return (
        <Frame
            band={<LedgerBand currency={ledger.currency} draft={draft} draftCurrency={currency} step="first-entry" />}
            current="first-entry"
            footer={
                <div className="flex items-center gap-2">
                    <Button className="ml-auto" onClick={onLater} size="lg" variant="ghost">
                        {firstEntry.later}
                    </Button>
                    <Button className="flex-1 lg:flex-none" disabled={!ready} onClick={save} size="lg">
                        {firstEntry.save}
                    </Button>
                </div>
            }
            panel={
                <LedgerPanel
                    currency={ledger.currency}
                    draft={draft}
                    draftCurrency={currency}
                    reminder={reminder}
                    step="first-entry"
                />
            }
            width="max-w-100"
        >
            <form
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    if (ready) {
                        save();
                    }
                }}
            >
                <h1 className={`mb-5 ${HEADLINE}`}>{firstEntry.title}</h1>
                <div className="text-app-heading flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center">
                    {parts.map((part, index) => {
                        if (tailJoins && index === tailIndex) {
                            return null;
                        }
                        const node = part.key.startsWith("{") ? (
                            part.node
                        ) : (
                            <span className="hidden lg:inline" key={`text-${index}`}>
                                {part.node}
                            </span>
                        );
                        if (tailJoins && tail !== undefined && index === tailIndex - 1) {
                            return (
                                <span className="lg:inline-flex lg:items-center lg:gap-2.5" key={part.key}>
                                    {node}
                                    <span className="hidden lg:inline">{tail.node}</span>
                                </span>
                            );
                        }
                        return node;
                    })}
                </div>
                <p className={`mt-3 ${QUIET}`}>{firstEntry.hint}</p>
                {problem === null ? null : (
                    <p className="text-app-spend text-app-label mt-3" role="alert">
                        {problem === "rateMissing" ? firstEntry.rateMissing : firstEntry.failed}
                    </p>
                )}
            </form>
        </Frame>
    );
}
