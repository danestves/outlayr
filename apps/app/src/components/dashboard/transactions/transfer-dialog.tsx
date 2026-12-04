import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { decimalsFor } from "@outlayr/money/currency";
import { accountLook } from "@outlayr/money/ledger-log";
import { roundMoney } from "@outlayr/money/round";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Input } from "panelui-web/input";
import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { FlowDialog } from "@/components/dashboard/accounts/fields";
import { accountRows, cardPayAmounts, isCard, statementOf } from "@/components/dashboard/accounts/model";
import type { AccountRow } from "@/components/dashboard/accounts/model";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { AccountTile } from "@/components/ledger/tiles";
import { useAmountDraft } from "@/components/ui/amount-draft";
import { ExchangeField } from "@/components/ui/exchange-field";
import { FeeInput } from "@/components/ui/fee-input";
import { parseAmount } from "@/lib/account-writes";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import { wallInstant, wallText } from "@/lib/entry-writes";
import { useNumberLocale } from "@/lib/exchange-locale";
import { quoteDirection } from "@/lib/exchange-quote";
import { wallTimeExists } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import {
    arrivalAmount,
    createdTransfer,
    currencyPerUsd,
    marketRate,
    newTransferInput,
    newTransferProblem,
    newTransferValues,
    pinnedArrival,
    repriced,
    resetRate,
    rewired,
    swapped,
    transferAccounts,
    withArrived,
    withRate,
    withSent,
} from "@/lib/transfer-create";
import type { NewTransferProblem, NewTransferValues } from "@/lib/transfer-create";

import { DateRow, KindTabs, Slot } from "./entry-form";

type CardCopy = ReturnType<typeof useIntlayer<"dashboard-transactions">>["detail"]["card"];

const PAY_ON = "border-app-tint/60 bg-app-tint/14 text-app-tint hover:bg-app-tint/18";

const payFill = (selected: boolean) => `min-w-0 justify-between ${selected ? PAY_ON : ""}`;

function CardPayButtons({
    card,
    copy,
    ledger,
    onChange,
    values,
}: {
    card: AccountRow;
    copy: CardCopy;
    ledger: Ledger;
    onChange: (next: NewTransferValues) => void;
    values: NewTransferValues;
}) {
    const { money } = useDisplayFormat();
    const { full, statement } = cardPayAmounts(ledger, card);
    const from = ledger.books.accounts.find((row) => row.localId === values.fromId)?.currency ?? ledger.currency;
    const arrival = parseAmount(
        from === card.currency ? values.sentText : values.arrivedText,
        decimalsFor(card.currency)
    );
    const picked = (amount: number | null) => amount !== null && amount > 0 && amount === arrival;
    const statementOn = picked(statement);
    const fullOn = !statementOn && picked(full);
    const pick = (amount: number) => onChange(pinnedArrival(ledger, values, amount));
    return (
        <div className="grid grid-cols-2 gap-2">
            <Button
                aria-pressed={statementOn}
                className={statement === null ? "min-w-0 justify-center" : payFill(statementOn)}
                disabled={statement === null || statement === 0}
                onClick={() => {
                    if (statement) {
                        pick(statement);
                    }
                }}
                size="sm"
                type="button"
                variant="outline"
            >
                {statement === null ? (
                    <span className="min-w-0 truncate">{copy.noStatement}</span>
                ) : (
                    <>
                        <span className="min-w-0 truncate">{copy.statement}</span>
                        <span className="shrink-0 font-mono tabular-nums">
                            {statement === 0 ? copy.paid : money(statement, card.currency)}
                        </span>
                    </>
                )}
            </Button>
            <Button
                aria-pressed={fullOn}
                className={payFill(fullOn)}
                disabled={full === 0}
                onClick={() => pick(full)}
                size="sm"
                type="button"
                variant="outline"
            >
                <span className="min-w-0 truncate">{copy.full}</span>
                <span className="shrink-0 font-mono tabular-nums">{money(full, card.currency)}</span>
            </Button>
        </div>
    );
}

/** Saves a new transfer the way the dialog does, and answers with the problem that stopped it. */
export function useAddTransfer() {
    const { ledger } = useDashboard();
    const committer = useLedgerCommitter();
    const { flows } = useIntlayer("dashboard-accounts");
    const { form } = useIntlayer("dashboard-transactions");
    const locale = useNumberLocale();
    return (values: NewTransferValues): NewTransferProblem | null => {
        const at = Date.now();
        const current = committer.current();
        const found = newTransferProblem(current, values, locale);
        const name = (id: string | null) => current.books.accounts.find((row) => row.localId === id)?.name ?? "";
        const feeNote = flows.transferFeeNote({ from: name(values.fromId), to: name(values.toId) }).value;
        const draft = newTransferInput(current, values, feeNote, locale);
        if (found !== null || draft === null) {
            return found ?? "amount";
        }
        const date = values.dateText === wallText(at, ledger) ? at : wallInstant(values.dateText, ledger);
        const created = createdTransfer(current, crypto.randomUUID(), { ...draft, date: new Date(date) }, at);
        void committer.commit(created, { failed: form.saveFailed.value, saved: flows.transferSaved.value });
        return null;
    };
}

function fieldErrors(
    problem: NewTransferProblem | "time" | null,
    crossed: boolean,
    copy: { amount: ReactNode; feeOverAmount: ReactNode; noRate: ReactNode }
) {
    // A same-currency transfer has no rate row to carry the message, but still needs a USD rate to save.
    const noRate = problem === "rateMissing" && !crossed ? copy.noRate : null;
    return {
        amount: problem === "amount" ? copy.amount : noRate,
        fee: problem === "feeOverAmount" ? copy.feeOverAmount : null,
    };
}

export function TransferDialog({
    accountId,
    onClose,
    onKind,
    seed,
}: {
    accountId: string;
    onClose: () => void;
    onKind?: (income: boolean) => void;
    seed?: NewTransferValues;
}) {
    const { ledger, overview } = useDashboard();
    const { flows } = useIntlayer("dashboard-accounts");
    const { detail, form } = useIntlayer("dashboard-transactions");
    const { money } = useDisplayFormat();
    const locale = useNumberLocale();
    const rows = accountRows(ledger, overview);
    const [values, setValues] = useState<NewTransferValues>(() => {
        if (seed) {
            return seed;
        }
        const row = rows.find((each) => each.id === accountId);
        const statement = row && statementOf(ledger, row);
        return newTransferValues(ledger, accountId, row && isCard(row) ? (statement?.due ?? 0) : null, Date.now());
    });
    const [problem, setProblem] = useState<NewTransferProblem | "time" | null>(null);
    const dateInvalid = useRef(false);
    const timeInvalid = useRef(false);
    const [round, setRound] = useState(0);
    const [replaced, setReplaced] = useState(0);
    const [rateReplaced, setRateReplaced] = useState(0);
    const amountDraft = useAmountDraft();
    const rateDraft = useAmountDraft();
    const arrivedDraft = useAmountDraft();
    const feeDraft = useAmountDraft();
    const formId = useId();
    const addTransfer = useAddTransfer();
    const change = (next: NewTransferValues) => {
        setValues(next);
        setProblem(null);
    };
    const open = transferAccounts(ledger.books);
    const here = ledger.books.accounts.find((row) => row.localId === accountId);
    const options = [...open, ...(here && !open.includes(here) ? [here] : [])].map((row) => ({
        icon: <AccountTile account={accountLook(row)} size="sm" />,
        label: row.name,
        value: row.localId,
    }));
    const currencyOf = (id: string | null) =>
        ledger.books.accounts.find((row) => row.localId === id)?.currency ?? ledger.currency;
    const [fromCurrency, toCurrency] = [currencyOf(values.fromId), currencyOf(values.toId)];
    const crossed = fromCurrency !== toCurrency;
    const card = rows.find((row) => row.id === values.toId && isCard(row)) ?? null;
    // A fee still being written publishes nothing, so previews do not price a half-typed figure.
    const pricedValues = feeDraft.pending ? { ...values, feeText: "" } : values;
    const input = newTransferInput(ledger, pricedValues, "", locale);
    const balanceLine = (id: string | null, delta: number) => {
        const held = rows.find((row) => row.id === id);
        if (!held) {
            return null;
        }
        const before = money(held.balance, held.currency);
        return delta === 0 ? before : flows.balanceThen({ after: money(held.balance + delta, held.currency), before });
    };
    const fee = input?.fees?.source?.amount ?? 0;
    const sent = parseAmount(values.sentText, decimalsFor(fromCurrency));
    const arrived = parseAmount(values.arrivedText, decimalsFor(toCurrency));
    const official = marketRate(ledger, fromCurrency, toCurrency, values.dateText);
    const handPair = values.arrivedByHand
        ? (values.handRate ?? (sent - fee > 0 && arrived > 0 ? arrived / (sent - fee) : null))
        : null;
    const rateSourceName = [fromCurrency, toCurrency].includes("VES") ? "USD (BCV)" : form.rateOfficial.value;
    const resultValue = (() => {
        if (crossed) {
            return values.arrivedText.trim() === "" ? null : arrived;
        }
        return values.sentText.trim() === "" ? null : roundMoney(sent - fee, decimalsFor(toCurrency));
    })();
    const withFee = (feeText: string) => {
        const next = { ...values, feeText };
        // A hand rate still applies to what is left after the fee.
        return values.arrivedByHand ? withSent(ledger, next, next.sentText, locale) : repriced(ledger, next, locale);
    };
    const cardPay =
        card === null ? null : (
            <CardPayButtons
                card={card}
                copy={detail.card}
                ledger={ledger}
                onChange={(next) => {
                    setReplaced((count) => count + 1);
                    setRateReplaced((count) => count + 1);
                    change(next);
                }}
                values={values}
            />
        );
    let dateError: ReactNode = null;
    if (problem === "date") {
        dateError = form.dateRequired;
    }
    if (problem === "time") {
        dateError = form.timeRequired;
    }
    const errors = fieldErrors(problem, crossed, {
        amount: form.amountRequired,
        feeOverAmount: flows.transferFeeOverAmount,
        noRate: flows.transferNoRate,
    });
    const submit = (another: boolean) => {
        if (dateInvalid.current) {
            setProblem("date");
            return;
        }
        if (timeInvalid.current || (values.dateText !== "" && !wallTimeExists(values.dateText, ledger.offsetAt))) {
            setProblem("time");
            return;
        }
        if (amountDraft.held.current) {
            setProblem("amount");
            return;
        }
        if (rateDraft.held.current) {
            setProblem("rateMissing");
            return;
        }
        if (arrivedDraft.held.current) {
            setProblem("amount");
            return;
        }
        if (feeDraft.held.current) {
            setProblem("fee");
            return;
        }
        const found = addTransfer(values);
        setProblem(found);
        if (found !== null) {
            return;
        }
        if (another) {
            change({
                ...values,
                arrivedByHand: false,
                arrivedText: "",
                feeText: "",
                handRate: null,
                note: "",
                sentText: "",
            });
            setRound((count) => count + 1);
        } else {
            onClose();
        }
    };
    return (
        <FlowDialog label={flows.newTransfer}>
            <Dialog.Body>
                <form
                    className="flex flex-col gap-3.5"
                    id={formId}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
                        submit(submitter instanceof HTMLButtonElement && submitter.name === "addAnother");
                    }}
                >
                    {onKind ? (
                        <KindTabs onPick={(next) => onKind(next === "income")} transfer value="transfer" wide />
                    ) : null}
                    <ExchangeField
                        key={round}
                        amount={{
                            autoFocus: true,
                            code: fromCurrency,
                            invalid: problem === "amount",
                            label: flows.youSend.value,
                            onChange: (text) => change(withSent(ledger, values, text, locale)),
                            onDraft: amountDraft.report,
                            replaceKey: replaced,
                            text: values.sentText,
                        }}
                        error={errors.amount}
                        from={{
                            detail: amountDraft.pending
                                ? undefined
                                : balanceLine(values.fromId, input ? -(input.fromAmount + fee) : 0),
                            error: problem === "accounts" ? flows.transferNeedsAccounts : null,
                            label: detail.from.value,
                            onPick: (id) => change(rewired(ledger, values, id, values.toId)),
                            options,
                            value: values.fromId,
                        }}
                        rate={
                            crossed
                                ? {
                                      direction: quoteDirection(
                                          currencyPerUsd(ledger, fromCurrency, values.dateText),
                                          currencyPerUsd(ledger, toCurrency, values.dateText)
                                      ),
                                      edited: values.arrivedByHand,
                                      officialAmount: amountDraft.pending
                                          ? null
                                          : arrivalAmount(ledger, pricedValues, official, locale),
                                      officialPair: official,
                                      officialSource: "BCV",
                                      onDraft: rateDraft.report,
                                      onPickSource: () => undefined,
                                      onRate: (pair) => change(withRate(ledger, values, pair, locale)),
                                      onReset: () => {
                                          // The official rate replaces the typed draft, so Save must not stay refused.
                                          rateDraft.report(false);
                                          setRateReplaced((count) => count + 1);
                                          change(resetRate(ledger, values, locale));
                                      },
                                      pair: handPair ?? official,
                                      replaceKey: rateReplaced,
                                      sourceCode: fromCurrency,
                                      sourceLabel: rateSourceName,
                                      sourceOptions: [{ label: rateSourceName, value: "official" }],
                                      sourceValue: "official",
                                      targetCode: toCurrency,
                                      error: problem === "rateMissing" ? flows.transferNoRate : null,
                                  }
                                : null
                        }
                        result={{
                            code: toCurrency,
                            label: detail.received.value,
                            muted: !crossed,
                            onChange: crossed ? (text) => change(withArrived(ledger, values, text)) : undefined,
                            onDraft: arrivedDraft.report,
                            replaceKey: replaced,
                            text: crossed ? values.arrivedText : undefined,
                            value: amountDraft.pending ? null : resultValue,
                        }}
                        swap={{
                            label: flows.swap.value,
                            onSwap: () => {
                                setReplaced((count) => count + 1);
                                setRateReplaced((count) => count + 1);
                                change(swapped(ledger, values));
                            },
                        }}
                        to={{
                            detail:
                                amountDraft.pending || arrivedDraft.pending
                                    ? undefined
                                    : balanceLine(values.toId, input?.toAmount ?? 0),
                            error: problem === "same-account" ? flows.transferSameAccount : null,
                            label: detail.to.value,
                            onPick: (id) => change(rewired(ledger, values, values.fromId, id)),
                            options,
                            value: values.toId,
                        }}
                    />
                    {cardPay}
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[3fr_2fr]">
                        <Slot error={dateError} label={form.date} quiet={false}>
                            <DateRow
                                onChange={(dateText) => change(repriced(ledger, { ...values, dateText }, locale))}
                                onDayInvalid={(invalid) => {
                                    dateInvalid.current = invalid;
                                }}
                                onInvalid={(invalid) => {
                                    timeInvalid.current = invalid;
                                }}
                                quiet={false}
                                text={values.dateText}
                            />
                        </Slot>
                        <Slot error={errors.fee} label={detail.fee} quiet={false}>
                            <FeeInput
                                currency={fromCurrency}
                                invalid={problem === "fee" || errors.fee !== null}
                                onChange={(text, publish) =>
                                    change(publish ? withFee(text) : { ...values, feeText: text })
                                }
                                onDraft={feeDraft.report}
                                onWarn={() => setProblem("fee")}
                                placeholder={flows.noFee.value}
                                value={values.feeText}
                            />
                        </Slot>
                    </div>
                    <Slot label={form.note} quiet={false}>
                        <Input
                            onChange={(event) => change({ ...values, note: event.target.value })}
                            placeholder={flows.optional.value}
                            value={values.note}
                        />
                    </Slot>
                </form>
            </Dialog.Body>
            <Dialog.Footer>
                <Button onClick={onClose} variant="secondary">
                    {flows.cancel}
                </Button>
                <Button form={formId} type="submit">
                    {flows.saveTransfer}
                </Button>
                {/* Enter must keep saving, so this stays after Save in the DOM and moves left in the flex row. */}
                <Button className="order-first" form={formId} name="addAnother" type="submit" variant="secondary">
                    {form.addAnother}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

export function TransferNoAccounts({
    onClose,
    onCreate,
    onKind,
}: {
    onClose: () => void;
    onCreate: () => void;
    onKind?: (income: boolean) => void;
}) {
    const { flows } = useIntlayer("dashboard-accounts");
    const { form } = useIntlayer("dashboard-transactions");
    const { transfer } = useIntlayer("dashboard-shell");
    return (
        <FlowDialog label={flows.newTransfer}>
            <Dialog.Body className="flex flex-col gap-3.5">
                {onKind ? (
                    <KindTabs onPick={(next) => onKind(next === "income")} transfer value="transfer" wide />
                ) : null}
                <p className="border-border text-app-label text-muted-foreground rounded-app-md border px-3 py-2.5">
                    {transfer.intro}
                </p>
            </Dialog.Body>
            <Dialog.Footer>
                <Button onClick={onClose} variant="secondary">
                    {flows.cancel}
                </Button>
                <Button onClick={onCreate}>
                    <HugeiconsIcon icon={Add01Icon} strokeWidth={1.5} />
                    {form.createAccount}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}
