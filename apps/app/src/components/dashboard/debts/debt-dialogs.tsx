import { decimalsFor, isUsdValued } from "@outlayr/money/currency";
import { FREE_PAYOFF_PLANS, freeLimitUsage, fullAccountCaps } from "@outlayr/money/free-limits";
import { accountBalances } from "@outlayr/money/ledger-view";
import { roundMoney } from "@outlayr/money/round";
import { useOnChange, useOnMount } from "@outlayr/shared/lifecycle";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Select } from "panelui-web/select";
import { Tabs } from "panelui-web/tabs";
import { useId, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { CurrencyField, Fact, FlowDialog } from "@/components/dashboard/accounts/fields";
import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import type { AccountRow } from "@/components/dashboard/accounts/model";
import { useDateFormat } from "@/components/dashboard/home/format";
import { CapStatus } from "@/components/dashboard/paywall/cap-copy";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { focusAmount, SUB_OPTION, useCategoryOptions } from "@/components/dashboard/transactions/entry-form";
import { useAmountDraft } from "@/components/ui/amount-draft";
import { MoneyField } from "@/components/ui/money-field";
import { SelectContent } from "@/components/ui/select-content";
import { useProLocked } from "@/lib/account-state";
import { deletedAccount, frozenUsd } from "@/lib/account-writes";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import { wallInstant, wallText } from "@/lib/entry-writes";
import { addDays } from "@/lib/ledger";
import type { CommitRow } from "@/lib/ledger-committer";
import { ledgerBooks } from "@/lib/ledger-db";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";
import { openPaywall } from "@/lib/paywall-trigger";
import { createdTransfer, marketRate } from "@/lib/transfer-create";

import { targetInstant } from "../goals/model";
import {
    AccountPick,
    Chips,
    DayField,
    FOOTER_PILL,
    LABEL,
    PersonField,
    Pick,
    matchPerson,
    plainAmount,
} from "./fields";
import type { DebtFlow, NewVerb } from "./flow-context";
import { planAsk, plansOf, standingOf, takesPayoffPlan } from "./model";
import type { DebtRow } from "./model";
import { liveLine, peopleOf, useDebts, useRemovePlan } from "./parts";
import {
    createdPerson,
    debtTransferInput,
    movementProblem,
    onCreditRows,
    outsideMove,
    payoffPlanRows,
    renamedPerson,
} from "./writes";
import type { DebtVerb } from "./writes";

const QUICK_PEOPLE = 4;
const USD = "USD";
const FRIDAY = 5;
const WEEK = 7;
const PLAN_MONTHS = [3, 4, 6, 12] as const;
const YEAR_MONTHS = 12;
const DEFAULT_PLAN_MONTHS = 2;

type Problem = "rateMissing" | "saveFailed" | null;

const sameDayAt = (ledger: Pick<Ledger, "offsetAt">, day: string, at: number) =>
    `${day}${wallText(at, ledger).slice(10)}`;

const instantOf = (ledger: Pick<Ledger, "offsetAt" | "today">, day: string, at: number) =>
    day === ledger.today ? at : wallInstant(sameDayAt(ledger, day, at), ledger);

function addMonths(day: string, months: number) {
    const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
    const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month - 1 + months, Math.min(date, last))).toISOString().slice(0, 10);
}

const signedBy = (verb: DebtVerb | NewVerb, amount: number) =>
    verb === "borrowed" || verb === "bought" || verb === "gotPaidBack" ? -amount : amount;

function useWrite() {
    const committer = useLedgerCommitter();
    const { form } = useIntlayer("dashboard-debts");
    return (rows: readonly CommitRow[], text: string, undoable = false) => {
        if (undoable) {
            committer.commitWithUndo(rows, { failed: form.saveFailed.value, text });
            return;
        }
        void committer.commit(rows, { failed: form.saveFailed.value, saved: text });
    };
}

/** Accounts the free cap counts: archived ones still hold a slot, deleted ones do not. */
function useAccountCaps() {
    const { ledger } = useDashboard();
    const locked = useProLocked();
    const live = ledger.books.accounts
        .filter((row) => row.deletedAt === null)
        .map((row) => ({ kind: row.kind ?? "asset", name: row.name }));
    return { ...fullAccountCaps(live, locked), used: freeLimitUsage(live) };
}

/** Plans on the account being edited never count, so changing one is never capped. */
function usePayoffPlanGate() {
    const { model } = useDebts();
    const locked = useProLocked();
    const used = (accountId: string | null) =>
        [...peopleOf(model), ...model.cards].filter((row) => row.account.id !== accountId && liveLine(row) !== null)
            .length;
    return {
        full: (accountId: string | null) => locked && used(accountId) >= FREE_PAYOFF_PLANS,
        used,
    };
}

/** Bank accounts and cards: what money can move in or out of. */
function useMoneyAccounts() {
    const { rows } = useDebts();
    return useMemo(() => rows.filter((row) => row.kind !== "person"), [rows]);
}

const defaultAccount = (rows: readonly AccountRow[], currency: string) =>
    (rows.find((row) => row.kind === "asset" && row.currency === currency) ?? rows.find((row) => row.kind === "asset"))
        ?.id ?? null;

interface MoveState {
    /** Undefined while the pick follows the default account. */
    accountId: string | null | undefined;
    /** Undefined while the other leg follows the day's rate. */
    cross: number | null | undefined;
    dateInvalid: boolean;
    day: string;
    usd: number | null;
}

function useMoveState() {
    const { ledger } = useDashboard();
    const dateInvalid = useRef(false);
    const [state, setState] = useState<MoveState>({
        accountId: undefined,
        cross: undefined,
        dateInvalid: false,
        day: ledger.today,
        usd: null,
    });
    const set = (patch: Partial<MoveState>) => setState((last) => ({ ...last, ...patch }));
    const setDateInvalid = (invalid: boolean) => {
        dateInvalid.current = invalid;
        setState((last) => (last.dateInvalid === invalid ? last : { ...last, dateInvalid: invalid }));
    };
    return [state, set, setDateInvalid, dateInvalid] as const;
}

const pickedId = (state: MoveState, fallback: string | null) =>
    state.accountId === undefined ? fallback : state.accountId;

const usdMissing = (ledger: Ledger, currency: string, day: string) =>
    !isUsdValued(currency) && frozenUsd(ledger.books, 1, currency, wallInstant(`${day}T12:00`, ledger)) === null;

interface MoveInput {
    amount: number;
    fallback: string | null;
    personCurrency: string;
    rows: readonly AccountRow[];
    state: MoveState;
}

/** Where the money went and when, with the second leg asked for only when the currencies cross. */
function moveOf(ledger: Ledger, { amount, fallback, personCurrency, rows, state }: MoveInput) {
    const account = rows.find((row) => row.id === pickedId(state, fallback)) ?? null;
    const crossed = account !== null && account.currency !== personCurrency;
    const accountCurrency = account?.currency ?? personCurrency;
    const rate = crossed ? marketRate(ledger, personCurrency, accountCurrency, `${state.day}T12:00`) : null;
    const market = rate !== null && amount > 0 ? roundMoney(amount * rate, decimalsFor(accountCurrency)) : null;
    const crossAmount = state.cross === undefined ? market : state.cross;
    const needsUsd = account === null && usdMissing(ledger, personCurrency, state.day);
    return {
        account,
        cross: crossed ? (crossAmount ?? 0) : amount,
        crossAmount,
        crossByHand: state.cross !== undefined,
        crossed,
        needsUsd,
        state,
        usd: needsUsd ? (state.usd ?? 0) : null,
    };
}

type Move = ReturnType<typeof moveOf> & {
    dateInvalid: RefObject<boolean>;
    set: (patch: Partial<MoveState>) => void;
    setDateInvalid: (invalid: boolean) => void;
};

function useMove(rows: readonly AccountRow[], personCurrency: string, amount: number) {
    const { ledger } = useDashboard();
    const [state, set, setDateInvalid, dateInvalid] = useMoveState();
    const fallback = defaultAccount(rows, personCurrency);
    return { ...moveOf(ledger, { amount, fallback, personCurrency, rows, state }), dateInvalid, set, setDateInvalid };
}

const moveProblems = (move: Move, withDate = true) => ({
    cross: move.crossed && !(move.cross > 0),
    date: withDate && move.dateInvalid.current,
    usd: move.needsUsd && !((move.usd ?? 0) > 0),
});

function MoveFields({
    accountLabel,
    move,
    rows,
    tried,
}: {
    accountLabel: string;
    move: Move;
    rows: readonly AccountRow[];
    tried: boolean;
}) {
    const { ledger } = useDashboard();
    const { form } = useIntlayer("dashboard-debts");
    const { account, state } = move;
    const [crossReplaced, setCrossReplaced] = useState(0);
    return (
        <>
            <div className="grid grid-cols-2 items-start gap-3">
                <Field>
                    <Field.Label className={LABEL}>{accountLabel}</Field.Label>
                    <AccountPick
                        label={accountLabel}
                        onPick={(accountId) => {
                            setCrossReplaced((count) => count + 1);
                            move.set({ accountId, cross: undefined });
                        }}
                        rows={rows}
                        value={move.account?.id ?? null}
                    />
                </Field>
                <Field invalid={move.state.dateInvalid}>
                    <Field.Label className={LABEL}>{form.date}</Field.Label>
                    <DayField
                        day={state.day}
                        invalid={move.state.dateInvalid}
                        label={form.date.value}
                        max={ledger.today}
                        onDay={(day) => move.set({ day })}
                        onInvalid={move.setDateInvalid}
                    />
                    {move.state.dateInvalid ? <Field.Error match>{form.dateRequired}</Field.Error> : null}
                </Field>
            </div>
            {move.crossed && account ? (
                <CrossField
                    amount={move.crossAmount}
                    currency={account.currency}
                    invalid={tried && !(move.cross > 0)}
                    onAmount={(cross) => move.set({ cross })}
                    replaceKey={crossReplaced}
                />
            ) : null}
            {move.needsUsd ? (
                <CrossField
                    amount={state.usd}
                    currency={USD}
                    invalid={tried && !((move.usd ?? 0) > 0)}
                    onAmount={(usd) => move.set({ usd })}
                />
            ) : null}
        </>
    );
}

function CrossField({
    amount,
    currency,
    invalid,
    onAmount,
    replaceKey,
}: {
    amount: number | null;
    currency: string;
    invalid: boolean;
    onAmount: (amount: number | null) => void;
    replaceKey?: number;
}) {
    const { form } = useIntlayer("dashboard-debts");
    const errorId = useId();
    return (
        <Field invalid={invalid}>
            <MoneyField
                className={invalid ? "border-destructive max-w-none" : "max-w-none"}
                codes={[currency]}
                describedBy={invalid ? errorId : undefined}
                invalid={invalid}
                label={form.inCurrency({ currency })}
                onValueChange={(next) => onAmount(next.amount)}
                replaceKey={replaceKey}
                value={{ amount, code: currency }}
            />
            {invalid ? (
                <Field.Error id={errorId} match role="alert">
                    {form.inCurrencyRequired({ currency })}
                </Field.Error>
            ) : null}
        </Field>
    );
}

interface Moved {
    amount: number;
    at: number;
    move: Move;
    note: string;
    person: { currency: string; id: string };
    verb: DebtVerb;
}

/** A transfer when an account took part, else a move that only shifts the balance. */
type MovedRows = { problem: "rateMissing" | "saveFailed" } | { rows: CommitRow[] };

function movedRows(ledger: Ledger, { amount, at, move, note, person, verb }: Moved): MovedRows {
    const date = instantOf(ledger, move.state.day, at);
    const { account } = move;
    if (account === null) {
        const row = outsideMove(
            ledger.books,
            { amount, date, note, person, usd: move.usd, verb },
            crypto.randomUUID(),
            at
        );
        const priced = row.table === "outsideMoves" && row.fields.amountUsd !== null;
        return priced ? { rows: [row] } : { problem: "rateMissing" as const };
    }
    const input = debtTransferInput({
        account: { accountId: account.id, amount: move.cross, currency: account.currency },
        byHand: move.crossByHand,
        date,
        note,
        person: { accountId: person.id, amount, currency: person.currency },
        verb,
    });
    const problem = movementProblem(ledger, input);
    return problem === null
        ? { rows: createdTransfer(ledger, crypto.randomUUID(), input, at) }
        : { problem: "rateMissing" as const };
}

function useSettledToast() {
    const { settle } = useIntlayer("dashboard-debts");
    return (name: string) => settle.toast({ name }).value;
}

function ProblemLine({ problem }: { problem: Problem }) {
    const { form } = useIntlayer("dashboard-debts");
    if (problem === null) {
        return null;
    }
    return (
        <p className="text-destructive text-app-caption" role="alert">
            {problem === "rateMissing" ? form.noRate : form.saveFailed}
        </p>
    );
}

function Footer({
    children,
    dim,
    formId,
    label,
    onClose,
}: {
    children?: ReactNode;
    dim: boolean;
    formId: string;
    label: ReactNode;
    onClose: () => void;
}) {
    const { cancel } = useIntlayer("dashboard-debts");
    return (
        <Dialog.Footer>
            {children}
            <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                {cancel}
            </Button>
            <Button className={dim ? `opacity-50 ${FOOTER_PILL}` : FOOTER_PILL} form={formId} type="submit">
                {label}
            </Button>
        </Dialog.Footer>
    );
}

function DebtForm({
    children,
    formId,
    onSubmit,
}: {
    children: ReactNode;
    formId: string;
    onSubmit: (at: number) => void;
}) {
    return (
        <form
            className="flex flex-col gap-3.5"
            id={formId}
            noValidate
            onSubmit={(event) => {
                event.preventDefault();
                onSubmit(Date.now());
            }}
        >
            {children}
        </form>
    );
}

function AmountField({
    amount,
    autoFocus = true,
    currency,
    detail,
    error,
    invalid,
    onAmount,
    onDraft,
    replaceKey,
    children,
}: {
    amount: number | null;
    autoFocus?: boolean;
    children?: ReactNode;
    currency: string;
    detail?: ReactNode;
    error?: ReactNode;
    invalid: boolean;
    onAmount: (amount: number | null) => void;
    onDraft?: (pending: boolean) => void;
    replaceKey?: number;
}) {
    const { form } = useIntlayer("dashboard-debts");
    const errorId = useId();
    return (
        <Field invalid={invalid}>
            <MoneyField
                className={invalid ? "border-destructive max-w-none" : "max-w-none"}
                codes={[currency]}
                describedBy={invalid ? errorId : undefined}
                detail={detail}
                invalid={invalid}
                label={form.amount}
                onDraft={onDraft}
                onValueChange={(next) => onAmount(next.amount)}
                ref={autoFocus ? focusAmount : undefined}
                replaceKey={replaceKey}
                value={{ amount, code: currency }}
            />
            {invalid ? (
                <Field.Error id={errorId} match role="alert">
                    {error ?? form.amountRequired}
                </Field.Error>
            ) : null}
            {children}
        </Field>
    );
}

function NoteField({
    label,
    onText,
    placeholder,
    text,
}: {
    label?: string;
    onText: (text: string) => void;
    placeholder?: string;
    text: string;
}) {
    const { form } = useIntlayer("dashboard-debts");
    return (
        <Field>
            <Field.Label className={LABEL}>{label ?? form.note}</Field.Label>
            <Input
                onChange={(event) => onText(event.target.value)}
                placeholder={placeholder ?? form.optional.value}
                value={text}
            />
        </Field>
    );
}

function CategoryField({
    error,
    income,
    onPick,
    placeholder,
    value,
}: {
    error: ReactNode;
    income: boolean;
    onPick: (id: string) => void;
    placeholder?: string;
    value: string | null;
}) {
    const { ledger } = useDashboard();
    const { form } = useIntlayer("dashboard-debts");
    const options = useCategoryOptions(ledger, income);
    const picked = options.find((option) => option.value === value);
    return (
        <Field invalid={error !== null}>
            <Field.Label className={LABEL}>{form.category}</Field.Label>
            <Select
                items={options.map(({ label, value: id }) => ({ label, value: id }))}
                onValueChange={(next) => next !== null && onPick(next)}
                value={value}
            >
                <Select.Trigger aria-invalid={error === null ? undefined : true} aria-label={form.category.value}>
                    {picked?.icon}
                    <Select.Value placeholder={placeholder ?? form.categoryPlaceholder.value} />
                </Select.Trigger>
                <SelectContent>
                    {options.map((option) => (
                        <Select.Item
                            className={option.parent ? SUB_OPTION : undefined}
                            icon={option.icon}
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </Select.Item>
                    ))}
                </SelectContent>
            </Select>
            {error === null ? null : <Field.Error match>{error}</Field.Error>}
        </Field>
    );
}

/** A day to pay back by, or none: picking one sets a payoff plan after the write. */
function PlanDayField({
    day,
    invalid,
    label,
    note,
    onDay,
}: {
    day: string | null;
    invalid: boolean;
    label: string;
    note?: ReactNode;
    onDay: (day: string | null) => void;
}) {
    const { ledger } = useDashboard();
    const { form, plan } = useIntlayer("dashboard-debts");
    return (
        <Field invalid={invalid}>
            <Field.Label className={LABEL}>{label}</Field.Label>
            {day === null ? (
                <Button
                    className="text-muted-foreground w-full justify-start px-3 font-normal"
                    onClick={() => onDay(addMonths(ledger.today, DEFAULT_PLAN_MONTHS))}
                    type="button"
                    variant="outline"
                >
                    {form.optional}
                </Button>
            ) : (
                <DayField day={day} invalid={invalid} label={label} min={addDays(ledger.today, 1)} onDay={onDay} />
            )}
            {day !== null && note ? <span className="text-muted-foreground text-app-caption">{note}</span> : null}
            {invalid ? <Field.Error match>{plan.dateRequired}</Field.Error> : null}
        </Field>
    );
}

function usePeopleChoices() {
    const { model } = useDebts();
    return useMemo(() => {
        const people = peopleOf(model);
        const choices = people.map((row) => ({ id: row.account.id, name: row.account.name }));
        return {
            choices: choices.toSorted((a, b) => a.name.localeCompare(b.name)),
            people,
            quick: choices.slice(0, QUICK_PEOPLE),
        };
    }, [model]);
}

function planFor(ledger: Ledger, person: DebtRow | null) {
    if (person === null) {
        return { all: [], live: null };
    }
    return { all: plansOf(ledger, person.account.id), live: liveLine(person)?.goal ?? null };
}

const VERBS: readonly NewVerb[] = ["borrowed", "lent", "bought", "sold"];

interface NewDebtDraft {
    amount: number;
    categoryId: string | null;
    currency: string;
    move: Move;
    name: string;
    note: string;
    person: DebtRow | null;
    usd: number | null;
    verb: NewVerb;
}

const isOnCredit = (verb: NewVerb) => verb === "bought" || verb === "sold";

/** The person, when new, then whatever moved: an entry on credit, a transfer, or only an opening balance. */
function newDebtRows(ledger: Ledger, draft: NewDebtDraft, id: string, at: number): MovedRows {
    const { amount, currency, move, person, usd, verb } = draft;
    const opened = person
        ? []
        : [
              createdPerson(
                  ledger.books,
                  {
                      currency,
                      name: draft.name,
                      opening: 0,
                      openingUsd: null,
                      openedAt: instantOf(ledger, move.state.day, at),
                  },
                  id,
                  at
              ),
          ];
    if (isOnCredit(verb)) {
        const made = onCreditRows(
            ledger,
            {
                amountText: plainAmount(amount, currency),
                categoryId: draft.categoryId,
                currency,
                dateText: wallText(at, ledger),
                income: verb === "sold",
                note: draft.note,
                personId: id,
                usd,
            },
            amount,
            crypto.randomUUID(),
            at
        );
        if ("problem" in made) {
            return { problem: made.problem === "rateMissing" ? "rateMissing" : "saveFailed" };
        }
        return { rows: [...opened, ...made.rows] };
    }
    const moved = movedRows(ledger, {
        amount,
        at,
        move,
        note: draft.note,
        person: { currency, id },
        verb: verb === "borrowed" ? "borrowed" : "lent",
    });
    return "problem" in moved ? moved : { rows: [...opened, ...moved.rows] };
}

function VerbTabs({ onVerb, verb }: { onVerb: (verb: NewVerb) => void; verb: NewVerb }) {
    const { newForm } = useIntlayer("dashboard-debts");
    return (
        <Tabs onValueChange={(next: NewVerb) => onVerb(next)} value={verb} variant="segmented">
            <Tabs.List className="w-full *:flex-auto *:px-1">
                {VERBS.map((each) => (
                    <Tabs.Trigger key={each} value={each}>
                        {newForm.verbs[each]}
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
        </Tabs>
    );
}

/** A currency for someone new with nowhere to read one from, and its USD value when no rate covers it. */
function CurrencyRow({
    accounts,
    askCurrency,
    currency,
    move,
    onCurrency,
    usdInvalid,
}: {
    accounts: readonly AccountRow[];
    askCurrency: boolean;
    currency: string;
    move: Move;
    onCurrency: (currency: string) => void;
    usdInvalid: boolean;
}) {
    const { form } = useIntlayer("dashboard-debts");
    if (!askCurrency && !move.needsUsd) {
        return null;
    }
    return (
        <div className="grid items-start gap-3">
            {askCurrency ? (
                <CurrencyField
                    inUse={[...new Set(accounts.map((row) => row.currency))]}
                    label={form.currency}
                    onPick={onCurrency}
                    value={currency}
                />
            ) : null}
            {move.needsUsd ? (
                <CrossField
                    amount={move.state.usd}
                    currency={USD}
                    invalid={usdInvalid}
                    onAmount={(usd) => move.set({ usd })}
                />
            ) : null}
        </div>
    );
}

/** Shown before an amount is typed too, with the label read from which way the verb moves the balance. */
function PlanSection({
    after,
    currency,
    day,
    invalid,
    onDay,
    verb,
}: {
    after: number | null;
    currency: string;
    day: string | null;
    invalid: boolean;
    onDay: (day: string | null) => void;
    verb: NewVerb;
}) {
    const { ledger } = useDashboard();
    const { form, plan } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    if (after === 0) {
        return null;
    }
    const owing = (after ?? signedBy(verb, 1)) < 0;
    const pace = day !== null && after !== null && owing ? planAsk(Math.abs(after), ledger.today, day, currency) : null;
    let note: ReactNode = null;
    if (pace && day !== null) {
        const amount = money(pace.perMonth, currency);
        note =
            pace.monthsLeft > 0
                ? plan.perMonth({ amount, date: date.day(day) })
                : plan.by({ amount, date: date.day(day) });
    }
    return (
        <PlanDayField
            day={day}
            invalid={invalid}
            label={owing ? form.payBackBy.value : form.getBackBy.value}
            note={note}
            onDay={onDay}
        />
    );
}

function useNewDebtDraft(personId: string | null, startVerb: NewVerb) {
    const { ledger } = useDashboard();
    const accounts = useMoneyAccounts();
    const people = usePeopleChoices();
    const preset = people.people.find((row) => row.account.id === personId) ?? null;
    const [verb, setVerb] = useState<NewVerb>(startVerb);
    const [typed, setTyped] = useState<number | null>(null);
    const [name, setName] = useState(preset?.account.name ?? "");
    const [currencyPick, setCurrencyPick] = useState(ledger.currency);
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [note, setNote] = useState("");
    const [state, setMove, setDateInvalid, dateInvalid] = useMoveState();
    const matched = matchPerson(people.choices, name);
    const person = people.people.find((row) => row.account.id === matched?.id) ?? null;
    const onCredit = isOnCredit(verb);
    const fallback = defaultAccount(accounts, person?.account.currency ?? ledger.currency);
    const picked = onCredit ? null : (accounts.find((row) => row.id === pickedId(state, fallback)) ?? null);
    const askCurrency = person === null && picked === null;
    const currency = person?.account.currency ?? picked?.currency ?? currencyPick;
    // A figure entered in one currency is restated at the new currency's precision before it is saved.
    useOnChange([currency], () => {
        setTyped((last) => (last === null ? null : roundMoney(last, decimalsFor(currency))));
    });
    const amount = typed ?? 0;
    const moved = moveOf(ledger, {
        amount,
        fallback: onCredit ? null : fallback,
        personCurrency: currency,
        rows: onCredit ? [] : accounts,
        state,
    });
    const move: Move = { ...moved, dateInvalid, set: setMove, setDateInvalid };
    const draft: NewDebtDraft = {
        amount,
        categoryId,
        currency,
        move,
        name: name.trim(),
        note,
        person,
        usd: move.usd,
        verb,
    };
    return {
        accounts,
        nameText: name,
        askCurrency,
        draft,
        people,
        preset,
        set: {
            amount: setTyped,
            categoryId: setCategoryId,
            currency: setCurrencyPick,
            name: setName,
            note: setNote,
            verb: setVerb,
        },
        typed,
    };
}

function NewDebt({
    onClose,
    personId,
    verb: startVerb,
}: {
    onClose: () => void;
    personId: string | null;
    verb: NewVerb;
}) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const { form, newForm } = useIntlayer("dashboard-debts");
    const write = useWrite();
    const settledText = useSettledToast();
    const formId = useId();
    const caps = useAccountCaps();
    const payoff = usePayoffPlanGate();
    const { accounts, askCurrency, draft, nameText, people, preset, set, typed } = useNewDebtDraft(personId, startVerb);
    const { amount, currency, move, person, verb } = draft;
    const [planDay, setPlanDay] = useState<string | null>(null);
    const [payoffBlocked, setPayoffBlocked] = useState(false);
    const [tried, setTried] = useState(false);
    const [problem, setProblem] = useState<Problem>(null);
    const onCredit = isOnCredit(verb);
    const before = person?.account.balance ?? 0;
    const after = amount > 0 ? roundMoney(before + signedBy(verb, amount), decimalsFor(currency)) : before;
    const problems = {
        ...moveProblems(move, !onCredit),
        amount: !(amount > 0),
        category: onCredit && draft.categoryId === null,
        name: draft.name === "",
        plan: planDay !== null && planDay <= ledger.today,
    };
    const shown = tried ? problems : null;
    const submit = (at: number) => {
        setTried(true);
        setProblem(null);
        if ((!onCredit && move.dateInvalid.current) || Object.values(problems).some(Boolean)) {
            return;
        }
        if (person === null && caps.accounts) {
            return;
        }
        if (planDay !== null && !onCredit && after !== 0 && payoff.full(person?.account.id ?? null)) {
            return;
        }
        const current = { ...ledger, books: ledgerBooks(db) };
        const id = person?.account.id ?? crypto.randomUUID();
        const made = newDebtRows(current, draft, id, at);
        if ("problem" in made) {
            setProblem(made.problem);
            return;
        }
        const planned =
            planDay === null || onCredit || after === 0
                ? null
                : payoffPlanRows(
                      current.books,
                      { accountId: id, balance: after, currency, name: draft.name },
                      planFor(current, person),
                      targetInstant(ledger, planDay),
                      crypto.randomUUID(),
                      at
                  );
        if (planDay !== null && !onCredit && after !== 0 && planned === null) {
            setProblem("rateMissing");
            return;
        }
        const settles = person !== null && before !== 0 && after === 0;
        write(
            [...made.rows, ...(planned ?? [])],
            settles ? settledText(draft.name) : newForm.saved({ name: draft.name }).value,
            settles
        );
        onClose();
    };
    const categoryError = verb === "sold" ? newForm.soldNeedsCategory : newForm.boughtNeedsCategory;
    const dim = Object.values(shown ?? {}).some(Boolean) || typed === null;
    return (
        <FlowDialog label={newForm.title}>
            <Dialog.Body>
                <DebtForm formId={formId} onSubmit={submit}>
                    <VerbTabs
                        onVerb={(next) => {
                            set.verb(next);
                            set.categoryId(null);
                            setProblem(null);
                        }}
                        verb={verb}
                    />
                    <AmountField
                        amount={typed}
                        autoFocus={preset !== null}
                        currency={currency}
                        invalid={shown?.amount ?? false}
                        onAmount={set.amount}
                    />
                    <Field invalid={shown?.name ?? false}>
                        <Field.Label className={LABEL}>{form.name}</Field.Label>
                        <PersonField
                            invalid={shown?.name ?? false}
                            label={form.name.value}
                            onText={(text) => {
                                set.name(text);
                                move.set({ accountId: undefined, cross: undefined });
                            }}
                            people={people.choices}
                            placeholder={form.namePlaceholder.value}
                            quick={onCredit ? undefined : people.quick}
                            text={nameText}
                        />
                        {shown?.name ? <Field.Error match>{form.nameRequired}</Field.Error> : null}
                    </Field>
                    {person === null && caps.accounts && nameText.trim() !== "" ? (
                        <CapStatus
                            count={caps.used.accounts}
                            onGetPro={() => {
                                onClose();
                                openPaywall("people");
                            }}
                            trigger="people"
                        />
                    ) : null}
                    {onCredit ? (
                        <CategoryField
                            error={shown?.category ? categoryError : null}
                            income={verb === "sold"}
                            onPick={set.categoryId}
                            value={draft.categoryId}
                        />
                    ) : (
                        <MoveFields
                            accountLabel={verb === "borrowed" ? form.into.value : form.from.value}
                            move={{ ...move, needsUsd: false }}
                            rows={accounts}
                            tried={tried}
                        />
                    )}
                    <CurrencyRow
                        accounts={accounts}
                        askCurrency={askCurrency}
                        currency={currency}
                        move={move}
                        onCurrency={set.currency}
                        usdInvalid={shown?.usd ?? false}
                    />
                    {onCredit ? null : (
                        <>
                            <NoteField onText={set.note} text={draft.note} />
                            <PlanSection
                                after={amount > 0 ? after : null}
                                currency={currency}
                                day={planDay}
                                invalid={shown?.plan ?? false}
                                onDay={(day) => {
                                    if (day === null) {
                                        setPlanDay(null);
                                        return;
                                    }
                                    if (payoff.full(person?.account.id ?? null)) {
                                        setPayoffBlocked(true);
                                        return;
                                    }
                                    setPayoffBlocked(false);
                                    setPlanDay(day);
                                }}
                                verb={verb}
                            />
                            {payoffBlocked ? (
                                <CapStatus
                                    count={payoff.used(person?.account.id ?? null)}
                                    onGetPro={() => {
                                        onClose();
                                        openPaywall("payoff_plans");
                                    }}
                                    trigger="payoff_plans"
                                />
                            ) : null}
                        </>
                    )}
                    <ProblemLine problem={problem} />
                </DebtForm>
            </Dialog.Body>
            <Footer dim={dim} formId={formId} label={form.save} onClose={onClose} />
        </FlowDialog>
    );
}

function usePlanAsk() {
    const { ledger } = useDashboard();
    const { plan } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    return (balance: number, currency: string, day: string): ReactNode => {
        const pace = planAsk(balance, ledger.today, day, currency);
        const amount = money(pace?.perMonth ?? Math.abs(balance), currency);
        return pace && pace.monthsLeft > 0
            ? plan.perMonth({ amount, date: date.day(day) })
            : plan.by({ amount, date: date.day(day) });
    };
}

type PayDay = "endOfMonth" | "friday" | "tomorrow";

function payDays(today: string): Record<PayDay, string> {
    const tomorrow = addDays(today, 1);
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    let friday = addDays(today, (FRIDAY - weekday + WEEK) % WEEK || WEEK);
    if (friday === tomorrow) {
        friday = addDays(friday, WEEK);
    }
    let endOfMonth = addDays(addMonths(`${today.slice(0, 8)}01`, 1), -1);
    if (endOfMonth === today) {
        endOfMonth = addDays(addMonths(`${today.slice(0, 8)}01`, 2), -1);
    }
    return { endOfMonth, friday, tomorrow };
}

function useWeekdayDay() {
    const { locale } = useLocale();
    return useMemo(() => {
        const format = new Intl.DateTimeFormat(locale, { day: "numeric", timeZone: "UTC", weekday: "long" });
        return (day: string) => {
            const parts = format.formatToParts(new Date(`${day}T12:00:00Z`));
            const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((each) => each.type === type)?.value ?? "";
            const weekday = part("weekday");
            return `${weekday.charAt(0).toLocaleUpperCase(locale)}${weekday.slice(1)} ${part("day")}`;
        };
    }, [locale]);
}

function SomethingIOwe({ onClose }: { onClose: () => void }) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const { form, kinds, owe } = useIntlayer("dashboard-debts");
    const write = useWrite();
    const caps = useAccountCaps();
    const payoff = usePayoffPlanGate();
    const { money } = useDisplayFormat();
    const weekdayDay = useWeekdayDay();
    const formId = useId();
    const { choices, people } = usePeopleChoices();
    const [typed, setTyped] = useState<number | null>(null);
    const [name, setName] = useState("");
    const [note, setNote] = useState("");
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [payDay, setPayDay] = useState<PayDay | null>(null);
    const [payoffBlocked, setPayoffBlocked] = useState(false);
    const [moveState, setMove, setDateInvalid, dateInvalid] = useMoveState();
    const [tried, setTried] = useState(false);
    const [problem, setProblem] = useState<Problem>(null);
    const matched = matchPerson(choices, name);
    const person = people.find((row) => row.account.id === matched?.id) ?? null;
    const currency = person?.account.currency ?? ledger.currency;
    // A figure entered before the person is matched is restated at that person's currency precision.
    useOnChange([currency], () => {
        setTyped((last) => (last === null ? null : roundMoney(last, decimalsFor(currency))));
    });
    const amount = typed ?? 0;
    const days = payDays(ledger.today);
    const move: Move = {
        ...moveOf(ledger, { amount, fallback: null, personCurrency: currency, rows: [], state: moveState }),
        dateInvalid,
        set: setMove,
        setDateInvalid,
    };
    const problems = {
        amount: !(amount > 0),
        category: categoryId === null,
        name: name.trim() === "",
        usd: moveProblems(move).usd,
    };
    const shown = tried ? problems : null;
    const submit = (at: number) => {
        setTried(true);
        setProblem(null);
        if (Object.values(problems).some(Boolean)) {
            return;
        }
        if (person === null && caps.accounts) {
            return;
        }
        const after = roundMoney((person?.account.balance ?? 0) - amount, decimalsFor(currency));
        // The date chip checked the person matched then, and another device may have added a plan since.
        if (payDay !== null && after < 0 && payoff.full(person?.account.id ?? null)) {
            setPayoffBlocked(true);
            return;
        }
        const current = { ...ledger, books: ledgerBooks(db) };
        const id = person?.account.id ?? crypto.randomUUID();
        const trimmed = name.trim();
        const made = newDebtRows(
            current,
            {
                amount,
                categoryId,
                currency,
                move,
                name: trimmed,
                note: note.trim() === "" ? kinds.boughtOnCredit.value : note,
                person,
                usd: move.usd,
                verb: "bought",
            },
            id,
            at
        );
        if ("problem" in made) {
            setProblem(made.problem);
            return;
        }
        const planned =
            payDay === null || after >= 0
                ? []
                : payoffPlanRows(
                      current.books,
                      { accountId: id, balance: after, currency, name: trimmed },
                      planFor(current, person),
                      targetInstant(ledger, days[payDay]),
                      crypto.randomUUID(),
                      at
                  );
        if (planned === null) {
            setProblem("rateMissing");
            return;
        }
        write([...made.rows, ...planned], owe.saved({ amount: money(amount, currency), name: trimmed }).value);
        onClose();
    };
    const dim = (shown !== null && Object.values(shown).some(Boolean)) || typed === null;
    const payChoices: readonly { label: ReactNode; value: PayDay | null }[] = [
        { label: owe.tomorrow, value: "tomorrow" },
        { label: weekdayDay(days.friday), value: "friday" },
        { label: owe.endOfMonth, value: "endOfMonth" },
        { label: owe.noDate, value: null },
    ];
    return (
        <FlowDialog label={owe.title}>
            <Dialog.Body>
                <DebtForm formId={formId} onSubmit={submit}>
                    <AmountField
                        amount={typed}
                        currency={currency}
                        invalid={shown?.amount ?? false}
                        onAmount={setTyped}
                    />
                    <Field invalid={shown?.name ?? false}>
                        <Field.Label className={LABEL}>{owe.who}</Field.Label>
                        <PersonField
                            invalid={shown?.name ?? false}
                            label={owe.who.value}
                            onText={setName}
                            people={choices}
                            placeholder={owe.whoPlaceholder.value}
                            text={name}
                        />
                        {shown?.name ? <Field.Error match>{owe.whoRequired}</Field.Error> : null}
                    </Field>
                    {person === null && caps.accounts && name.trim() !== "" ? (
                        <CapStatus
                            count={caps.used.accounts}
                            onGetPro={() => {
                                onClose();
                                openPaywall("people");
                            }}
                            trigger="people"
                        />
                    ) : null}
                    <div className="grid grid-cols-2 items-start gap-3">
                        <NoteField
                            label={owe.whatFor.value}
                            onText={setNote}
                            placeholder={owe.whatForPlaceholder.value}
                            text={note}
                        />
                        <CategoryField
                            error={shown?.category ? owe.categoryRequired : null}
                            income={false}
                            onPick={setCategoryId}
                            placeholder={owe.choose.value}
                            value={categoryId}
                        />
                    </div>
                    {move.needsUsd ? (
                        <CrossField
                            amount={moveState.usd}
                            currency={USD}
                            invalid={shown?.usd ?? false}
                            onAmount={(usd) => move.set({ usd })}
                        />
                    ) : null}
                    <Field>
                        <Field.Label className={LABEL}>{owe.illPay}</Field.Label>
                        <Chips>
                            {payChoices.map(({ label, value }) => (
                                <Pick
                                    key={value ?? "none"}
                                    onPress={() => {
                                        if (value === null) {
                                            setPayDay(null);
                                            return;
                                        }
                                        if (payoff.full(person?.account.id ?? null)) {
                                            setPayoffBlocked(true);
                                            return;
                                        }
                                        setPayoffBlocked(false);
                                        setPayDay(value);
                                    }}
                                    pressed={payDay === value}
                                >
                                    {label}
                                </Pick>
                            ))}
                        </Chips>
                    </Field>
                    {payoffBlocked ? (
                        <CapStatus
                            count={payoff.used(person?.account.id ?? null)}
                            onGetPro={() => {
                                onClose();
                                openPaywall("payoff_plans");
                            }}
                            trigger="payoff_plans"
                        />
                    ) : null}
                    <ProblemLine problem={problem} />
                </DebtForm>
            </Dialog.Body>
            <Footer dim={dim} formId={formId} label={form.save} onClose={onClose} />
        </FlowDialog>
    );
}

function PlainRow({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className="text-app-label flex min-h-9 items-center gap-3 border-b last:border-0">
            <span className="text-muted-foreground min-w-0 truncate">{label}</span>
            <span className="dash-figure ml-auto">{children}</span>
        </div>
    );
}

function PayBack({ onClose, row, start }: { onClose: () => void; row: DebtRow; start: number | null }) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const { form, pay } = useIntlayer("dashboard-debts");
    const write = useWrite();
    const settledText = useSettledToast();
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const formId = useId();
    const accounts = useMoneyAccounts();
    const { account: person, amount: balance } = row;
    const { currency } = person;
    const youOwe = row.standing === "youOwe";
    const verb: DebtVerb = youOwe ? "paidBack" : "gotPaidBack";
    const [typed, setTyped] = useState<number | null>(start);
    const [replaced, setReplaced] = useState(0);
    const [note, setNote] = useState("");
    const [tried, setTried] = useState(false);
    const [problem, setProblem] = useState<Problem>(null);
    const [touched, setTouched] = useState(false);
    const [freshOver, setFreshOver] = useState(false);
    const amountDraft = useAmountDraft();
    const amount = typed ?? 0;
    const move = useMove(accounts, currency, amount);
    const decimals = decimalsFor(currency);
    // A prefilled default follows the balance while nobody has typed; typing wins and is checked at submit.
    useOnChange([balance], ([next]) => {
        if (!touched && start !== null) {
            setTyped(next);
            setReplaced((count) => count + 1);
            setFreshOver(false);
        }
        return undefined;
    });
    const line = liveLine(row);
    const perMonth = line?.pace?.perMonth ?? null;
    const chips = [
        perMonth !== null && perMonth < balance ? { amount: perMonth, id: "plan", label: pay.plan } : null,
        perMonth !== null && line?.behind
            ? {
                  amount: Math.min(balance, roundMoney(perMonth + line.behind, decimals)),
                  id: "behind",
                  label: pay.withBehind,
              }
            : null,
        { amount: balance, id: "all", label: pay.all },
    ].filter((chip) => chip !== null);
    const problems = {
        amount: !(amount > 0),
        over: amount > balance || freshOver,
        ...moveProblems(move),
    };
    const shown = tried ? problems : null;
    const submit = (at: number) => {
        setTried(true);
        setProblem(null);
        if (move.dateInvalid.current || Object.values(problems).some(Boolean)) {
            return;
        }
        const books = ledgerBooks(db);
        const balances = accountBalances(
            books,
            ledger.currency,
            ledger.rates,
            { now: ledger.now, offsetAt: ledger.offsetAt },
            ledger.opening
        );
        const liveAccount = balances.accounts.find((each) => each.id === person.id);
        const liveBalance = liveAccount ? Math.abs(liveAccount.balance) : balance;
        // A sync can lower the balance while the dialog is open: never record more than it, or the side flips.
        if (amount > liveBalance) {
            setFreshOver(true);
            return;
        }
        const moved = movedRows(
            { ...ledger, books },
            { amount, at, move, note, person: { currency, id: person.id }, verb }
        );
        if ("problem" in moved) {
            setProblem(moved.problem);
            return;
        }
        const settles = roundMoney(liveBalance - amount, decimals) === 0;
        write(
            moved.rows,
            settles
                ? settledText(person.name)
                : pay.saved({ amount: money(amount, currency), name: person.name }).value,
            settles
        );
        onClose();
    };
    const dim = (shown !== null && Object.values(shown).some(Boolean)) || typed === null;
    let label: ReactNode = youOwe ? pay.submitEmpty : pay.recordEmpty;
    if (amount > 0 && !amountDraft.pending) {
        label = (youOwe ? pay.submit : pay.record)({ amount: money(amount, currency) });
    }
    const detail =
        perMonth !== null && line !== null && line.behind !== null && line.behind > 0
            ? pay.monthDetail({
                  amount: money(perMonth, currency),
                  behind: money(line.behind, currency),
                  month: date.month(ledger.today.slice(0, 7)),
              })
            : undefined;
    return (
        <FlowDialog label={(youOwe ? pay.payTitle : pay.gotTitle)({ name: person.name })}>
            <Dialog.Body>
                <DebtForm formId={formId} onSubmit={submit}>
                    <Chips>
                        {chips.map((chip) => (
                            <Pick
                                key={chip.id}
                                onPress={() => {
                                    setTouched(true);
                                    setFreshOver(false);
                                    setTyped(chip.amount);
                                    setReplaced((count) => count + 1);
                                }}
                                pressed={amount === chip.amount}
                            >
                                {chip.label({ amount: money(chip.amount, currency) })}
                            </Pick>
                        ))}
                    </Chips>
                    <AmountField
                        amount={typed}
                        currency={currency}
                        detail={detail}
                        error={form.amountOver({ amount: money(balance, currency) })}
                        invalid={shown !== null && (shown.amount || shown.over)}
                        onAmount={(next) => {
                            setTouched(true);
                            setFreshOver(false);
                            setTyped(next);
                        }}
                        onDraft={amountDraft.report}
                        replaceKey={replaced}
                    />
                    <MoveFields
                        accountLabel={youOwe ? form.from.value : form.into.value}
                        move={move}
                        rows={accounts}
                        tried={tried}
                    />
                    <NoteField onText={setNote} text={note} />
                    <div>
                        {move.account ? (
                            <PlainRow label={pay.accountAfter({ account: move.account.name })}>
                                {money(
                                    roundMoney(
                                        move.account.balance - (youOwe ? move.cross : -move.cross),
                                        decimalsFor(move.account.currency)
                                    ),
                                    move.account.currency
                                )}
                            </PlainRow>
                        ) : null}
                        {perMonth !== null && line ? (
                            <PlainRow label={pay.until({ date: date.day(line.targetDay) })}>
                                {(line.pace?.monthsLeft ?? 0) <= 1
                                    ? money(Math.min(perMonth, balance), currency)
                                    : pay.perMonth({ amount: money(perMonth, currency) })}
                            </PlainRow>
                        ) : null}
                    </div>
                    <ProblemLine problem={problem} />
                </DebtForm>
            </Dialog.Body>
            <Footer dim={dim} formId={formId} label={label} onClose={onClose} />
        </FlowDialog>
    );
}

function Settle({ onClose, onSwitch, row }: { onClose: () => void; onSwitch: (flow: DebtFlow) => void; row: DebtRow }) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const { detail, form, settle } = useIntlayer("dashboard-debts");
    const write = useWrite();
    const settledText = useSettledToast();
    const { money } = useDisplayFormat();
    const formId = useId();
    const accounts = useMoneyAccounts();
    const { account: person, amount } = row;
    const { currency } = person;
    const youOwe = row.standing === "youOwe";
    const move = useMove(accounts, currency, amount);
    const [tried, setTried] = useState(false);
    const [problem, setProblem] = useState<Problem>(null);
    const settled = amount === 0;
    // A synced repayment can clear the debt under the dialog: its hidden fields must not keep refusing.
    const problems = settled ? { cross: false, date: false, usd: false } : moveProblems(move);
    const submit = (at: number) => {
        if (settled) {
            onClose();
            return;
        }
        setTried(true);
        setProblem(null);
        if (move.dateInvalid.current || Object.values(problems).some(Boolean)) {
            return;
        }
        const moved = movedRows(
            { ...ledger, books: ledgerBooks(db) },
            {
                amount,
                at,
                move,
                note: "",
                person: { currency, id: person.id },
                verb: youOwe ? "paidBack" : "gotPaidBack",
            }
        );
        if ("problem" in moved) {
            setProblem(moved.problem);
            return;
        }
        write(moved.rows, settledText(person.name), true);
        onClose();
    };
    const figure = money(amount, currency);
    return (
        <FlowDialog label={settle.title({ name: person.name })}>
            <Dialog.Body>
                <DebtForm formId={formId} onSubmit={submit}>
                    <Dialog.Description className="text-foreground text-wrap">
                        {settled
                            ? detail.settled
                            : (youOwe ? settle.bodyYouOwe : settle.bodyOwesYou)({
                                  amount: figure,
                                  name: person.name,
                              })}
                    </Dialog.Description>
                    {settled ? null : (
                        <MoveFields
                            accountLabel={youOwe ? form.from.value : form.into.value}
                            move={move}
                            rows={accounts}
                            tried={tried}
                        />
                    )}
                    <ProblemLine problem={problem} />
                </DebtForm>
            </Dialog.Body>
            <Footer
                dim={settled || (tried && Object.values(problems).some(Boolean))}
                formId={formId}
                label={settled ? detail.settled : settle.submit({ amount: figure })}
                onClose={onClose}
            >
                <Button
                    className={`me-auto ${FOOTER_PILL}`}
                    onClick={() => onSwitch({ accountId: person.id, kind: "pay" })}
                    variant="ghost"
                >
                    {settle.another}
                </Button>
            </Footer>
        </FlowDialog>
    );
}

function PlanDialog({ onClose, row }: { onClose: () => void; row: DebtRow }) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const { actions, cancel, form, kpi, plan } = useIntlayer("dashboard-debts");
    const { getPro } = useIntlayer("paywall");
    const write = useWrite();
    const removePlan = useRemovePlan();
    const ask = usePlanAsk();
    const payoff = usePayoffPlanGate();
    const { money } = useDisplayFormat();
    const formId = useId();
    const { account } = row;
    const live = liveLine(row);
    const [day, setDay] = useState(live?.targetDay ?? addMonths(ledger.today, DEFAULT_PLAN_MONTHS));
    const [tried, setTried] = useState(false);
    const [problem, setProblem] = useState<"noRate" | null>(null);
    // A live plan is an edit and never capped; a new one is checked against the plans of the other accounts.
    const capped = live === null && payoff.full(account.id);
    const late = day <= ledger.today;
    const invalid = tried && late;
    let label: string = form.payBackBy.value;
    if (row.card) {
        label = plan.payOffBy.value;
    } else if (row.standing === "owesYou") {
        label = form.getBackBy.value;
    }
    const submit = (at: number) => {
        setTried(true);
        if (late) {
            return;
        }
        if (live === null && payoff.full(account.id)) {
            onClose();
            openPaywall("payoff_plans");
            return;
        }
        const current = { ...ledger, books: ledgerBooks(db) };
        const rows = payoffPlanRows(
            current.books,
            { accountId: account.id, balance: account.balance, currency: account.currency, name: account.name },
            planFor(current, row),
            targetInstant(ledger, day),
            crypto.randomUUID(),
            at
        );
        if (rows === null) {
            setProblem("noRate");
            return;
        }
        write(rows, plan.saved.value);
        onClose();
    };
    return (
        <FlowDialog label={live ? plan.title : plan.setTitle}>
            <Dialog.Body>
                <DebtForm formId={formId} onSubmit={submit}>
                    <Field invalid={invalid}>
                        <Field.Label className={LABEL}>{label}</Field.Label>
                        <DayField
                            day={day}
                            invalid={invalid}
                            label={label}
                            min={addDays(ledger.today, 1)}
                            onDay={setDay}
                        />
                        {invalid ? <Field.Error match>{plan.dateRequired}</Field.Error> : null}
                        <Chips>
                            {PLAN_MONTHS.map((months) => {
                                const target = addMonths(ledger.today, months);
                                return (
                                    <Pick key={months} onPress={() => setDay(target)} pressed={day === target}>
                                        {months === YEAR_MONTHS ? plan.year : plan.months({ count: months })}
                                    </Pick>
                                );
                            })}
                        </Chips>
                    </Field>
                    <div className="rounded-app-lg border px-3">
                        <Fact label={row.standing === "owesYou" ? kpi.owesYou : kpi.youOwe}>
                            {money(row.amount, account.currency)}
                        </Fact>
                        <Fact label={plan.plan}>{late ? "–" : ask(account.balance, account.currency, day)}</Fact>
                    </div>
                    {problem ? (
                        <p className="text-destructive text-app-caption" role="alert">
                            {plan.noRate}
                        </p>
                    ) : null}
                    {capped ? <CapStatus count={payoff.used(account.id)} trigger="payoff_plans" /> : null}
                </DebtForm>
            </Dialog.Body>
            <Dialog.Footer>
                {live ? (
                    <Button
                        className={`me-auto ${FOOTER_PILL}`}
                        onClick={() => {
                            removePlan(account.id);
                            onClose();
                        }}
                        variant="secondary"
                    >
                        {actions.removePlan}
                    </Button>
                ) : null}
                <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                    {cancel}
                </Button>
                {capped ? (
                    <Button
                        className={FOOTER_PILL}
                        onClick={() => {
                            onClose();
                            openPaywall("payoff_plans");
                        }}
                    >
                        {getPro}
                    </Button>
                ) : (
                    <Button className={invalid ? `opacity-50 ${FOOTER_PILL}` : FOOTER_PILL} form={formId} type="submit">
                        {plan.save}
                    </Button>
                )}
            </Dialog.Footer>
        </FlowDialog>
    );
}

function Rename({ onClose, row }: { onClose: () => void; row: DebtRow }) {
    const db = useLedgerDb();
    const { form, rename } = useIntlayer("dashboard-debts");
    const write = useWrite();
    const formId = useId();
    const [name, setName] = useState(row.account.name);
    const [tried, setTried] = useState(false);
    const empty = name.trim() === "";
    const submit = (at: number) => {
        setTried(true);
        const account = ledgerBooks(db).accounts.find((each) => each.localId === row.account.id);
        if (empty || !account) {
            return;
        }
        if (name.trim() !== account.name) {
            write([renamedPerson(account, name, at)], rename.saved.value);
        }
        onClose();
    };
    return (
        <FlowDialog label={rename.title({ name: row.account.name })}>
            <Dialog.Body>
                <DebtForm formId={formId} onSubmit={submit}>
                    <Field invalid={tried && empty}>
                        <Field.Label className={LABEL}>{form.name}</Field.Label>
                        <Input
                            aria-invalid={(tried && empty) || undefined}
                            autoFocus
                            onChange={(event) => setName(event.target.value)}
                            value={name}
                        />
                        {tried && empty ? <Field.Error match>{rename.required}</Field.Error> : null}
                    </Field>
                </DebtForm>
            </Dialog.Body>
            <Footer dim={tried && empty} formId={formId} label={form.save} onClose={onClose} />
        </FlowDialog>
    );
}

function DeleteDebt({ onClose, row }: { onClose: () => void; row: DebtRow }) {
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const { cancel, delete: copy } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const navigate = useNavigate();
    const onDetail = useLocation({ select: (location) => location.pathname !== "/debts" });
    const count = row.facts.movements.length;
    const amount = money(row.amount, row.account.currency);
    const remove = () => {
        const books = ledgerBooks(db);
        const account = books.accounts.find((each) => each.localId === row.account.id);
        onClose();
        if (!account) {
            return;
        }
        committer.commitWithUndo(deletedAccount(books, account, Date.now()), {
            after: onDetail
                ? navigate({ to: "/debts", viewTransition: viewTransition("push-left", { back: true }) })
                : undefined,
            failed: copy.failed.value,
            text: copy.toast({ name: row.account.name }).value,
        });
    };
    return (
        <FlowDialog label={copy.title({ name: row.account.name })}>
            <Dialog.Body>
                <Dialog.Description className="text-foreground text-wrap">
                    {count === 1 ? copy.bodyOne({ amount }) : copy.body({ amount, count })}
                </Dialog.Description>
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

/** A flow whose target is gone or is not a person closes itself: the dialog has nothing to ask. */
function Refused({ onClose }: { onClose: () => void }) {
    useOnMount(() => {
        onClose();
    });
    return null;
}

export function DebtDialogs({
    flow,
    onClose,
    onSwitch,
}: {
    flow: DebtFlow;
    onClose: () => void;
    onSwitch: (flow: DebtFlow) => void;
}) {
    const { model } = useDebts();
    if (flow.kind === "new") {
        return (
            <NewDebt
                key={`${flow.personId}-${flow.verb}`}
                onClose={onClose}
                personId={flow.personId}
                verb={flow.verb}
            />
        );
    }
    if (flow.kind === "owe") {
        return <SomethingIOwe onClose={onClose} />;
    }
    // Rename and delete belong to a person: a card or loan is renamed and removed from its account page.
    if (flow.kind === "rename" || flow.kind === "delete") {
        const person = peopleOf(model).find((each) => each.account.id === flow.accountId);
        if (!person) {
            return <Refused onClose={onClose} />;
        }
        return flow.kind === "delete" ? (
            <DeleteDebt onClose={onClose} row={person} />
        ) : (
            <Rename onClose={onClose} row={person} />
        );
    }
    const row = [...peopleOf(model), ...model.cards].find((each) => each.account.id === flow.accountId);
    if (!row) {
        return <Refused onClose={onClose} />;
    }
    switch (flow.kind) {
        case "pay": {
            return standingOf(row.account.balance, row.account.currency) === "settled" ? null : (
                <PayBack onClose={onClose} row={row} start={flow.amount ?? null} />
            );
        }
        case "plan": {
            return takesPayoffPlan(row.account) ? <PlanDialog onClose={onClose} row={row} /> : null;
        }
        default: {
            return <Settle onClose={onClose} onSwitch={onSwitch} row={row} />;
        }
    }
}
