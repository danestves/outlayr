import ArrowDataTransferHorizontalIcon from "@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { decimalsFor, isUsdPegged, isUsdValued } from "@outlayr/money/currency";
import { accountLook } from "@outlayr/money/ledger-log";
import { P2P_QUOTE, P2P_RATE_TYPES } from "@outlayr/money/rates";
import type { MarketRateType } from "@outlayr/money/rates";
import type { FeeSide } from "@outlayr/money/transfer-reconcile";
import { useOnUnmount } from "@outlayr/shared/lifecycle";
import { Button } from "panelui-web/button";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { AccountTile } from "@/components/ledger/tiles";
import { useAmountDraft } from "@/components/ui/amount-draft";
import { ExchangeField } from "@/components/ui/exchange-field";
import { FeeInput } from "@/components/ui/fee-input";
import { parseAmount } from "@/lib/account-writes";
import { openAccounts } from "@/lib/dashboard-series-ledger";
import { readFee } from "@/lib/entry-writes";
import { useNumberLocale } from "@/lib/exchange-locale";
import { quoteRate } from "@/lib/exchange-quote";
import { money, wallTimeExists } from "@/lib/ledger";
import {
    currencyOf,
    editedTransfer,
    pairRateAt,
    repriced,
    swappedTransfer,
    transferBaseOf,
    transferInputOf,
    transferProblem,
    withAccounts,
    withTypedArrived,
    withTypedRate,
    withTypedSent,
} from "@/lib/transfer-writes";
import type { TransferDoc, TransferProblem, TransferValues } from "@/lib/transfer-writes";

import { DateRow, NoteSlot, QUIET_INPUT, Slot } from "./entry-form";

const FEE_SIDES = ["source", "destination"] as const satisfies readonly FeeSide[];
// Native offers EUR (BCV) only for money arriving in bolivars.
const EUR_REFERENCE_CURRENCY = "VES";

interface P2pQuote {
    label: string;
    rateType: MarketRateType;
}

// A VES leg against a USD-valued one quotes Binance P2P: the USDT market unless a pegged coin names its own.
function p2pQuoteOf(from: string, to: string): P2pQuote | null {
    if (from === to) {
        return null;
    }
    let other: string | null = null;
    if (from === P2P_QUOTE) {
        other = to;
    } else if (to === P2P_QUOTE) {
        other = from;
    }
    if (other === null || !isUsdValued(other)) {
        return null;
    }
    if (!isUsdPegged(other)) {
        return { label: "Binance", rateType: "binance" };
    }
    return {
        label: other === "USDT" ? "Binance" : `${other} (Binance)`,
        rateType: P2P_RATE_TYPES[other],
    };
}

/** The drawer's transfer editor. No Save: a choice saves at once, typing on blur, whatever is left on close. */
export function TransferEditor({
    children,
    doc,
    onDelete,
}: {
    children: ReactNode;
    doc: TransferDoc;
    onDelete: () => void;
}) {
    const { ledger } = useDashboard();
    const committer = useLedgerCommitter();
    const { bulk, detail, form } = useIntlayer("dashboard-transactions");
    const locale = useNumberLocale();
    const [base] = useState(() => transferBaseOf(ledger, doc, locale));
    const [values, setValues] = useState(base.start);
    const latest = useRef(values);
    const [replaced, setReplaced] = useState(0);
    const [rateReplaced, setRateReplaced] = useState(0);
    const [problem, setProblem] = useState<TransferProblem | null>(null);
    const dateInvalid = useRef(false);
    const timeInvalid = useRef(false);
    const amountDraft = useAmountDraft();
    const rateDraft = useAmountDraft();
    const arrivedDraft = useAmountDraft();
    const sourceFeeDraft = useAmountDraft();
    const destinationFeeDraft = useAmountDraft();
    const feeDraftOf = (side: FeeSide) => (side === "source" ? sourceFeeDraft : destinationFeeDraft);
    // Each fee side reports its own text, so a published destination cannot clear a source still being typed.
    const refreshFeeDrafts = (next: TransferValues) => {
        for (const side of FEE_SIDES) {
            const text = next.feeTexts[side];
            const currency = currencyOf(ledger.books, base, side === "destination" ? next.toId : next.fromId);
            const read = text === null ? null : readFee(text, currency, locale);
            feeDraftOf(side).report(text !== null && (read === null || !read.publish));
        }
    };
    const saved = useRef(JSON.stringify(transferInputOf(ledger, base, base.start, locale)));
    const save = (next: TransferValues) => {
        if (amountDraft.held.current || arrivedDraft.held.current) {
            setProblem("empty-leg");
            return;
        }
        if (rateDraft.held.current) {
            setProblem("rateMissing");
            return;
        }
        if (FEE_SIDES.some((side) => feeDraftOf(side).held.current)) {
            setProblem("fee");
            return;
        }
        const current = committer.current();
        const live = current.books.transfers.find((row) => row.localId === doc.localId);
        if (!live || live.deletedAt !== null) {
            return;
        }
        const input = transferInputOf(current, base, next, locale);
        const key = JSON.stringify(input);
        const missingTime = next.dateText !== "" && !wallTimeExists(next.dateText, current.offsetAt);
        let found: TransferProblem | null = null;
        if (dateInvalid.current) {
            found = "date";
        } else if (timeInvalid.current || missingTime) {
            found = "time";
        } else {
            found = transferProblem(current, live, input);
        }
        setProblem(found);
        if (found !== null || key === saved.current) {
            return;
        }
        saved.current = key;
        const rows = editedTransfer(current, live, input, Date.now());
        void committer.commit(rows, { failed: form.saveFailed.value }).then((kept) => {
            // Cleared, not restored: the save before this one may have failed too. A repeat send changes nothing.
            if (!kept && saved.current === key) {
                saved.current = "";
            }
        });
    };
    // Esc and J K unmount this with no blur to save on.
    useOnUnmount(() => save(latest.current));

    const pick = (next: TransferValues) => {
        latest.current = next;
        setValues(next);
        refreshFeeDrafts(next);
        save(next);
    };
    const change = (patch: Partial<TransferValues>) => {
        setValues((current) => {
            const next = { ...current, ...patch };
            latest.current = next;
            return next;
        });
        setProblem(null);
    };
    const sentCurrency = currencyOf(ledger.books, base, values.fromId);
    const arrivedCurrency = currencyOf(ledger.books, base, values.toId);
    const crossed = sentCurrency !== arrivedCurrency;
    const sent = parseAmount(values.sentText, decimalsFor(sentCurrency));
    const arrived = parseAmount(values.arrivedText, decimalsFor(arrivedCurrency));
    const custom = values.rateType === null || values.rateType === "custom";
    const p2p = p2pQuoteOf(sentCurrency, arrivedCurrency);
    const marketTypes: readonly MarketRateType[] = [
        "official",
        ...(arrivedCurrency === EUR_REFERENCE_CURRENCY ? (["eur_reference"] as const) : []),
        ...(p2p === null ? [] : [p2p.rateType]),
    ];
    // Native stores every P2P pick as "binance", so either P2P type reads as this pair's own.
    const isP2pType = values.rateType === "binance" || values.rateType === "binance_usdc";
    const storedType = p2p !== null && isP2pType ? p2p.rateType : values.rateType;
    const marketType = marketTypes.find((type) => type === storedType) ?? "official";
    const marketPair = crossed && !custom ? pairRateAt(ledger, base, values, marketType) : null;
    const textPair = sent > 0 && arrived > 0 ? arrived / sent : null;
    const customPair = custom ? (values.handRate ?? textPair) : null;
    const pair = custom ? customPair : (textPair ?? marketPair);
    const officialPair = crossed ? pairRateAt(ledger, base, values, "official") : null;
    const startSent = parseAmount(base.start.sentText, decimalsFor(sentCurrency));
    const startArrived = parseAmount(base.start.arrivedText, decimalsFor(arrivedCurrency));
    const settledPair = startSent > 0 && startArrived > 0 ? startArrived / startSent : null;
    const direction = quoteRate(officialPair ?? settledPair ?? 1).operator;
    const pickFrom = (fromId: string) => pick(withAccounts(ledger, base, values, fromId, values.toId, locale));
    const pickTo = (toId: string) => pick(withAccounts(ledger, base, values, values.fromId, toId, locale));
    const pickRate = (next: string) => {
        const market = marketTypes.find((type) => type === next);
        const priced = market ? repriced(ledger, base, values, market) : { ...values, rateType: next };
        if (priced === null) {
            setProblem("rateMissing");
            return;
        }
        // A chosen rate replaces the half-typed one, so the save below must not refuse it.
        rateDraft.report(false);
        setRateReplaced((count) => count + 1);
        pick(priced);
    };
    const pickDate = (dateText: string) => {
        // A settled transfer keeps its legs and rate: only a new transfer prices on the day it moves to.
        pick({ ...values, dateText });
    };

    const nameOf = (id: string) => ledger.books.accounts.find((row) => row.localId === id)?.name ?? "";
    const accountOptions = [
        ...openAccounts(ledger.books),
        ...ledger.books.accounts.filter(
            (row) => (row.localId === values.fromId || row.localId === values.toId) && row.archivedAt != null
        ),
    ].map((row) => ({
        icon: <AccountTile account={accountLook(row)} size="sm" />,
        label: row.name,
        value: row.localId,
    }));
    const rateNames = new Map<string, string>([
        ["binance", "Binance"],
        ...(p2p === null ? [] : ([[p2p.rateType, p2p.label]] as const)),
        ["custom", form.rateCustom.value],
        ["eur_reference", "EUR (BCV)"],
        [
            "official",
            [sentCurrency, arrivedCurrency].includes(EUR_REFERENCE_CURRENCY) ? "USD (BCV)" : form.rateOfficial.value,
        ],
    ]);
    let dateError: ReactNode = null;
    if (problem === "date") {
        dateError = form.dateRequired;
    }
    if (problem === "time") {
        dateError = form.timeRequired;
    }
    return (
        <div onBlur={() => save(latest.current)}>
            <ExchangeField
                amount={{
                    autoFocus: true,
                    code: sentCurrency,
                    invalid: problem === "empty-leg",
                    label: detail.sent.value,
                    onChange: (text) => change(withTypedSent(ledger, base, values, text)),
                    onDraft: amountDraft.report,
                    replaceKey: replaced,
                    text: values.sentText,
                }}
                error={problem === "empty-leg" ? form.amountRequired : null}
                from={{
                    label: detail.from.value,
                    onPick: pickFrom,
                    options: accountOptions,
                    value: values.fromId,
                }}
                rate={
                    crossed
                        ? {
                              direction,
                              edited: custom,
                              officialAmount:
                                  !amountDraft.pending && sent > 0 && officialPair !== null
                                      ? sent * officialPair
                                      : null,
                              officialPair,
                              officialSource: "BCV",
                              onDraft: rateDraft.report,
                              onPickSource: pickRate,
                              onRate: (next) => change(withTypedRate(ledger, base, values, next)),
                              onReset: () => pickRate("official"),
                              pair,
                              replaceKey: rateReplaced,
                              sourceCode: sentCurrency,
                              sourceLabel: rateNames.get("official") ?? form.rateOfficial.value,
                              sourceOptions: marketTypes.map((type) => ({
                                  label: rateNames.get(type) ?? type,
                                  value: type,
                              })),
                              sourceValue: custom ? "official" : marketType,
                              targetCode: arrivedCurrency,
                              error: problem === "rateMissing" ? form.rateMissing : null,
                          }
                        : null
                }
                result={{
                    code: arrivedCurrency,
                    label: detail.received.value,
                    muted: !crossed,
                    onChange: (text) => change(withTypedArrived(ledger, base, values, text)),
                    onDraft: arrivedDraft.report,
                    replaceKey: replaced,
                    text: values.arrivedText,
                    value: values.arrivedText.trim() === "" ? null : arrived,
                }}
                to={{
                    label: detail.to.value,
                    onPick: pickTo,
                    options: accountOptions,
                    value: values.toId,
                }}
            />
            <div className="mt-4">
                <Slot error={dateError} label={detail.date} quiet>
                    <DateRow
                        onChange={pickDate}
                        onDayInvalid={(invalid) => {
                            dateInvalid.current = invalid;
                        }}
                        onInvalid={(invalid) => {
                            timeInvalid.current = invalid;
                        }}
                        quiet
                        text={values.dateText}
                    />
                </Slot>
                {FEE_SIDES.map((side) => {
                    const text = values.feeTexts[side];
                    const feeIn = side === "source" ? sentCurrency : arrivedCurrency;
                    return text === null ? null : (
                        <Slot key={side} label={detail.fee} quiet>
                            <div className="flex min-w-0 items-center justify-end gap-1">
                                <FeeInput
                                    ariaLabel={detail.fee.value}
                                    className={`dash-figure ${QUIET_INPUT} w-24 px-1.5!`}
                                    currency={feeIn}
                                    invalid={problem === "fee"}
                                    onChange={(next) => change({ feeTexts: { ...values.feeTexts, [side]: next } })}
                                    onDraft={feeDraftOf(side).report}
                                    onWarn={() => setProblem("fee")}
                                    placeholder={money(0, feeIn)}
                                    value={text}
                                />
                                <span className="text-muted-foreground truncate text-sm">
                                    {detail.fromAccount({
                                        account: nameOf(side === "source" ? values.fromId : values.toId),
                                    })}
                                </span>
                                <Button
                                    aria-label={form.removeFee.value}
                                    className="text-muted-foreground -me-2"
                                    onClick={() => {
                                        feeDraftOf(side).report(false);
                                        pick({
                                            ...values,
                                            feeTexts: { ...values.feeTexts, [side]: null },
                                        });
                                    }}
                                    size="icon-sm"
                                    type="button"
                                    variant="ghost"
                                >
                                    <HugeiconsIcon icon={Cancel01Icon} size={15} />
                                </Button>
                            </div>
                        </Slot>
                    );
                })}
                {values.feeTexts.source === null ? (
                    <Slot label={detail.fee} quiet>
                        <Button
                            className="text-muted-foreground -me-2 ml-auto w-fit"
                            onClick={() => change({ feeTexts: { ...values.feeTexts, source: "" } })}
                            size="sm"
                            type="button"
                            variant="ghost"
                        >
                            {detail.addFee}
                        </Button>
                    </Slot>
                ) : null}
                <NoteSlot onChange={(note) => change({ note })} quiet text={values.note} />
            </div>
            {children}
            <div className="flex items-center gap-2 py-4">
                <Button
                    onClick={() => {
                        // The swap replaces every leg, so its drafts must clear before the save below reads them.
                        amountDraft.report(false);
                        arrivedDraft.report(false);
                        rateDraft.report(false);
                        setReplaced((count) => count + 1);
                        setRateReplaced((count) => count + 1);
                        pick(swappedTransfer(values));
                    }}
                    size="sm"
                    variant="outline"
                >
                    <HugeiconsIcon icon={ArrowDataTransferHorizontalIcon} size={14} />
                    {detail.swap}
                </Button>
                <Button onClick={onDelete} size="sm" variant="outline">
                    <HugeiconsIcon icon={Delete02Icon} size={14} />
                    {bulk.delete}
                </Button>
            </div>
        </div>
    );
}
