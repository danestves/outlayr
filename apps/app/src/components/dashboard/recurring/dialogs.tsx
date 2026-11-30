import { decimalsFor } from "@outlayr/money/currency";
import { fromWall, wallNoon } from "@outlayr/money/ledger-zone";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { Button } from "panelui-web/button";
import { Checkbox } from "panelui-web/checkbox";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Switch } from "panelui-web/switch";
import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { DialogContent } from "@/components/ui/dialog-content";
import { MoneyField } from "@/components/ui/money-field";
import { parseAmount } from "@/lib/account-writes";
import { addDays, nextCharges } from "@/lib/recurring";
import type { Candidate, Charge, Schedule } from "@/lib/recurring";
import { resumeCharge } from "@/lib/recurring-writes";
import type { PauseMode, ScheduleDraft } from "@/lib/recurring-writes";

import { amountText, FlowDialog } from "../accounts/fields";
import { Pick, useCategoryOptions } from "../transactions/entry-form";
import { StateBadge } from "./all";
import { CandidateTile, ScheduleTile, useChargeMoney, useDay, useRepeatText } from "./parts";
import { AccountPick, DayField } from "./schedule-form";

const PAUSE_MODES = ["next", "until", "open"] as const satisfies readonly PauseMode[];
const UNTIL_STEPS = 3;
const UNTIL_FALLBACK_DAYS = 60;

function Shell({ children, onClose, width }: { children: ReactNode; onClose: () => void; width?: string }) {
    return (
        <Dialog onOpenChange={(open) => (open ? undefined : onClose())} open>
            <DialogContent className={width} size="md">
                {children}
            </DialogContent>
        </Dialog>
    );
}

const roundedAmount = (amount: number, currency: string) =>
    parseAmount(amountText(amount, currency), decimalsFor(currency));

function DateText({ label, onChange, value }: { label: string; onChange: (day: string) => void; value: string }) {
    const days = useDay();
    const input = useRef<HTMLInputElement>(null);
    return (
        <span className="relative">
            <button
                className="dash-figure text-muted-foreground hover:text-foreground text-app-label underline-offset-4 hover:underline"
                onClick={(event) => {
                    event.preventDefault();
                    input.current?.showPicker();
                }}
                type="button"
            >
                {days.day(value, "")}
            </button>
            <input
                aria-label={label}
                className="pointer-events-none absolute inset-0 opacity-0"
                onChange={(event) => {
                    if (event.target.value !== "") {
                        onChange(event.target.value);
                    }
                }}
                ref={input}
                tabIndex={-1}
                type="date"
                value={value}
            />
        </span>
    );
}

export function PauseDialog({
    onClose,
    onPause,
    schedule,
}: {
    onClose: () => void;
    onPause: (mode: PauseMode, until: string) => void;
    schedule: Schedule;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const days = useDay();
    const cash = useChargeMoney();
    const [mode, setMode] = useState<PauseMode>("until");
    const [until, setUntil] = useState(
        () => nextCharges(schedule, ledger, UNTIL_STEPS).at(-1)?.day ?? addDays(ledger.today, UNTIL_FALLBACK_DAYS)
    );
    const name = useId();
    const labels = { next: copy.pause.next, open: copy.pause.open, until: copy.pause.until };
    const trailing = (each: PauseMode) => {
        if (each === "next") {
            return schedule.next ? (
                <span className="dash-figure text-muted-foreground text-app-label">
                    {days.day(schedule.next.day, ledger.today)}
                </span>
            ) : null;
        }
        return each === "until" ? <DateText label={copy.pause.until.value} onChange={setUntil} value={until} /> : null;
    };
    const resumes = resumeCharge(ledger, schedule, mode, until);
    return (
        <Shell onClose={onClose} width="max-w-105">
            <FlowDialog label={copy.pause.title({ name: schedule.name })}>
                <Dialog.Body className="gap-2">
                    <div aria-label={copy.pause.title({ name: schedule.name }).value} role="radiogroup">
                        {PAUSE_MODES.map((each) => {
                            const on = mode === each;
                            return (
                                <label
                                    className={`rounded-app-md text-app-body mb-2 flex min-h-11 cursor-pointer items-center gap-2.5 border px-3 font-medium transition-colors has-disabled:cursor-default has-disabled:opacity-50 ${on ? "border-app-tint/45 bg-app-tint/10" : "hover:bg-muted/40"}`}
                                    key={each}
                                >
                                    <input
                                        checked={on}
                                        className="accent-app-tint size-4"
                                        disabled={each === "next" && schedule.next === null}
                                        name={name}
                                        onChange={() => setMode(each)}
                                        type="radio"
                                    />
                                    <span className="me-auto">{labels[each]}</span>
                                    {trailing(each)}
                                </label>
                            );
                        })}
                    </div>
                    {schedule.perMonth > 0 ? (
                        <p className="text-muted-foreground text-app-label">
                            {copy.pause.leaves({ amount: cash.plain(schedule.perMonth) })}
                        </p>
                    ) : null}
                </Dialog.Body>
                <Dialog.Footer>
                    <Button onClick={onClose} variant="outline">
                        {copy.cancel}
                    </Button>
                    <Button disabled={mode === "until" && resumes === null} onClick={() => onPause(mode, until)}>
                        {copy.actions.pause}
                    </Button>
                </Dialog.Footer>
            </FlowDialog>
        </Shell>
    );
}

export interface LogOverride {
    accountId: string | null;
    amount: number;
    date: number;
}

export function LogDialog({
    charge,
    onClose,
    onLog,
    onSkip,
    schedule,
}: {
    charge: Charge;
    onClose: () => void;
    onLog: (override: LogOverride) => void;
    onSkip: () => void;
    schedule: Schedule;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const days = useDay();
    const currency = schedule.seed.currency ?? ledger.currency;
    const [day, setDay] = useState(charge.day);
    const [accountId, setAccountId] = useState(schedule.seed.accountId);
    const [amount, setAmount] = useState<number | null>(() => roundedAmount(schedule.seed.amount, currency));
    const valid = amount !== null && amount > 0;
    const line =
        charge.day === ledger.today ? copy.log.dueToday : copy.log.dueOn({ date: days.day(charge.day, ledger.today) });
    return (
        <Shell onClose={onClose} width="max-w-110">
            <FlowDialog
                head={<ScheduleTile name={schedule.name} seed={schedule.seed} size="md" />}
                label={
                    <span className="flex items-center gap-2.5">
                        {schedule.name}
                        <StateBadge schedule={schedule} />
                    </span>
                }
            >
                <Dialog.Body className="gap-3.5">
                    <p className="text-muted-foreground text-app-body">{line}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field className="sm:col-span-2" invalid={!valid}>
                            <MoneyField
                                className={valid ? "max-w-none" : "border-destructive max-w-none"}
                                codes={[currency]}
                                label={copy.fields.amount}
                                onValueChange={(next) => setAmount(next.amount)}
                                value={{ amount, code: currency }}
                            />
                        </Field>
                        <Field>
                            <Field.Label>{copy.fields.paidOn}</Field.Label>
                            <DayField label={copy.fields.paidOn.value} onChange={setDay} value={day} />
                        </Field>
                        <Field>
                            <Field.Label>{copy.fields.account}</Field.Label>
                            <AccountPick onPick={setAccountId} value={accountId} />
                        </Field>
                    </div>
                </Dialog.Body>
                <Dialog.Footer>
                    <Button className="me-auto" onClick={onSkip} variant="outline">
                        {schedule.due.length > 1
                            ? copy.log.skipAll({ count: String(schedule.due.length) })
                            : copy.log.skip}
                    </Button>
                    <Button onClick={onClose} variant="outline">
                        {copy.cancel}
                    </Button>
                    <Button
                        disabled={!valid}
                        onClick={() => {
                            if (amount !== null) {
                                onLog({ accountId, amount, date: fromWall(wallNoon(day), ledger.offsetAt) });
                            }
                        }}
                    >
                        {copy.actions.logIt}
                    </Button>
                </Dialog.Footer>
            </FlowDialog>
        </Shell>
    );
}

export function DeleteDialog({
    entries,
    onClose,
    onDelete,
    schedule,
}: {
    entries: readonly string[];
    onClose: () => void;
    onDelete: (alsoEntries: boolean) => void;
    schedule: Schedule;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const [also, setAlso] = useState(false);
    const count = entries.length;
    const body = () => {
        if (count === 0) {
            return copy.remove.bodyNone;
        }
        return count === 1 ? copy.remove.bodyOne : copy.remove.body({ count: String(count) });
    };
    return (
        <Shell onClose={onClose} width="max-w-105">
            <FlowDialog label={copy.remove.title({ name: schedule.name })}>
                <Dialog.Body className="gap-3">
                    <p className="text-muted-foreground text-app-body">{body()}</p>
                    {count > 0 ? (
                        <label className="text-app-label flex min-h-8 items-center gap-2.5">
                            <Checkbox checked={also} onCheckedChange={setAlso} />
                            {count === 1 ? copy.remove.alsoOne : copy.remove.also({ count: String(count) })}
                        </label>
                    ) : null}
                </Dialog.Body>
                <Dialog.Footer>
                    <Button onClick={onClose} variant="outline">
                        {copy.cancel}
                    </Button>
                    <Button onClick={() => onDelete(also)} variant="destructive">
                        {copy.actions.delete}
                    </Button>
                </Dialog.Footer>
            </FlowDialog>
        </Shell>
    );
}

const REPEATS = [
    { every: 1, type: RECURRING_TYPE.daily },
    { every: 1, type: RECURRING_TYPE.weekly },
    { every: 2, type: RECURRING_TYPE.weekly },
    { every: 1, type: RECURRING_TYPE.monthly },
    { every: 3, type: RECURRING_TYPE.monthly },
    { every: 1, type: RECURRING_TYPE.yearly },
] as const;

const repeatKey = (type: number, every: number) => `${type}:${every}`;

export function ConfirmDialog({
    candidate,
    onClose,
    onConfirm,
    onDismiss,
}: {
    candidate: Candidate;
    onClose: () => void;
    onConfirm: (linkPast: boolean, changed: ScheduleDraft | null) => void;
    onDismiss: () => void;
}) {
    const copy = useIntlayer("dashboard-recurring");
    const { ledger } = useDashboard();
    const days = useDay();
    const repeat = useRepeatText();
    const categoryOptions = useCategoryOptions(ledger, candidate.income);
    const original = roundedAmount(candidate.amount, candidate.currency);
    const cadenceAtFirst = repeatKey(candidate.type, candidate.every);
    const [amount, setAmount] = useState<number | null>(original);
    const [cadence, setCadence] = useState(cadenceAtFirst);
    const [day, setDay] = useState(candidate.next.day);
    const [accountId, setAccountId] = useState(candidate.accountId);
    const [categoryId, setCategoryId] = useState(candidate.categoryId);
    const [link, setLink] = useState(true);
    const switchId = useId();
    const valid = amount !== null && amount > 0 && categoryId !== null;
    const past = candidate.entries.toSorted((a, b) => a.at - b.at);
    const first = past.at(0);
    const last = past.at(-1);
    const known = REPEATS.some((each) => repeatKey(each.type, each.every) === cadenceAtFirst);
    const repeats = known ? [...REPEATS] : [...REPEATS, { every: candidate.every, type: candidate.type }];
    const picked = repeats.find((each) => repeatKey(each.type, each.every) === cadence);
    const changed =
        amount !== original ||
        day !== candidate.next.day ||
        accountId !== candidate.accountId ||
        categoryId !== candidate.categoryId ||
        cadence !== cadenceAtFirst;
    const linkText = () => {
        if (!first || !last) {
            return null;
        }
        const from = days.day(first.day, ledger.today);
        return past.length === 1
            ? copy.confirm.linkOne({ from })
            : copy.confirm.link({ count: String(past.length), from, to: days.day(last.day, ledger.today) });
    };
    const confirm = () => {
        const draft: ScheduleDraft | null =
            changed && picked && amount !== null
                ? {
                      accountId,
                      amount,
                      categoryId,
                      currency: candidate.currency,
                      date: fromWall(wallNoon(day), ledger.offsetAt),
                      details: "",
                      endDate: null,
                      every: picked.every,
                      income: candidate.income,
                      note: candidate.name,
                      type: picked.type,
                  }
                : null;
        onConfirm(link, draft);
    };
    return (
        <Shell onClose={onClose}>
            <FlowDialog head={<CandidateTile candidate={candidate} />} label={candidate.name}>
                <Dialog.Body className="gap-3.5">
                    <div className="grid gap-3 gap-y-3.5 sm:grid-cols-2">
                        <Field className="sm:col-span-2" invalid={amount === null || amount <= 0}>
                            <MoneyField
                                className={
                                    amount !== null && amount > 0 ? "max-w-none" : "border-destructive max-w-none"
                                }
                                codes={[candidate.currency]}
                                label={copy.fields.amount}
                                onValueChange={(next) => setAmount(next.amount)}
                                value={{ amount, code: candidate.currency }}
                            />
                        </Field>
                        <Field>
                            <Field.Label>{copy.fields.repeats}</Field.Label>
                            <Pick
                                onPick={setCadence}
                                options={repeats.map((each) => ({
                                    label: repeat.short(each.type, each.every),
                                    value: repeatKey(each.type, each.every),
                                }))}
                                quiet={false}
                                value={cadence}
                            />
                        </Field>
                        <Field>
                            <Field.Label>{copy.columns.nextDate}</Field.Label>
                            <DayField label={copy.columns.nextDate.value} onChange={setDay} value={day} />
                        </Field>
                        <Field>
                            <Field.Label>{copy.fields.account}</Field.Label>
                            <AccountPick onPick={setAccountId} value={accountId} />
                        </Field>
                        <Field>
                            <Field.Label>{copy.fields.category}</Field.Label>
                            <Pick
                                invalid={categoryId === null}
                                onPick={setCategoryId}
                                options={categoryOptions}
                                placeholder={copy.form.pickCategory.value}
                                quiet={false}
                                value={categoryId}
                            />
                        </Field>
                    </div>
                    {past.length > 0 ? (
                        <div className="rounded-app-md flex items-center justify-between gap-4 border px-4 py-3">
                            <label className="text-app-label" htmlFor={switchId}>
                                {linkText()}
                            </label>
                            <Switch checked={link} id={switchId} onCheckedChange={setLink} />
                        </div>
                    ) : null}
                </Dialog.Body>
                <Dialog.Footer>
                    <Button className="me-auto" onClick={onDismiss} variant="outline">
                        {copy.detected.notRecurring}
                    </Button>
                    <Button onClick={onClose} variant="outline">
                        {copy.cancel}
                    </Button>
                    <Button disabled={!valid} onClick={confirm}>
                        {copy.detected.confirm}
                    </Button>
                </Dialog.Footer>
            </FlowDialog>
        </Shell>
    );
}
