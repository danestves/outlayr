import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import SquareLock02Icon from "@hugeicons/core-free-icons/SquareLock02Icon";
import { decimalsFor } from "@outlayr/money/currency";
import { accountLook } from "@outlayr/money/ledger-log";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { AlertDialog } from "panelui-web/alert-dialog";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Select } from "panelui-web/select";
import { useId, useRef, useState } from "react";
import type { FormEvent, InputEvent, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { DayField, FlowDialog, plainAmount } from "@/components/dashboard/accounts/fields";
import { useAccountFlows } from "@/components/dashboard/accounts/flows";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import type { AccountRow } from "@/components/dashboard/accounts/model";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { focusAmount } from "@/components/dashboard/transactions/entry-form";
import { AccountTile } from "@/components/ledger/tiles";
import { AlertDialogContent } from "@/components/ui/alert-dialog-content";
import { anyPendingDraft, useAmountDraft } from "@/components/ui/amount-draft";
import { DateField } from "@/components/ui/date-field";
import { DialogContent } from "@/components/ui/dialog-content";
import { MoneyField } from "@/components/ui/money-field";
import { SelectContent } from "@/components/ui/select-content";
import { parseAmount } from "@/lib/account-writes";
import { wallInstant, wallText } from "@/lib/entry-writes";
import { addDays } from "@/lib/ledger";
import { viewTransition } from "@/lib/motion";
import {
    createdTransfer,
    newTransferInput,
    newTransferProblem,
    newTransferValues,
    repriced,
    rewired,
    transferAccounts,
    withArrived,
    withSent,
} from "@/lib/transfer-create";
import type { NewTransferProblem, NewTransferValues } from "@/lib/transfer-create";

import type { GoalFlow } from "./flow-context";
import {
    afterDeposit,
    createdGoal,
    deletedGoal,
    demand,
    draftProblems,
    editedGoal,
    editedTarget,
    goalViews,
    monthlyNeed,
    standingAt,
    standingOf,
    targetInstant,
} from "./model";
import type { GoalView, Standing } from "./model";
import { GoalBar, GoalTile, PaceBadge, PERCENT, ReachedBadge, useGoalMoney } from "./parts";
import { useAccountRows } from "./shared";

const FOOTER_PILL = "min-w-max! px-3.5";
const DEFAULT_SPAN_DAYS = 365;
const LABEL = "data-invalid:text-foreground has-[[aria-invalid=true]]:text-foreground";
const LOCKED =
    "bg-app-fill/40 text-muted-foreground rounded-app-md text-app-body flex h-9 w-full items-center gap-2 border px-3";
const FIGURE_INPUT = /[^\d\s.,-]/u;

// A standing's percent rounded the way its badge shows it, so the preview only changes when the badge does.
const standingAmount = (standing: Standing | null) => {
    if (standing === null) {
        return null;
    }
    return "amount" in standing ? Math.round(standing.amount * PERCENT) : -1;
};

// A rejected key can stay visible until the next render, so stop the letter before it lands.
// Firefox fires the keypress fallback without native data, but React fills the synthetic event.
const figuresOnly = (event: InputEvent<HTMLDivElement>) => {
    if (event.data != null && FIGURE_INPUT.test(event.data)) {
        event.preventDefault();
    }
};

// The dialog stays mounted through its exit, so a second Enter must not send the row twice.
function useSubmitOnce() {
    const sent = useRef(false);
    return {
        claim: () => {
            if (sent.current) {
                return false;
            }
            sent.current = true;
            return true;
        },
        release: () => {
            sent.current = false;
        },
    };
}

function Locked({ row }: { row: Pick<AccountRow, "look" | "name"> }) {
    return (
        <div className={LOCKED}>
            <AccountTile account={row.look} size="sm" />
            <span className="min-w-0 truncate">{row.name}</span>
            <Glyph icon={SquareLock02Icon} className="ml-auto flex-none" size={15} />
        </div>
    );
}

function Hint({ children, icon = Calendar03Icon }: { children: ReactNode; icon?: typeof Calendar03Icon }) {
    return (
        <p className="text-muted-foreground text-app-label flex items-center gap-2 border-t pt-3 leading-5">
            <Glyph icon={icon} className="flex-none" size={15} />
            {children}
        </p>
    );
}

function AccountPick({
    onPick,
    rows,
    value,
}: {
    onPick: (id: string) => void;
    rows: readonly AccountRow[];
    value: string | null;
}) {
    const { dialog } = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const picked = rows.find((row) => row.id === value);
    return (
        <Select
            items={rows.map((row) => ({ label: row.name, value: row.id }))}
            onValueChange={(next) => next !== null && onPick(next)}
            value={value}
        >
            <Select.Trigger aria-label={dialog.account.value} className="[&>[data-slot=select-value]]:flex-none">
                {picked ? <AccountTile account={picked.look} size="sm" /> : null}
                <Select.Value placeholder={dialog.noAccounts.value} />
                {picked ? (
                    <span className="dash-figure text-muted-foreground text-app-caption ml-auto truncate ps-2">
                        {dialog.holdsToday({ amount: format(picked.balance, picked.currency) })}
                    </span>
                ) : null}
            </Select.Trigger>
            <SelectContent>
                {rows.map((row) => (
                    <Select.Item icon={<AccountTile account={row.look} size="sm" />} key={row.id} value={row.id}>
                        {row.name}
                    </Select.Item>
                ))}
            </SelectContent>
        </Select>
    );
}

function NoAccounts({ onClose }: { onClose: () => void }) {
    const { cancel, dialog } = useIntlayer("dashboard-goals");
    const { open } = useAccountFlows();
    return (
        <FlowDialog label={dialog.newTitle}>
            <Dialog.Body className="gap-3">
                <Field>
                    <Field.Label className={LABEL}>{dialog.account}</Field.Label>
                    <Select disabled items={[]} value={null}>
                        <Select.Trigger aria-label={dialog.account.value}>
                            <Select.Value placeholder={dialog.noAccounts.value} />
                        </Select.Trigger>
                    </Select>
                </Field>
                <p className="rounded-app-md text-app-label border px-3 py-2.5 leading-5">{dialog.noAccountsBody}</p>
            </Dialog.Body>
            <Dialog.Footer>
                <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                <Button
                    className={FOOTER_PILL}
                    onClick={() => {
                        onClose();
                        open({ kind: "create", type: "bank" });
                    }}
                >
                    <Glyph icon={Add01Icon} size={16} />
                    {dialog.createAccount}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

function TargetDayField({
    day,
    footer,
    invalid,
    label,
    min,
    onDay,
    onInvalid,
}: {
    day: string | null;
    footer?: ReactNode;
    invalid: boolean;
    label: string;
    min?: string;
    onDay: (day: string | null) => void;
    onInvalid?: (invalid: boolean) => void;
}) {
    return (
        <DateField
            ariaLabel={label}
            footer={footer}
            invalid={invalid}
            min={min}
            onInvalid={onInvalid}
            onValue={onDay}
            optional
            value={day}
        />
    );
}

function GoalDateField({
    bad,
    day,
    footer,
    label,
    labelText,
    min,
    onDay,
    onInvalid,
}: {
    bad: boolean;
    day: string | null;
    footer?: ReactNode;
    label: ReactNode;
    labelText: string;
    min?: string;
    onDay: (day: string | null) => void;
    onInvalid: (invalid: boolean) => void;
}) {
    const { dateRequired } = useIntlayer("dashboard-goals");
    return (
        <Field invalid={bad}>
            <Field.Label className={LABEL}>{label}</Field.Label>
            <TargetDayField
                day={day}
                footer={footer}
                invalid={bad}
                label={labelText}
                min={min}
                onDay={onDay}
                onInvalid={onInvalid}
            />
            {bad ? <Field.Error match>{dateRequired}</Field.Error> : null}
        </Field>
    );
}

interface SaveDraft {
    account: AccountRow;
    day: string | null;
    name: string;
    target: number;
}

function useSaveGoal({
    onClose,
    onSwitch,
    view,
}: {
    onClose: () => void;
    onSwitch: (flow: GoalFlow) => void;
    view: GoalView | null;
}) {
    const { ledger } = useDashboard();
    const committer = useLedgerCommitter();
    const { dialog, toast: toastCopy } = useIntlayer("dashboard-goals");
    const commit = (row: Parameters<typeof committer.commit>[0][number], saved: string) => {
        void committer.commit([row], { failed: dialog.saveFailed.value, saved });
        onClose();
    };
    return ({ account, day, name, target }: SaveDraft, at: number) => {
        const { books } = committer.current();
        const kept = view && day !== null && day === view.targetDay ? view.goal.targetDate : null;
        const targetDate = day === null ? null : (kept ?? targetInstant(ledger, day));
        const named = name.trim() === "" ? account.name : name.trim();
        if (view) {
            const row = editedGoal(books, view.goal, { name: named, targetAmount: target, targetDate }, at);
            if (row !== null) {
                commit(row, toastCopy.saved.value);
            }
            return row !== null;
        }
        if (!account.exact) {
            onSwitch({ account: account.name, kind: "unvalued" });
            return true;
        }
        const draft = {
            accountId: account.id,
            currency: ledger.currency,
            name: named,
            startAmount: account.value,
            targetAmount: target,
            targetDate,
        };
        const row = createdGoal(books, draft, crypto.randomUUID(), at);
        if (row !== null) {
            commit(row, toastCopy.created.value);
        }
        return row !== null;
    };
}

function AccountField({
    invalid,
    onPick,
    rows,
    value,
    view,
}: {
    invalid: boolean;
    onPick: (id: string) => void;
    rows: readonly AccountRow[];
    value: string | null;
    view: GoalView | null;
}) {
    const { dialog } = useIntlayer("dashboard-goals");
    return (
        <Field invalid={invalid}>
            <Field.Label className={LABEL}>{dialog.account}</Field.Label>
            {view ? (
                <>
                    <Locked row={view.account} />
                    <Field.Description className="text-app-caption!">{dialog.accountLocked}</Field.Description>
                </>
            ) : (
                <AccountPick onPick={onPick} rows={rows} value={value} />
            )}
            {invalid ? <Field.Error match>{dialog.accountRequired}</Field.Error> : null}
        </Field>
    );
}

function FormFooter({
    dim,
    formId,
    onClose,
    onSwitch,
    view,
}: {
    dim: boolean;
    formId: string;
    onClose: () => void;
    onSwitch: (flow: GoalFlow) => void;
    view: GoalView | null;
}) {
    const { cancel, dialog } = useIntlayer("dashboard-goals");
    return (
        <Dialog.Footer>
            {view ? (
                <Button
                    className={`text-destructive me-auto ${FOOTER_PILL}`}
                    onClick={() => onSwitch({ goalId: view.id, kind: "delete" })}
                    variant="secondary"
                >
                    <Glyph icon={Delete02Icon} size={16} />
                    {dialog.deleteGoal}
                </Button>
            ) : null}
            <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                {cancel}
            </Button>
            <Button className={dim ? `opacity-50 ${FOOTER_PILL}` : FOOTER_PILL} form={formId} type="submit">
                {view ? dialog.saveGoal : dialog.setGoal}
            </Button>
        </Dialog.Footer>
    );
}

function FormPreview({
    account,
    datedWrong,
    day,
    saved,
    target,
    view,
}: {
    account: AccountRow;
    datedWrong: boolean;
    day: string | null;
    saved: number;
    target: number;
    view: GoalView | null;
}) {
    const { ledger } = useDashboard();
    const { columns, dialog } = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    if (view && !view.comparable) {
        return null;
    }
    if (day === null || datedWrong) {
        return null;
    }
    const goalTarget = view ? editedTarget(ledger, view, target) : target;
    const asked = view
        ? demand(ledger, saved, view.start, view.startDay, goalTarget, day)
        : demand(ledger, saved, saved, ledger.today, goalTarget, day);
    if (asked === null) {
        return null;
    }
    if (asked.reached) {
        return <Hint>{dialog.already({ account: account.name })}</Hint>;
    }
    const fraction = view ? asked.fraction : Math.min(1, saved / goalTarget);
    const need = monthlyNeed(ledger, asked.remaining, day);
    const perMonth = format(need.monthly, ledger.currency);
    const { months } = need;
    let note: ReactNode = dialog.dueNow;
    if (months === 1) {
        note = dialog.perMonthLeftOne;
    } else if (months > 1) {
        note = dialog.perMonthLeft({ count: months });
    }
    return (
        <div className="border-t pt-3">
            <small className="text-muted-foreground text-app-caption">
                {view ? dialog.committingLabel : dialog.youNeed}
            </small>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <b className="dash-figure text-app-title font-semibold">{perMonth}</b>
                <small className="text-muted-foreground text-app-caption">{note}</small>
            </p>
            <div className="mt-1.5 flex flex-col gap-1.5">
                <GoalBar reached={false} value={fraction} />
                <div className="text-app-caption flex items-baseline justify-between gap-3">
                    <span className="text-muted-foreground">{columns.saved}</span>
                    <span className="dash-figure">
                        {format(saved, ledger.currency)}{" "}
                        <span className="text-muted-foreground">
                            {Math.min(PERCENT, Math.round(fraction * PERCENT))}%
                        </span>
                    </span>
                </div>
            </div>
        </div>
    );
}

const nowMs = () => Date.now();

function paceOf({
    date,
    day,
    format,
    ledger,
    saved,
    target,
    view,
}: {
    date: ReturnType<typeof useDateFormat>;
    day: string | null;
    format: (amount: number, currency: string) => string;
    ledger: ReturnType<typeof useDashboard>["ledger"];
    saved: number;
    target: number;
    view: GoalView | null;
}) {
    if (day === null) {
        return null;
    }
    const goalTarget = view ? editedTarget(ledger, view, target) : target;
    if (goalTarget <= saved) {
        return null;
    }
    const need = monthlyNeed(ledger, goalTarget - saved, day);
    return need.monthly > 0
        ? { amount: format(need.monthly, ledger.currency), date: date.monthYear(day.slice(0, 7)) }
        : null;
}

function TargetField({
    amount,
    autoFocus,
    currency,
    error,
    errorId,
    errorText,
    label,
    onAmount,
    onDraft,
}: {
    amount: number | null;
    autoFocus: boolean;
    currency: string;
    error: boolean;
    errorId: string;
    errorText: ReactNode;
    label: ReactNode;
    onAmount: (amount: number | null) => void;
    onDraft: (pending: boolean) => void;
}) {
    return (
        <Field invalid={error}>
            <MoneyField
                className={error ? "border-destructive max-w-none" : "max-w-none"}
                codes={[currency]}
                describedBy={error ? errorId : undefined}
                invalid={error}
                label={label}
                onBeforeInput={figuresOnly}
                onDraft={onDraft}
                onValueChange={(next) => onAmount(next.amount)}
                ref={autoFocus ? focusAmount : undefined}
                value={{ amount, code: currency }}
            />
            {error ? (
                <Field.Error id={errorId} match role="alert">
                    {errorText}
                </Field.Error>
            ) : null}
        </Field>
    );
}

function GoalForm({
    onClose,
    onSwitch,
    view,
}: {
    onClose: () => void;
    onSwitch: (flow: GoalFlow) => void;
    view: GoalView | null;
}) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-goals");
    const { dialog } = copy;
    const format = useGoalMoney();
    const formId = useId();
    const amountErrorId = useId();
    const save = useSaveGoal({ onClose, onSwitch, view });
    const once = useSubmitOnce();
    const date = useDateFormat();
    const amountDraft = useAmountDraft();
    const rows = useAccountRows();
    const [accountId, setAccountId] = useState(view?.account.id ?? rows[0]?.id ?? null);
    const [name, setName] = useState(view?.name ?? "");
    const [day, setDay] = useState<string | null>(view ? view.targetDay : addDays(ledger.today, DEFAULT_SPAN_DAYS));
    const [tried, setTried] = useState(false);
    const [failed, setFailed] = useState(false);
    const dateInvalid = useRef(false);
    const [dateShownInvalid, setDateShownInvalid] = useState(false);
    const onDateInvalid = (invalid: boolean) => {
        dateInvalid.current = invalid;
        setDateShownInvalid((last) => (last === invalid ? last : invalid));
    };
    const account = rows.find((row) => row.id === accountId) ?? view?.account ?? null;
    const currency = view?.goal.currency ?? ledger.currency;
    const [target, setTarget] = useState<number | null>(view?.goal.targetAmount ?? null);
    if (!view && rows.length === 0) {
        return <NoAccounts onClose={onClose} />;
    }
    const problems = draftProblems(ledger, { accountId, amount: target, currency, day, name }, view?.targetDay ?? null);
    const shown = tried ? problems : [];
    const zero = format(0, currency);
    const saved = view ? view.saved : Math.max(0, account?.value ?? 0);
    const pace = paceOf({ date, day, format, ledger, saved, target: target ?? 0, view });
    const submit = (at: number) => {
        setTried(true);
        if (problems.length === 0 && !dateInvalid.current && account) {
            if (!once.claim()) {
                return;
            }
            const done = save({ account, day, name, target: target ?? 0 }, at);
            setFailed(!done);
            if (!done) {
                once.release();
            }
        }
    };
    const dim = shown.length > 0 || target === null;
    const onSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        submit(nowMs());
    };
    return (
        <FlowDialog label={view ? dialog.editTitle : dialog.newTitle}>
            <Dialog.Body>
                <form className="flex flex-col gap-3.5" id={formId} noValidate onSubmit={onSubmit}>
                    <AccountField
                        invalid={shown.includes("account")}
                        onPick={setAccountId}
                        rows={rows}
                        value={accountId}
                        view={view}
                    />
                    <Field>
                        <Field.Label className={LABEL}>{dialog.name}</Field.Label>
                        <Input
                            autoFocus={Boolean(view)}
                            onChange={(event) => setName(event.target.value)}
                            placeholder={account?.name}
                            value={name}
                        />
                    </Field>
                    <div className="grid gap-3">
                        <TargetField
                            amount={target}
                            autoFocus={!view}
                            currency={currency}
                            error={shown.includes("amount")}
                            errorId={amountErrorId}
                            errorText={copy.amountRequired({ zero })}
                            label={dialog.amount}
                            onAmount={setTarget}
                            onDraft={amountDraft.report}
                        />
                        <GoalDateField
                            bad={dateShownInvalid || shown.includes("date")}
                            day={day}
                            footer={pace === null ? undefined : dialog.pace(pace)}
                            label={dialog.by}
                            labelText={dialog.by.value}
                            min={addDays(ledger.today, 1)}
                            onDay={setDay}
                            onInvalid={onDateInvalid}
                        />
                    </div>
                    {account && (target ?? 0) > 0 && !amountDraft.pending ? (
                        <FormPreview
                            account={account}
                            datedWrong={problems.includes("date")}
                            day={day}
                            saved={saved}
                            target={target ?? 0}
                            view={view}
                        />
                    ) : null}
                    {failed ? (
                        <p className="text-destructive text-app-caption" role="alert">
                            {dialog.saveFailed}
                        </p>
                    ) : null}
                </form>
            </Dialog.Body>
            <FormFooter dim={dim} formId={formId} onClose={onClose} onSwitch={onSwitch} view={view} />
        </FlowDialog>
    );
}

function Unvalued({ account, onClose }: { account: string; onClose: () => void }) {
    const { dialog } = useIntlayer("dashboard-goals");
    return (
        <FlowDialog label={dialog.unvaluedTitle}>
            <Dialog.Body>
                <Dialog.Description className="text-wrap">{dialog.unvaluedBody({ account })}</Dialog.Description>
            </Dialog.Body>
            <Dialog.Footer>
                <Button className={FOOTER_PILL} onClick={onClose}>
                    {dialog.ok}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

function DeleteGoal({
    finalFocus,
    onClose,
    open,
    view,
}: {
    finalFocus: () => HTMLElement | null;
    onClose: () => void;
    open: boolean;
    view: GoalView;
}) {
    const committer = useLedgerCommitter();
    const { cancel, delete: copy, detail } = useIntlayer("dashboard-goals");
    const once = useSubmitOnce();
    const format = useGoalMoney();
    const navigate = useNavigate();
    const onDetail = useLocation({ select: (location) => location.pathname.startsWith("/goals/") });
    const remove = () => {
        if (!once.claim()) {
            return;
        }
        onClose();
        committer.commitWithUndo([deletedGoal(view.goal, nowMs())], {
            after: onDetail
                ? navigate({ to: "/goals", viewTransition: viewTransition("push-left", { back: true }) })
                : undefined,
            failed: copy.failed.value,
            text: copy.toast.value,
        });
    };
    return (
        <AlertDialog onOpenChange={(next) => next || onClose()} open={open}>
            <AlertDialogContent finalFocus={finalFocus} tone="destructive">
                <AlertDialog.Title>{copy.title({ name: view.name })}</AlertDialog.Title>
                <AlertDialog.Description className="text-wrap">
                    {copy.body({
                        account: view.account.name,
                        amount: format(view.account.balance, view.account.currency),
                    })}
                </AlertDialog.Description>
                <div className="rounded-app-md flex items-center gap-2.5 border px-3 py-2.5">
                    <GoalTile reached={view.progress.reached} />
                    <b className="min-w-0 truncate font-medium">{view.name}</b>
                    <span className="dash-figure text-muted-foreground text-app-caption ms-auto whitespace-nowrap">
                        {format(view.saved, view.savedCurrency)}{" "}
                        {detail.ofTarget({ amount: format(view.target, view.targetCurrency) })}
                    </span>
                </div>
                <AlertDialog.Footer>
                    <AlertDialog.Cancel>{cancel}</AlertDialog.Cancel>
                    <AlertDialog.Action onClick={remove}>{copy.confirm}</AlertDialog.Action>
                </AlertDialog.Footer>
            </AlertDialogContent>
        </AlertDialog>
    );
}

function TransferPreview({ added, after, view }: { added: number; after: number; view: GoalView }) {
    const { ledger } = useDashboard();
    const { add } = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const before = standingOf(view);
    const reachedAfter = after >= view.target;
    const afterStanding = reachedAfter ? null : standingAt(ledger, view, after);
    const beforePercent = Math.round(Math.min(PERCENT, Math.max(0, (view.saved / view.target) * PERCENT)));
    const afterPercent = Math.round(Math.min(PERCENT, Math.max(0, (after / view.target) * PERCENT)));
    const addedShare = Math.max(0, afterPercent - beforePercent);
    const beforeKind = before === null ? null : before.kind;
    const afterKind = afterStanding === null ? null : afterStanding.kind;
    const standingChanged = beforeKind !== afterKind || standingAmount(before) !== standingAmount(afterStanding);
    let afterBadge: ReactNode = null;
    if (reachedAfter) {
        afterBadge = <ReachedBadge />;
    } else if (afterStanding) {
        afterBadge = <PaceBadge standing={afterStanding} />;
    }
    return (
        <div className="app-rise-in flex flex-col gap-2 border-t pt-3">
            <small className="text-muted-foreground text-app-caption">{add.afterThis}</small>
            <p className="-mt-1 flex flex-wrap items-baseline gap-2">
                <b className="dash-figure text-app-title font-semibold">{format(after, view.savedCurrency)}</b>
                <small className="dash-figure text-muted-foreground text-app-caption">
                    {add.afterOfTarget({
                        percent: String(afterPercent),
                        target: format(view.target, view.targetCurrency),
                    })}
                </small>
            </p>
            <div className="bg-app-fill flex h-2 overflow-hidden rounded-full">
                <i className="bg-app-tint block h-full" style={{ width: `${beforePercent}%` }} />
                <i className="bg-app-income block h-full" style={{ width: `${addedShare}%` }} />
            </div>
            <div className="text-app-caption flex items-baseline justify-between gap-3">
                <span className="text-muted-foreground">{add.before}</span>
                <span className="dash-figure">
                    {format(view.saved, view.savedCurrency)}{" "}
                    <span className="text-muted-foreground">{beforePercent}%</span>
                </span>
            </div>
            {view.targetDay === null ? null : (
                <div className="text-app-caption flex items-center justify-between gap-3">
                    <span className="text-muted-foreground">{add.standing}</span>
                    <span className="flex flex-wrap items-center justify-end gap-1.5">
                        {standingChanged && before ? <PaceBadge standing={before} /> : null}
                        {standingChanged ? (
                            <span aria-hidden className="text-muted-foreground">
                                →
                            </span>
                        ) : null}
                        {afterBadge}
                        <span className="dash-figure text-app-income">
                            {format(added, view.savedCurrency, "always")}
                        </span>
                    </span>
                </div>
            )}
            {reachedAfter ? <p className="text-app-income text-app-caption">{add.reached}</p> : null}
            <p className="text-muted-foreground text-app-caption">{add.note}</p>
        </div>
    );
}

/** A pending amount publishes nothing, so the preview shows its empty state. */
const showTransferPreview = (arriving: number, error: ReactNode, comparable: boolean, pending: boolean) =>
    !pending && arriving > 0 && error === null && comparable;

const submitDimmed = (error: ReactNode, sent: number | null, pending: boolean) =>
    error !== null || (sent ?? 0) <= 0 || pending;

/** A transfer field's text as the number it holds; empty stays null. */
const amountOfText = (text: string, currency: string) =>
    text.trim() === "" ? null : parseAmount(text, decimalsFor(currency));

function AddMoney({ onClose, view }: { onClose: () => void; view: GoalView }) {
    const { ledger } = useDashboard();
    const committer = useLedgerCommitter();
    const { add, cancel, dialog } = useIntlayer("dashboard-goals");
    const copy = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const formId = useId();
    const amountErrorId = useId();
    const once = useSubmitOnce();
    const amountDraft = useAmountDraft();
    const arrivedDraft = useAmountDraft();
    const [values, setValues] = useState<NewTransferValues>(() =>
        newTransferValues(ledger, view.account.id, 0, nowMs())
    );
    const [sent, setSent] = useState<number | null>(null);
    const [arrived, setArrived] = useState<number | null>(null);
    const [problem, setProblem] = useState<NewTransferProblem | "overdrawn" | null>(null);
    const rows = useAccountRows();
    const change = (next: NewTransferValues) => {
        setValues(next);
        setProblem(null);
    };
    const sources = transferAccounts(ledger.books).filter((row) => row.localId !== view.account.id);
    const options = sources.map((row) => ({
        icon: <AccountTile account={accountLook(row)} size="sm" />,
        label: row.name,
        value: row.localId,
    }));
    const from = rows.find((row) => row.id === values.fromId) ?? null;
    const fromCurrency = from?.currency ?? ledger.currency;
    const intoCurrency = view.account.currency;
    // The saved legs stay text, but the fields publish numbers; the text just carries them to the writers.
    const commit = (next: NewTransferValues) => {
        if (next.arrivedText !== values.arrivedText) {
            setArrived(amountOfText(next.arrivedText, intoCurrency));
        }
        change(next);
    };
    const withSender = (amount: number | null) => {
        setSent(amount);
        commit(withSent(ledger, values, amount === null ? "" : plainAmount(amount, fromCurrency)));
    };
    const withReceiver = (amount: number | null) => {
        setArrived(amount);
        change(withArrived(ledger, values, amount === null ? "" : plainAmount(amount, intoCurrency)));
    };
    const rewire = (id: string) => {
        const moved = rewired(ledger, values, id, view.account.id);
        const nextCurrency = rows.find((row) => row.id === id)?.currency ?? ledger.currency;
        setSent(amountOfText(moved.sentText, nextCurrency));
        setArrived(amountOfText(moved.arrivedText, intoCurrency));
        change(moved);
    };
    const input = newTransferInput(ledger, values);
    const arriving = input?.toAmount ?? 0;
    const overdrawn = from !== null && from.kind === "asset" && (sent ?? 0) > Math.max(0, from.balance);
    const { added, after } = afterDeposit(ledger, view, arriving);
    const [dayPart, timePart] = values.dateText.split("T");
    const dayText = dayPart ?? ledger.today;
    const time = timePart ?? "00:00";
    const submit = () => {
        const at = nowMs();
        const current = committer.current();
        const found = newTransferProblem(current, values);
        if (found !== null || overdrawn) {
            setProblem(found ?? "overdrawn");
            return;
        }
        const draft = newTransferInput(current, values);
        if (draft === null) {
            setProblem("accounts");
            return;
        }
        if (!once.claim()) {
            return;
        }
        const date = values.dateText === wallText(at, ledger) ? at : wallInstant(values.dateText, ledger);
        const created = createdTransfer(current, crypto.randomUUID(), { ...draft, date: new Date(date) }, at);
        void committer.commit(created, {
            failed: dialog.saveFailed.value,
            saved: add.saved({ amount: format(sent ?? 0, fromCurrency), name: view.name }).value,
        });
        onClose();
    };
    const amountError =
        (problem === "amount" && copy.amountRequired({ zero: format(0, fromCurrency) })) ||
        ((problem === "overdrawn" || overdrawn) &&
            from &&
            add.onlyHolds({ account: from.name, amount: format(from.balance, from.currency) })) ||
        null;
    const pending = anyPendingDraft(amountDraft, arrivedDraft);
    const dim = submitDimmed(amountError, sent, pending);
    // A pending amount publishes nothing, so the preview and the button show their empty states.
    const showPreview = showTransferPreview(arriving, amountError, view.comparable, pending);
    return (
        <FlowDialog label={add.submitEmpty}>
            <Dialog.Body>
                <p className="text-muted-foreground text-app-label -mt-1 truncate">{view.name}</p>
                <form
                    className="flex flex-col gap-3.5"
                    id={formId}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        submit();
                    }}
                >
                    <Field invalid={problem === "accounts" || problem === "same-account"}>
                        <Field.Label className={LABEL}>{add.from}</Field.Label>
                        <Select
                            items={options.map((option) => ({ label: option.label, value: option.value }))}
                            onValueChange={(next) => next !== null && rewire(next)}
                            value={values.fromId}
                        >
                            <Select.Trigger aria-label={add.from.value}>
                                {options.find((option) => option.value === values.fromId)?.icon}
                                <Select.Value placeholder={add.noSource.value} />
                                {from ? (
                                    <span className="dash-figure text-muted-foreground text-app-caption ms-auto truncate ps-2">
                                        {format(from.balance, from.currency)}
                                    </span>
                                ) : null}
                            </Select.Trigger>
                            <SelectContent>
                                {options.map((option) => (
                                    <Select.Item icon={option.icon} key={option.value} value={option.value}>
                                        {option.label}
                                    </Select.Item>
                                ))}
                            </SelectContent>
                        </Select>
                        {problem === "accounts" ? <Field.Error match>{add.noSource}</Field.Error> : null}
                    </Field>
                    <div className="grid gap-3">
                        <Field invalid={Boolean(amountError)}>
                            <MoneyField
                                className={amountError ? "border-destructive max-w-none" : "max-w-none"}
                                codes={[fromCurrency]}
                                describedBy={amountError ? amountErrorId : undefined}
                                invalid={Boolean(amountError)}
                                label={add.amount}
                                onBeforeInput={figuresOnly}
                                onDraft={amountDraft.report}
                                onValueChange={(next) => withSender(next.amount)}
                                ref={focusAmount}
                                value={{ amount: sent, code: fromCurrency }}
                            />
                            {amountError ? (
                                <Field.Error id={amountErrorId} match role="alert">
                                    {amountError}
                                </Field.Error>
                            ) : null}
                        </Field>
                        <Field invalid={problem === "date" || problem === "rateMissing"}>
                            <Field.Label className={LABEL}>{add.date}</Field.Label>
                            <DayField
                                day={dayText}
                                label={add.date.value}
                                onDay={(day) => commit(repriced(ledger, { ...values, dateText: `${day}T${time}` }))}
                            />
                            {problem === "rateMissing" ? <Field.Error match>{add.noRate}</Field.Error> : null}
                        </Field>
                    </div>
                    {fromCurrency === intoCurrency ? null : (
                        <Field>
                            <MoneyField
                                className="max-w-none"
                                codes={[intoCurrency]}
                                label={add.arrives}
                                onBeforeInput={figuresOnly}
                                onDraft={arrivedDraft.report}
                                onValueChange={(next) => withReceiver(next.amount)}
                                value={{ amount: arrived, code: intoCurrency }}
                            />
                        </Field>
                    )}
                    {showPreview ? <TransferPreview added={added} after={after} view={view} /> : null}
                </form>
            </Dialog.Body>
            <Dialog.Footer>
                <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                <Button className={dim ? `opacity-50 ${FOOTER_PILL}` : FOOTER_PILL} form={formId} type="submit">
                    {(sent ?? 0) > 0 && !pending
                        ? add.submit({ amount: format(sent ?? 0, fromCurrency) })
                        : add.submitEmpty}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

export function GoalFlowFrame({
    flow,
    onClose,
    onSwitch,
    open,
    opener,
}: {
    flow: GoalFlow | null;
    onClose: () => void;
    onSwitch: (flow: GoalFlow) => void;
    open: boolean;
    opener: () => HTMLElement | null;
}) {
    const { ledger } = useDashboard();
    const rows = useAccountRows();
    const views = goalViews(ledger, rows);
    if (flow === null) {
        return null;
    }
    const view =
        flow.kind === "create" || flow.kind === "unvalued" ? null : views.find((each) => each.id === flow.goalId);
    const focusBack = () => {
        const held = opener();
        if (held?.isConnected) {
            return held;
        }
        if (flow.kind === "delete") {
            return (
                document.querySelector<HTMLElement>("[data-goals-list]") ??
                document.querySelector<HTMLElement>("[data-goal-new]")
            );
        }
        const row =
            flow.kind === "create" || flow.kind === "unvalued"
                ? null
                : document.querySelector<HTMLElement>(`[data-recurring-opener="${CSS.escape(flow.goalId)}"]`);
        return (
            row ??
            document.querySelector<HTMLElement>("[data-goal-new]") ??
            document.querySelector<HTMLElement>("[data-goals-list]")
        );
    };
    if (flow.kind === "delete") {
        return view ? <DeleteGoal finalFocus={focusBack} onClose={onClose} open={open} view={view} /> : null;
    }
    let body = null;
    if (flow.kind === "create") {
        body = <GoalForm onClose={onClose} onSwitch={onSwitch} view={null} />;
    } else if (flow.kind === "unvalued") {
        body = <Unvalued account={flow.account} onClose={onClose} />;
    } else if (view && flow.kind === "edit") {
        body = <GoalForm key={view.id} onClose={onClose} onSwitch={onSwitch} view={view} />;
    } else if (view && flow.kind === "add") {
        body = <AddMoney onClose={onClose} view={view} />;
    }
    return (
        <Dialog onOpenChange={(next) => next || onClose()} open={open}>
            <DialogContent finalFocus={focusBack} showClose={flow.kind !== "unvalued"} size="md">
                {body}
            </DialogContent>
        </Dialog>
    );
}
