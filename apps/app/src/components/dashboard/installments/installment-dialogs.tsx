import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import BanIcon from "@hugeicons/core-free-icons/BanIcon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import { decimalsFor } from "@outlayr/money/currency";
import { accountLook } from "@outlayr/money/ledger-log";
import { isoDay } from "@outlayr/money/ledger-zone";
import { roundMoney } from "@outlayr/money/round";
import { useOnChange, useOnMount } from "@outlayr/shared/lifecycle";
import { useNavigate } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Select } from "panelui-web/select";
import { useToast } from "panelui-web/toast";
import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { DayField, FlowDialog, plainAmount } from "@/components/dashboard/accounts/fields";
import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { accountRows } from "@/components/dashboard/accounts/model";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { focusAmount } from "@/components/dashboard/transactions/entry-form";
import { AccountTile } from "@/components/ledger/tiles";
import { anyPendingDraft, useAmountDraft } from "@/components/ui/amount-draft";
import { MoneyField } from "@/components/ui/money-field";
import { SelectContent } from "@/components/ui/select-content";
import { parseAmount } from "@/lib/account-writes";
import { startOfDay } from "@/lib/dashboard-series-ledger";
import { wallInstant, wallText } from "@/lib/entry-writes";
import { freePayments } from "@/lib/installment-allocations";
import type { FreePayment } from "@/lib/installment-allocations";
import {
    allocatedPayment,
    deletedInstallment,
    editedInstallment,
    feeRows,
    outsidePayment,
    pendingDeletion,
} from "@/lib/installment-writes";
import type { CommitRow } from "@/lib/ledger-committer";
import { ledgerBooks } from "@/lib/ledger-db";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";
import {
    createdTransfer,
    newTransferInput,
    newTransferProblem,
    newTransferValues,
    pinnedArrival,
    transferAccounts,
} from "@/lib/transfer-create";
import type { NewTransferValues } from "@/lib/transfer-create";

import type { InstallmentFlow } from "./flow-context";
import { freshTarget, leftAfterPaying, liveOrder, owingAfter, openRows, planById, planViews } from "./model";
import type { InstallmentView, PlanView } from "./model";
import { useRowLabel } from "./parts";

const FOOTER_PILL = "min-w-max! px-3.5";
const LABEL = "data-invalid:text-foreground has-[[aria-invalid=true]]:text-foreground";
const NONE = "none";
const SUMMARY = "rounded-app-lg border px-3";
const SUMMARY_ROW = "text-app-label flex h-8.25 items-center justify-between gap-3 border-b last:border-0";

function SummaryRow({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className={SUMMARY_ROW}>
            <span className="text-muted-foreground min-w-0 truncate">{label}</span>
            <span className="dash-figure flex-none">{children}</span>
        </div>
    );
}

export function useDeleteInstallment() {
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const { edit, failed } = useIntlayer("dashboard-installments");
    const label = useRowLabel();
    return (view: PlanView, item: InstallmentView) => {
        committer.commitWithUndo(deletedInstallment(ledgerBooks(db), item.id, Date.now()), {
            failed: failed.value,
            text: edit.deleted({ installment: label(view, item) }).value,
        });
    };
}

function FeeToggle({ onAdd }: { onAdd: () => void }) {
    const { fee } = useIntlayer("dashboard-installments");
    return (
        <Button
            className="text-app-tint text-app-label! h-auto w-fit gap-1.5 p-0"
            onClick={onAdd}
            size="sm"
            type="button"
            variant="link"
        >
            <Glyph icon={Add01Icon} size={15} />
            {fee.add}
        </Button>
    );
}

function FeeField({
    amount,
    currency,
    onAmount,
    onDraft,
    onRemove,
}: {
    amount: number | null;
    currency: string;
    onAmount: (amount: number | null) => void;
    onDraft: (pending: boolean) => void;
    onRemove: () => void;
}) {
    const { fee } = useIntlayer("dashboard-installments");
    return (
        <div className="flex flex-col gap-2.5">
            <MoneyField
                className="max-w-none"
                codes={[currency]}
                label={fee.label}
                onDraft={onDraft}
                onValueChange={(next) => onAmount(next.amount)}
                ref={focusAmount}
                value={{ amount, code: currency }}
            />
            <Button
                className="text-muted-foreground text-app-label! h-auto w-fit gap-1.5 p-0 font-normal"
                onClick={onRemove}
                size="sm"
                type="button"
                variant="link"
            >
                <Glyph icon={Cancel01Icon} size={13} />
                {fee.remove}
            </Button>
        </div>
    );
}

interface Source {
    balance: number;
    currency: string;
    id: string;
    look: ReturnType<typeof accountLook>;
    name: string;
}

const PAID = "paid:";

function SourcePick({
    currency,
    onPick,
    payments,
    sources,
    value,
}: {
    currency: string;
    onPick: (id: string) => void;
    payments: readonly FreePayment[];
    sources: readonly Source[];
    value: string | null;
}) {
    const { pay } = useIntlayer("dashboard-installments");
    const { ledger } = useDashboard();
    const { money: format } = useDisplayFormat();
    const dateFormat = useDateFormat();
    const picked = sources.find((source) => source.id === value);
    const ban = <Glyph icon={BanIcon} className="text-muted-foreground" size={16} />;
    const already = payments.map((payment) => {
        const account = ledger.books.accounts.find(
            (row) => row.localId === payment.fromAccountId && row.deletedAt === null
        );
        const label = pay.paymentOf({
            date: dateFormat.day(isoDay(payment.date, ledger.offsetAt(payment.date))),
        }).value;
        return {
            ...payment,
            label: account ? `${label} · ${account.name}` : label,
            look: account ? accountLook(account) : null,
            value: `${PAID}${payment.transferId}`,
        };
    });
    const pickedPaid = already.find((payment) => payment.value === value);
    const tile = (look: ReturnType<typeof accountLook> | null) =>
        look ? <AccountTile account={look} size="sm" /> : ban;
    const items = [
        ...sources.map((source) => ({ label: source.name, value: source.id })),
        { label: pay.none.value, value: NONE },
        ...already.map(({ label, value: paid }) => ({ label, value: paid })),
    ];
    return (
        <Select items={items} onValueChange={(next) => next !== null && onPick(next)} value={value}>
            <Select.Trigger aria-label={pay.from.value}>
                {tile(picked?.look ?? pickedPaid?.look ?? null)}
                <Select.Value />
            </Select.Trigger>
            <SelectContent>
                {sources.map((source) => (
                    <Select.Item
                        icon={<AccountTile account={source.look} size="sm" />}
                        key={source.id}
                        value={source.id}
                    >
                        <span className="flex min-w-0 flex-1 items-center gap-3">
                            <span className="truncate">{source.name}</span>
                            <span className="dash-figure text-muted-foreground text-app-caption ms-auto">
                                {format(source.balance, source.currency)}
                            </span>
                        </span>
                    </Select.Item>
                ))}
                <Select.Item icon={ban} value={NONE}>
                    {pay.none}
                </Select.Item>
                {already.length > 0 ? (
                    <>
                        <Select.Separator />
                        <Select.Group>
                            <Select.GroupLabel>{pay.alreadyPaid}</Select.GroupLabel>
                            {already.map((payment) => (
                                <Select.Item icon={tile(payment.look)} key={payment.value} value={payment.value}>
                                    <span className="flex min-w-0 flex-1 items-center gap-3">
                                        <span className="truncate">{payment.label}</span>
                                        <span className="dash-figure text-muted-foreground text-app-caption ms-auto">
                                            {format(payment.free, currency)}
                                        </span>
                                    </span>
                                </Select.Item>
                            ))}
                        </Select.Group>
                    </>
                ) : null}
            </SelectContent>
        </Select>
    );
}

type PayProblem = "amount" | "date" | "over" | "rateMissing" | null;

function useSources(view: PlanView): Source[] {
    const { ledger, overview } = useDashboard();
    const open = new Set(transferAccounts(ledger.books).map((row) => row.localId));
    return accountRows(ledger, overview)
        .filter((row) => open.has(row.id) && row.id !== view.account.id)
        .map(({ balance, currency, id, look, name }) => ({ balance, currency, id, look, name }));
}

type Ledger = ReturnType<typeof useDashboard>["ledger"];

interface PayDraft {
    amount: number;
    date: number;
    fee: { amount: number; changed: boolean; note: string };
    owed: number;
    paid: { transferId: string } | null;
    source: Source | null;
    target: InstallmentView | null;
    values: NewTransferValues;
    view: PlanView;
}

function payRows(
    current: Ledger,
    { amount, date, fee, owed, paid, source, target, values, view }: PayDraft,
    at: number
): { problem: NonNullable<PayProblem> } | { rows: CommitRow[] } {
    if (!(amount > 0)) {
        return { problem: "amount" };
    }
    if (amount > owed) {
        return { problem: "over" };
    }
    const rows = target && fee.changed ? feeRows(current, view, target.id, fee, at) : [];
    if (paid !== null) {
        return {
            rows: [...rows, allocatedPayment(view, { amount, transferId: paid.transferId }, crypto.randomUUID(), at)],
        };
    }
    if (source === null) {
        return { rows: [...rows, outsidePayment(current.books, view, { amount, date }, crypto.randomUUID(), at)] };
    }
    const found = newTransferProblem(current, values);
    const draft = newTransferInput(current, values);
    if (found === "rateMissing" || found === "date") {
        return { problem: found };
    }
    if (found !== null || draft === null) {
        return { problem: "amount" };
    }
    const transfer = { ...draft, date: new Date(date), installmentPlanId: view.id };
    return { rows: [...rows, ...createdTransfer(current, crypto.randomUUID(), transfer, at)] };
}

function transferValues(
    ledger: Ledger,
    {
        amount,
        dateText,
        leaves,
        source,
        view,
    }: {
        amount: number | null;
        dateText: string;
        leaves: number | null | undefined;
        source: Source | null;
        view: PlanView;
    }
) {
    const amountText = amount === null ? "" : plainAmount(amount, view.currency);
    const bare: NewTransferValues = {
        arrivedByHand: false,
        arrivedText: "",
        dateText,
        feeText: "",
        fromId: source?.id ?? null,
        handRate: null,
        note: "",
        sentText: amountText,
        toId: view.account.id,
    };
    if (source === null || source.currency === view.currency) {
        return { leaves: null, values: bare };
    }
    const market = amount !== null && amount > 0 ? pinnedArrival(ledger, bare, amount).sentText : "";
    const marketAmount = market ? parseAmount(market, decimalsFor(source.currency)) : null;
    const shown = leaves === undefined ? marketAmount : leaves;
    return {
        leaves: shown,
        values: {
            ...bare,
            arrivedByHand: leaves !== undefined,
            arrivedText: amountText,
            sentText: shown === null ? "" : plainAmount(shown, source.currency),
        },
    };
}

function PaySummary({
    amount,
    currency,
    next,
    owed,
    sent,
    source,
}: {
    amount: number;
    currency: string;
    next: { amount: number; date: string; overdue: boolean } | null;
    owed: number;
    sent: number;
    source: Source | null;
}) {
    const { pay, status, v2 } = useIntlayer("dashboard-installments");
    const { money: format } = useDisplayFormat();
    return (
        <div className={SUMMARY}>
            {source ? (
                <SummaryRow label={pay.accountAfter({ account: source.name })}>
                    {format(roundMoney(source.balance - sent, decimalsFor(source.currency)), source.currency)}
                </SummaryRow>
            ) : null}
            <SummaryRow label={pay.leftAfter}>
                {format(leftAfterPaying({ currency, left: owed }, amount), currency)}
            </SummaryRow>
            {next ? (
                <SummaryRow label={next.overdue ? status.overdue : v2.nextPaymentOn({ date: next.date })}>
                    {format(next.amount, currency)}
                </SummaryRow>
            ) : null}
        </div>
    );
}

function PayTitle({ all, target, view }: { all: boolean; target: InstallmentView | null; view: PlanView }) {
    const { pay, status } = useIntlayer("dashboard-installments");
    return (
        <span className="flex items-center gap-2">
            {all ? pay.allTitle({ name: view.name }) : pay.title({ account: view.name })}
            {target?.overdue ? (
                <Badge className="text-app-caption! h-6 rounded-md px-2 font-medium" variant="warning">
                    {status.overdue}
                </Badge>
            ) : null}
        </span>
    );
}

function PayDateError({
    dateCopy,
    problem,
    rateCopy,
}: {
    dateCopy: ReactNode;
    problem: PayProblem;
    rateCopy: ReactNode;
}) {
    if (problem === "rateMissing") {
        return <Field.Error match>{rateCopy}</Field.Error>;
    }
    if (problem === "date") {
        return <Field.Error match>{dateCopy}</Field.Error>;
    }
    return null;
}

function useAmountError(problem: PayProblem, currency: string, owed: number): ReactNode {
    const { pay } = useIntlayer("dashboard-installments");
    const { money: format } = useDisplayFormat();
    if (problem === "amount") {
        return pay.amountRequired({ zero: format(0, currency) });
    }
    return problem === "over" ? pay.overLeft({ amount: format(owed, currency) }) : null;
}

const positiveOrNull = (amount: number) => (amount > 0 ? amount : null);

const shownAmountOf = (payment: FreePayment | null, typed: number | null | undefined, suggested: number) => {
    if (payment !== null) {
        return positiveOrNull(Math.min(suggested, payment.free));
    }
    return typed === undefined ? positiveOrNull(suggested) : typed;
};

const pickValueOf = (payment: FreePayment | null, paidGone: boolean, source: Source | null) => {
    if (paidGone) {
        return null;
    }
    return payment === null ? (source?.id ?? NONE) : `${PAID}${payment.transferId}`;
};

const paidGoneOf = (paidId: string | null, payment: FreePayment | null) => paidId !== null && payment === null;

function SourceHint({ payment, source, view }: { payment: FreePayment | null; source: Source | null; view: PlanView }) {
    const { pay } = useIntlayer("dashboard-installments");
    const { money: format } = useDisplayFormat();
    if (payment !== null) {
        return (
            <Field.Description className="text-muted-foreground text-app-label">
                {pay.free({
                    amount: format(payment.toAmount, view.currency),
                    free: format(payment.free, view.currency),
                })}
            </Field.Description>
        );
    }
    if (source !== null) {
        return null;
    }
    return (
        <Field.Description className="text-muted-foreground text-app-label">
            {pay.noneHint({ account: view.account.name })}
        </Field.Description>
    );
}

function PaySubmitLabel({
    amount,
    currency,
    payment,
    pending,
}: {
    amount: number;
    currency: string;
    payment: FreePayment | null;
    pending: boolean;
}) {
    const { pay } = useIntlayer("dashboard-installments");
    const { money: format } = useDisplayFormat();
    if (amount <= 0) {
        return pay.submitEmpty;
    }
    if (payment !== null) {
        return pay.apply({ amount: format(amount, currency) });
    }
    return pending ? pay.submitEmpty : pay.submit({ amount: format(amount, currency) });
}

const showPaySummary = (amount: number, error: ReactNode, pending: boolean): boolean =>
    amount > 0 && error === null && !pending;

function FeeControls({
    currency,
    feeAmount,
    feeOpen,
    onAdd,
    onAmount,
    onDraft,
    onRemove,
    target,
}: {
    currency: string;
    feeAmount: number | null;
    feeOpen: boolean;
    onAdd: () => void;
    onAmount: (value: number | null) => void;
    onDraft: (pending: boolean) => void;
    onRemove: () => void;
    target: InstallmentView | null;
}) {
    if (target === null) {
        return null;
    }
    if (!feeOpen) {
        return <FeeToggle onAdd={onAdd} />;
    }
    return (
        <FeeField amount={feeAmount} currency={currency} onAmount={onAmount} onDraft={onDraft} onRemove={onRemove} />
    );
}

function nextOpenAfter(view: PlanView, target: InstallmentView | null): InstallmentView | null {
    if (target === null) {
        return null;
    }
    return (
        view.rows
            .filter((item) => item.status !== "paid" && item.id !== target.id)
            .toSorted((a, b) => a.day.localeCompare(b.day))[0] ?? null
    );
}

function PayIntro({
    amount,
    feeDelta,
    nextAfter,
    target,
    view,
}: {
    amount: number;
    feeDelta: number;
    nextAfter: InstallmentView | null;
    target: InstallmentView | null;
    view: PlanView;
}) {
    const { pay, row: rowCopy } = useIntlayer("dashboard-installments");
    if (target === null) {
        return null;
    }
    const order = liveOrder(view);
    const targetOrder = order.get(target.id);
    const nextOrder = nextAfter === null ? undefined : order.get(nextAfter.id);
    const total = targetOrder?.total ?? view.count;
    let text: ReactNode;
    if (target.sequence === 0) {
        text = pay.subtitleUpfront({ name: view.name });
    } else if (
        nextAfter !== null &&
        amount >= roundMoney(target.remaining + nextAfter.remaining + feeDelta, decimalsFor(view.currency))
    ) {
        text = rowCopy.installmentsTwo({
            count: total,
            first: targetOrder?.index ?? target.sequence,
            second: nextOrder?.index ?? nextAfter.sequence,
        });
    } else {
        text = rowCopy.installment({ count: total, index: targetOrder?.index ?? target.sequence });
    }
    return <Dialog.Description className="text-app-body -mt-1 mb-3">{text}</Dialog.Description>;
}

/** Until the person edits it the fee follows the books, so paying never undoes a fee that synced in meanwhile. */
/** Its own hook so the compiler keys it on the ledger alone: typing in the dialog must not rewalk every transfer. */
function useFreePayments(planId: string) {
    const { ledger } = useDashboard();
    return freePayments(ledger.books, planId, ledger.now);
}

function useFeeDraft(saved: number, openFirst: boolean) {
    const [opened, setFeeOpen] = useState(openFirst);
    const [typed, setFeeAmount] = useState<number | null | undefined>(undefined);
    const untouched = typed === undefined;
    return {
        feeAmount: untouched ? positiveOrNull(saved) : typed,
        feeOpen: opened || (untouched && saved > 0),
        setFeeAmount,
        setFeeOpen,
    };
}

function PayDialog({
    all,
    feeFirst,
    focus,
    onClose,
    view,
}: {
    all: boolean;
    feeFirst: boolean;
    focus: InstallmentView | null;
    onClose: () => void;
    view: PlanView;
}) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const toast = useToast();
    const { cancel, failed, fee: feeCopy, pay } = useIntlayer("dashboard-installments");
    const { money: format } = useDisplayFormat();
    const dateFormat = useDateFormat();
    const formId = useId();
    const amountErrorId = useId();
    const sources = useSources(view);
    const label = useRowLabel();
    const target = all ? null : (focus ?? view.next);
    const nextAfter = all ? null : nextOpenAfter(view, target);
    const [openedAt] = useState(Date.now);
    const [sourceId, setSourceId] = useState(
        () => newTransferValues(ledger, view.account.id, 0, openedAt).fromId ?? sources[0]?.id ?? NONE
    );
    const targetFee = target?.fee ?? 0;
    const { feeAmount, feeOpen, setFeeAmount, setFeeOpen } = useFeeDraft(targetFee, feeFirst);
    const [typed, setTyped] = useState<number | null | undefined>(undefined);
    const [typedLeaves, setTypedLeaves] = useState<number | null | undefined>(undefined);
    const [leavesReplaced, setLeavesReplaced] = useState(0);
    const [paidId, setPaidId] = useState<string | null>(null);
    const [amountReplaced, setAmountReplaced] = useState(0);
    const amountDraft = useAmountDraft();
    const leavesDraft = useAmountDraft();
    const feeDraft = useAmountDraft();
    const [day, setDay] = useState(ledger.today);
    const [problem, setProblem] = useState<PayProblem>(null);
    const [serverOwed, setServerOwed] = useState<number | null>(null);
    const dateInvalid = useRef(false);
    const { currency } = view;
    const decimals = decimalsFor(currency);
    const fee = feeAmount ?? 0;
    const feeDelta = roundMoney(fee - targetFee, decimals);
    const owed = roundMoney(view.left + feeDelta, decimals);
    const suggested = all ? owed : roundMoney((target?.remaining ?? 0) + feeDelta, decimals);
    const payments = useFreePayments(view.id);
    const payment = paidId === null ? null : (payments.find((each) => each.transferId === paidId) ?? null);
    const paidGone = paidGoneOf(paidId, payment);
    const shownAmount = shownAmountOf(payment, typed, suggested);
    const amount = shownAmount ?? 0;
    const source = payment === null ? (sources.find((each) => each.id === sourceId) ?? null) : null;
    const pickValue = pickValueOf(payment, paidGone, source);
    const dateText = `${day}T${wallText(openedAt, ledger).split("T")[1] ?? "12:00"}`;
    const { leaves, values } = transferValues(ledger, {
        amount: shownAmount,
        dateText,
        leaves: typedLeaves,
        source,
        view,
    });
    const sent = source ? parseAmount(values.sentText, decimalsFor(source.currency)) : 0;
    const amountError = useAmountError(problem, currency, serverOwed ?? owed);
    const change =
        <Value,>(set: (value: Value) => void) =>
        (value: Value) => {
            set(value);
            setServerOwed(null);
            setProblem(null);
        };
    const submit = (at: number) => {
        if (paidGone) {
            toast.add({ title: pay.changed.value });
            onClose();
            return;
        }
        if (payment === null && dateInvalid.current) {
            setProblem("date");
            return;
        }
        const current = { ...ledger, books: ledgerBooks(db) };
        const freshViews = planViews(current);
        // Another device can pay the pinned row between render and submit; never retarget a typed fee.
        if (target !== null && freshTarget(freshViews, view.id, target.id) === null) {
            toast.add({ title: pay.changed.value });
            onClose();
            return;
        }
        const freshView = planById(freshViews, view.id);
        if (freshView === null) {
            toast.add({ title: pay.changed.value });
            onClose();
            return;
        }
        // The plan's left shrinks with a sync too, so the draft is checked against the books, not the render.
        const freshOwed = roundMoney(freshView.left + feeDelta, decimals);
        if (amount > freshOwed) {
            setServerOwed(freshOwed);
            setProblem("over");
            return;
        }
        if (payment !== null) {
            const fresh = freePayments(current.books, view.id, at).find(
                (each) => each.transferId === payment.transferId
            );
            if (!fresh || fresh.free < amount) {
                toast.add({ title: pay.changed.value });
                onClose();
                return;
            }
        }
        const outcome = payRows(
            current,
            {
                amount,
                date: day === ledger.today ? at : wallInstant(dateText, ledger),
                fee: {
                    amount: fee,
                    changed: target !== null && feeDelta !== 0,
                    note: feeCopy.note({ order: view.name }).value,
                },
                owed: freshOwed,
                paid: payment === null ? null : { transferId: payment.transferId },
                source,
                target,
                values,
                view,
            },
            at
        );
        if ("problem" in outcome) {
            setProblem(outcome.problem);
            return;
        }
        const saved =
            payment === null
                ? pay.saved({ amount: format(amount, currency), name: view.name })
                : pay.applied({ amount: format(amount, currency), name: view.name });
        void committer.commit(outcome.rows, {
            failed: failed.value,
            saved: saved.value,
        });
        onClose();
    };
    const pending = anyPendingDraft(amountDraft, leavesDraft, feeDraft);
    const dim = amountError !== null || !(amount > 0) || pending;
    const projected = owingAfter(view, amount, target === null ? null : { add: feeDelta, id: target.id });
    const dateField = (
        <Field invalid={problem === "rateMissing" || problem === "date"}>
            <Field.Label className={LABEL}>{pay.date}</Field.Label>
            <DayField
                day={day}
                invalid={problem === "date"}
                label={pay.date.value}
                max={ledger.today}
                onDay={change(setDay)}
                onInvalid={(invalid) => {
                    dateInvalid.current = invalid;
                    setProblem((last) => {
                        if (invalid) {
                            return "date";
                        }
                        return last === "date" ? null : last;
                    });
                }}
                trailing
            />
            <PayDateError dateCopy={pay.dateRequired} problem={problem} rateCopy={pay.noRate} />
        </Field>
    );
    const pick = (id: string) => {
        const nextPaid = id.startsWith(PAID) ? id.slice(PAID.length) : null;
        if ((nextPaid !== null) !== (paidId !== null)) {
            setAmountReplaced((count) => count + 1);
        }
        if (nextPaid === null) {
            setSourceId(id);
        } else {
            dateInvalid.current = false;
        }
        setPaidId(nextPaid);
        setTypedLeaves(undefined);
        setLeavesReplaced((count) => count + 1);
        setProblem(null);
    };
    const fromField = (
        <Field>
            <Field.Label className={LABEL}>{pay.from}</Field.Label>
            <SourcePick currency={currency} onPick={pick} payments={payments} sources={sources} value={pickValue} />
            <SourceHint payment={payment} source={source} view={view} />
        </Field>
    );
    return (
        <FlowDialog label={<PayTitle all={all} target={target} view={view} />}>
            <Dialog.Body>
                <PayIntro amount={amount} feeDelta={feeDelta} nextAfter={nextAfter} target={target} view={view} />
                <form
                    aria-label={target ? label(view, target) : undefined}
                    className="flex flex-col gap-3.5"
                    id={formId}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        // oxlint-disable-next-line react/purity -- runs on submit, not during render.
                        submit(Date.now());
                    }}
                >
                    <Field invalid={amountError !== null}>
                        <MoneyField
                            className={amountError === null ? "max-w-none" : "border-destructive max-w-none"}
                            codes={[currency]}
                            describedBy={amountErrorId}
                            disabled={payment !== null}
                            invalid={amountError !== null}
                            label={pay.amount}
                            onDraft={amountDraft.report}
                            onValueChange={(next) => change(setTyped)(next.amount)}
                            ref={focusAmount}
                            replaceKey={amountReplaced}
                            value={{ amount: shownAmount, code: currency }}
                        />
                        {amountError ? (
                            <Field.Error id={amountErrorId} match role="alert">
                                {amountError}
                            </Field.Error>
                        ) : null}
                    </Field>
                    {all || payment !== null ? (
                        <>
                            {payment === null ? dateField : null}
                            {fromField}
                        </>
                    ) : (
                        <div className="grid grid-cols-2 items-start gap-3">
                            {fromField}
                            {dateField}
                        </div>
                    )}
                    {source && source.currency !== currency ? (
                        <MoneyField
                            className="max-w-none"
                            codes={[source.currency]}
                            label={pay.leaves({ account: source.name })}
                            onDraft={leavesDraft.report}
                            onValueChange={(next) => change(setTypedLeaves)(next.amount)}
                            replaceKey={leavesReplaced}
                            value={{ amount: leaves, code: source.currency }}
                        />
                    ) : null}
                    <FeeControls
                        currency={currency}
                        feeAmount={feeAmount}
                        feeOpen={feeOpen}
                        onAdd={() => setFeeOpen(true)}
                        onAmount={(next) => {
                            setFeeOpen(true);
                            change(setFeeAmount)(next);
                        }}
                        onDraft={feeDraft.report}
                        onRemove={() => {
                            setFeeOpen(false);
                            setFeeAmount(null);
                        }}
                        target={target}
                    />
                    {showPaySummary(amount, amountError, pending) ? (
                        <PaySummary
                            amount={amount}
                            currency={currency}
                            next={
                                projected === null
                                    ? null
                                    : {
                                          amount: projected.remaining,
                                          date: dateFormat.day(projected.day),
                                          overdue: projected.day < ledger.today,
                                      }
                            }
                            owed={owed}
                            sent={sent}
                            source={source}
                        />
                    ) : null}
                </form>
            </Dialog.Body>
            <Dialog.Footer className="grid grid-cols-2">
                <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                <Button className={dim ? `opacity-50 ${FOOTER_PILL}` : FOOTER_PILL} form={formId} type="submit">
                    <PaySubmitLabel amount={amount} currency={currency} payment={payment} pending={pending} />
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

function EditInstallment({ item, onClose, view }: { item: InstallmentView; onClose: () => void; view: PlanView }) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const { cancel, edit, failed, fee: feeCopy, pay } = useIntlayer("dashboard-installments");
    const remove = useDeleteInstallment();
    const { money: format } = useDisplayFormat();
    const label = useRowLabel();
    const formId = useId();
    const amountErrorId = useId();
    const { currency } = view;
    const decimals = decimalsFor(currency);
    const [day, setDay] = useState(item.day);
    const [typed, setTyped] = useState<number | null>(item.amount);
    const [feeOpen, setFeeOpen] = useState(item.fee > 0);
    const [feeAmount, setFeeAmount] = useState<number | null>(item.fee > 0 ? item.fee : null);
    const amountDraft = useAmountDraft();
    const feeDraft = useAmountDraft();
    const [tried, setTried] = useState(false);
    const amount = typed ?? 0;
    const fee = feeAmount ?? 0;
    const invalid = tried && !(amount > 0);
    const submit = (at: number) => {
        setTried(true);
        if (!(amount > 0)) {
            return;
        }
        const books = ledgerBooks(db);
        const doc = books.installments.find((row) => row.localId === item.id);
        if (!doc) {
            onClose();
            return;
        }
        const dueDate = day === item.day ? doc.dueDate : startOfDay(ledger, day);
        const rows: CommitRow[] = [];
        if (amount !== item.amount || dueDate !== doc.dueDate) {
            rows.push(...editedInstallment(books, item.id, { amount, dueDate }, at));
        }
        if (roundMoney(fee - item.fee, decimals) !== 0) {
            const current = { ...ledger, books };
            rows.push(
                ...feeRows(current, view, item.id, { amount: fee, note: feeCopy.note({ order: view.name }).value }, at)
            );
        }
        if (rows.length > 0) {
            void committer.commit(rows, { failed: failed.value, saved: edit.saved.value });
        }
        onClose();
    };
    return (
        <FlowDialog label={label(view, item)}>
            <Dialog.Body>
                <form
                    className="flex flex-col gap-3.5"
                    id={formId}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        // oxlint-disable-next-line react/purity -- runs on submit, not during render.
                        submit(Date.now());
                    }}
                >
                    <Field>
                        <Field.Label className={LABEL}>{edit.due}</Field.Label>
                        <DayField day={day} label={edit.due.value} onDay={setDay} trailing />
                    </Field>
                    <Field invalid={invalid}>
                        <MoneyField
                            className={invalid ? "border-destructive max-w-none" : "max-w-none"}
                            codes={[currency]}
                            describedBy={invalid ? amountErrorId : undefined}
                            invalid={invalid}
                            label={pay.amount}
                            onDraft={amountDraft.report}
                            onValueChange={(next) => setTyped(next.amount)}
                            value={{ amount: typed, code: currency }}
                        />
                        {invalid ? (
                            <Field.Error id={amountErrorId} match role="alert">
                                {edit.amountRequired({ zero: format(0, currency) })}
                            </Field.Error>
                        ) : null}
                    </Field>
                    {feeOpen ? (
                        <FeeField
                            amount={feeAmount}
                            currency={currency}
                            onAmount={setFeeAmount}
                            onDraft={feeDraft.report}
                            onRemove={() => {
                                setFeeOpen(false);
                                setFeeAmount(null);
                            }}
                        />
                    ) : (
                        <FeeToggle onAdd={() => setFeeOpen(true)} />
                    )}
                    {fee > 0 && amount > 0 && !amountDraft.pending && !feeDraft.pending ? (
                        <div className={SUMMARY}>
                            <SummaryRow label={edit.installment}>{format(amount, currency)}</SummaryRow>
                            <SummaryRow label={feeCopy.label}>+ {format(fee, currency)}</SummaryRow>
                            <SummaryRow label={edit.totalDue}>
                                {format(roundMoney(amount + fee, decimals), currency)}
                            </SummaryRow>
                        </div>
                    ) : null}
                </form>
            </Dialog.Body>
            <Dialog.Footer>
                {item.status === "paid" ? null : (
                    <Button
                        className={`text-destructive me-auto ${FOOTER_PILL}`}
                        onClick={() => {
                            remove(view, item);
                            onClose();
                        }}
                        variant="secondary"
                    >
                        {edit.delete}
                    </Button>
                )}
                <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                <Button
                    className={amountDraft.pending || feeDraft.pending ? `opacity-50 ${FOOTER_PILL}` : FOOTER_PILL}
                    form={formId}
                    type="submit"
                >
                    {edit.save}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

function DeletePending({ onClose, view }: { onClose: () => void; view: PlanView }) {
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const { cancel, deletePending: copy, failed } = useIntlayer("dashboard-installments");
    const { money: format } = useDisplayFormat();
    const navigate = useNavigate();
    const open = openRows(view);
    const amount = format(view.left, view.currency);
    const whole = view.paid === 0;
    let body: ReactNode = copy.body({ amount, count: open.length, name: view.name });
    if (whole) {
        body = copy.whole({ account: view.account.name, amount: format(view.price, view.currency), name: view.name });
    } else if (open.length === 1) {
        body = copy.bodyOne({ amount, name: view.name });
    }
    const remove = () => {
        const rows = pendingDeletion(ledgerBooks(db), view, Date.now());
        onClose();
        committer.commitWithUndo(rows, {
            after: whole
                ? navigate({ to: "/installments", viewTransition: viewTransition("push-left", { back: true }) })
                : undefined,
            failed: failed.value,
            text: copy.done({ name: view.name }).value,
        });
    };
    return (
        <FlowDialog label={copy.title}>
            <Dialog.Body>
                <Dialog.Description className="text-wrap">{body}</Dialog.Description>
            </Dialog.Body>
            <Dialog.Footer>
                <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                <Button className={FOOTER_PILL} onClick={remove} variant="destructive">
                    {copy.confirm}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

export function InstallmentDialogs({
    flow,
    onClose,
}: {
    flow: InstallmentFlow;
    onClose: () => void;
    onSwitch: (flow: InstallmentFlow) => void;
}) {
    const { ledger } = useDashboard();
    const toast = useToast();
    const { pay } = useIntlayer("dashboard-installments");
    const view = planById(planViews(ledger), flow.planId);
    const stale =
        flow.kind === "pay" && flow.installmentId !== undefined && flow.installmentId !== (view?.next?.id ?? null);
    const changed = () => toast.add({ title: pay.changed.value });
    // Another device can pay or delete the row; a dialog for that id must close rather than retarget and keep its fee.
    useOnMount(() => {
        if (stale) {
            changed();
            onClose();
        }
        return undefined;
    });
    useOnChange([stale], ([isStale]) => {
        if (isStale) {
            changed();
            onClose();
        }
        return undefined;
    });
    if (!view) {
        return null;
    }
    switch (flow.kind) {
        case "pay":
        case "payAll": {
            if (!view.next || stale) {
                return null;
            }
            return (
                <PayDialog
                    all={flow.kind === "payAll"}
                    feeFirst={flow.kind === "pay" && flow.fee === true}
                    focus={view.next}
                    key={flow.kind === "payAll" ? `payAll:${view.id}` : `pay:${view.next.id}`}
                    onClose={onClose}
                    view={view}
                />
            );
        }
        case "edit": {
            const item = view.rows.find((row) => row.id === flow.installmentId);
            return item ? <EditInstallment item={item} key={item.id} onClose={onClose} view={view} /> : null;
        }
        default: {
            return <DeletePending onClose={onClose} view={view} />;
        }
    }
}
