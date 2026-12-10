import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ImageAdd01Icon from "@hugeicons/core-free-icons/ImageAdd01Icon";
import { decimalsFor } from "@outlayr/money/currency";
import { freeLimitUsage, fullAccountCaps } from "@outlayr/money/free-limits";
import { EVERY_ORDER, MAX_INSTALLMENT_COUNT, newInstallmentDraft } from "@outlayr/money/installment-draft";
import type { EveryOption } from "@outlayr/money/installment-draft";
import { installmentAppsIn, installmentRegion } from "@outlayr/money/institution-map";
import type { InstallmentApp } from "@outlayr/money/institution-map";
import { accountLook } from "@outlayr/money/ledger-log";
import { roundMoney } from "@outlayr/money/round";
import { useOnChange } from "@outlayr/shared/lifecycle";
import { Button } from "panelui-web/button";
import { Chip } from "panelui-web/chip";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Select } from "panelui-web/select";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { useDateFormat } from "@/components/dashboard/home/format";
import { CapStatus } from "@/components/dashboard/paywall/cap-copy";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { AccountTile } from "@/components/ledger/tiles";
import { anyPendingDraft, useAmountDraft } from "@/components/ui/amount-draft";
import { MoneyField } from "@/components/ui/money-field";
import { SelectContent } from "@/components/ui/select-content";
import { useProLocked } from "@/lib/account-state";
import { createdAccount } from "@/lib/account-writes";
import { openAccounts, startOfDay } from "@/lib/dashboard-series-ledger";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import type { PurchaseSeed } from "@/lib/installment-scan";
import { feeRows, outsidePayment } from "@/lib/installment-writes";
import type { CommitRow } from "@/lib/ledger-committer";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { openPaywall } from "@/lib/paywall-trigger";
import { planPurchase, purchaseInInstallments } from "@/lib/plan-writes";
import type { PurchaseDraft } from "@/lib/plan-writes";

import { DayField, FlowDialog, focusNode } from "./fields";
import { useAccountFlows } from "./flows";
import type { AccountFlow } from "./flows";
import { Glyph } from "./glyph";
import { logoIdentity } from "./identity-picker";

const PRESET_COUNTS = [3, 4, 6, 12, 18] as const;
const CHIP = "dash-figure font-sans [&>[data-slot=chip-check]]:hidden";
const OTHER_APP = "other";
const CHEVRON = <Glyph icon={ArrowDown01Icon} size={16} />;

const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const fromKey = (key: string) => {
    const [year = 0, month = 1, day = 1] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
};

function browserRegion() {
    try {
        return installmentRegion(new Intl.Locale(navigator.language).region);
    } catch {
        return null;
    }
}

function ChoiceField<Value extends string>({
    figure = false,
    label,
    onPick,
    options,
    value,
}: {
    figure?: boolean;
    label: ReactNode;
    onPick: (value: Value) => void;
    options: readonly { label: string; value: Value }[];
    value: Value;
}) {
    return (
        <Field>
            <Field.Label>{label}</Field.Label>
            <Select items={options} onValueChange={(next) => next && onPick(next)} value={value}>
                <Select.Trigger icon={CHEVRON}>
                    <Select.Value className={figure ? "font-mono tabular-nums" : undefined} />
                </Select.Trigger>
                <SelectContent>
                    {options.map((option) => (
                        <Select.Item key={option.value} value={option.value}>
                            {option.label}
                        </Select.Item>
                    ))}
                </SelectContent>
            </Select>
        </Field>
    );
}

/** Nothing to pick yet, so picking one of the region's apps creates it. */
function NoCardsSelect({ onAdd, onOther }: { onAdd: (app: InstallmentApp) => void; onOther: () => void }) {
    const { purchase } = useIntlayer("dashboard-accounts");
    const { locale } = useLocale();
    const region = browserRegion();
    const apps = installmentAppsIn(region);
    const regionName = region && new Intl.DisplayNames([locale], { style: "short", type: "region" }).of(region);
    return (
        <Select
            onValueChange={(next) => {
                const app = apps.find((each) => each.id === next);
                if (app) {
                    onAdd(app);
                } else if (next === OTHER_APP) {
                    onOther();
                }
            }}
            value={null}
        >
            <Select.Trigger icon={CHEVRON}>
                <Select.Value placeholder={purchase.pick.value} />
            </Select.Trigger>
            <SelectContent>
                {apps.length > 0 ? (
                    <Select.Group>
                        <Select.GroupLabel>{purchase.appsIn({ region: regionName ?? "" })}</Select.GroupLabel>
                        {apps.map((app) => (
                            <Select.Item key={app.id} value={app.id}>
                                <span className="flex w-full items-center justify-between gap-3">
                                    {app.label}
                                    <span className="text-app-tint">{purchase.add}</span>
                                </span>
                            </Select.Item>
                        ))}
                    </Select.Group>
                ) : null}
                {apps.length > 0 ? <Select.Separator /> : null}
                <Select.Item value={OTHER_APP}>{purchase.other}</Select.Item>
            </SelectContent>
        </Select>
    );
}

function CategoryDot({ color }: { color: string | null | undefined }) {
    return <i className="size-1.5 flex-none rounded-full" style={{ background: color ?? undefined }} />;
}

function CategoryField({ onPick, value }: { onPick: (id: string | null) => void; value: string | null }) {
    const { ledger } = useDashboard();
    const { purchase } = useIntlayer("dashboard-accounts");
    const categories = ledger.books.categories
        .filter((row) => row.deletedAt === null && !row.income && row.parentId === null)
        .toSorted((a, b) => a.sortOrder - b.sortOrder);
    const chosen = categories.find((row) => row.localId === value);
    return (
        <Field>
            <Field.Label>{purchase.category}</Field.Label>
            <Select
                items={categories.map((row) => ({ label: row.name, value: row.localId }))}
                onValueChange={onPick}
                value={value}
            >
                <Select.Trigger icon={CHEVRON}>
                    {chosen ? <CategoryDot color={chosen.color} /> : null}
                    <Select.Value placeholder={purchase.pick.value} />
                </Select.Trigger>
                <SelectContent>
                    {categories.map((row) => (
                        <Select.Item icon={<CategoryDot color={row.color} />} key={row.localId} value={row.localId}>
                            {row.name}
                        </Select.Item>
                    ))}
                </SelectContent>
            </Select>
        </Field>
    );
}

function AccountField({
    error,
    onAdd,
    onOther,
    onPick,
    value,
}: {
    error: boolean;
    onAdd: (app: InstallmentApp) => void;
    onOther: () => void;
    onPick: (id: string | null) => void;
    value: string | null;
}) {
    const { ledger } = useDashboard();
    const { purchase } = useIntlayer("dashboard-accounts");
    const cards = openAccounts(ledger.books).filter((row) => row.kind === "liability");
    const chosen = cards.find((row) => row.localId === value);
    return (
        <Field invalid={error}>
            <Field.Label>{purchase.account}</Field.Label>
            {cards.length === 0 ? (
                <NoCardsSelect onAdd={onAdd} onOther={onOther} />
            ) : (
                <Select
                    items={cards.map((row) => ({ label: row.name, value: row.localId }))}
                    onValueChange={onPick}
                    value={value}
                >
                    <Select.Trigger icon={CHEVRON}>
                        {chosen ? <AccountTile account={accountLook(chosen)} size="sm" /> : null}
                        <Select.Value placeholder={purchase.pick.value} />
                    </Select.Trigger>
                    <SelectContent>
                        {cards.map((row) => (
                            <Select.Item key={row.localId} value={row.localId}>
                                {row.name}
                            </Select.Item>
                        ))}
                    </SelectContent>
                </Select>
            )}
            {error ? <Field.Error match>{purchase.accountRequired}</Field.Error> : null}
        </Field>
    );
}

const SUMMARY_ROW = "text-app-label flex h-9 items-center";

function Summary({ currency, plan }: { currency: string; plan: ReturnType<typeof planPurchase> }) {
    const { purchase } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const { ahead, eachTooSmall, over, total, upfrontTooHigh } = plan;
    const [first] = ahead;
    const last = ahead.at(-1);
    // The future total is what is still owed after the upfront, so it sums the rows still ahead.
    const future = roundMoney(
        ahead.reduce((sum, row) => sum + row.amount, 0),
        decimalsFor(currency)
    );
    const sameEach = first !== undefined && ahead.every((row) => row.amount === first.amount);
    const dates = () => {
        if (!first || !last) {
            return null;
        }
        const from = date.day(dayKey(first.dueDate));
        return first === last ? from : purchase.range({ from, to: date.day(dayKey(last.dueDate)) }).value;
    };
    return (
        <div>
            <div className={`rounded-app-lg border px-3 ${over > 0 ? "border-destructive" : ""}`}>
                {first ? (
                    <>
                        <div className={`${SUMMARY_ROW} border-b`}>
                            <span className="text-muted-foreground">
                                {sameEach
                                    ? purchase.thenEach({ amount: money(first.amount, currency), count: ahead.length })
                                    : purchase.thenMixed({ count: ahead.length })}
                            </span>
                            <span className="ml-auto font-mono tabular-nums">{money(future, currency)}</span>
                        </div>
                        <div className={`${SUMMARY_ROW} border-b`}>
                            <span className="text-muted-foreground">{purchase.due}</span>
                            <span className="ml-auto font-mono tabular-nums">{dates()}</span>
                        </div>
                    </>
                ) : null}
                <div className={SUMMARY_ROW}>
                    <span className="text-muted-foreground">{purchase.total}</span>
                    <span className="ml-auto font-mono tabular-nums">{money(total, currency)}</span>
                </div>
            </div>
            {over > 0 ? (
                <p className="text-destructive mt-1.5 text-xs" role="alert">
                    {purchase.overPrice({ amount: money(over, currency) })}
                </p>
            ) : null}
            {upfrontTooHigh ? (
                <p className="text-destructive mt-1.5 text-xs" role="alert">
                    {purchase.upfrontTooHigh}
                </p>
            ) : null}
            {eachTooSmall ? (
                <p className="text-destructive mt-1.5 text-xs" role="alert">
                    {purchase.eachTooSmall}
                </p>
            ) : null}
        </div>
    );
}

// While a draft hides the Summary, the Each field's own warning explains it instead.
function eachInvalidOf(plan: ReturnType<typeof planPurchase>, pending: boolean): boolean {
    return !pending && (plan.over > 0 || plan.eachTooSmall);
}

function purchaseRows(
    ledger: Ledger,
    {
        categoryId,
        purchasedOn,
        schedule,
        ...draft
    }: Omit<PurchaseDraft, "categoryName" | "purchasedAt"> & { purchasedOn: Date | null }
) {
    const at = Date.now();
    return purchaseInInstallments(
        ledger,
        {
            ...draft,
            categoryId,
            categoryName: ledger.books.categories.find((row) => row.localId === categoryId)?.name ?? null,
            purchasedAt: purchasedOn ? startOfDay(ledger, dayKey(purchasedOn)) : at,
            // Due days are walls in the ledger's zone, which the browser's may not share.
            schedule: schedule.map((row) => ({ ...row, dueDate: new Date(startOfDay(ledger, dayKey(row.dueDate))) })),
        },
        () => crypto.randomUUID(),
        at
    );
}

function seededFees(
    ledger: Ledger,
    rows: readonly CommitRow[],
    {
        categoryId,
        currency,
        fees,
        note,
        paidBefore,
    }: { categoryId: string | null; currency: string; fees: PurchaseSeed["fees"]; note: string; paidBefore: number }
) {
    const plan = rows.find((row) => row.table === "installmentPlans");
    if (plan?.table !== "installmentPlans") {
        return [];
    }
    const at = Date.now();
    const view = { account: { id: plan.fields.accountId }, categoryId, currency, id: plan.localId };
    return fees.flatMap((fee) => {
        const due = rows.find((row) => row.table === "installments" && row.fields.sequence === fee.sequence);
        if (due?.table !== "installments") {
            return [];
        }
        const date = Math.min(due.fields.dueDate, at);
        const charged = feeRows(ledger, view, due.localId, { amount: fee.amount, date, note }, at);
        return fee.sequence <= paidBefore
            ? [...charged, outsidePayment(ledger.books, view, { amount: fee.amount, date }, crypto.randomUUID(), at)]
            : charged;
    });
}

export interface PurchaseValues {
    categoryId: string | null;
    count: number;
    each?: number | null;
    every: EveryOption;
    firstDueKey: string | null;
    name: string;
    picked: string | null;
    total: number | null;
    upfront: number | null;
}

function startFields(seed: PurchaseSeed | undefined, picked: string | null): PurchaseValues {
    return {
        categoryId: null,
        count: seed?.count ?? newInstallmentDraft(null).count,
        every: seed?.every ?? "days14",
        firstDueKey: seed ? dayKey(seed.firstDue) : null,
        name: "",
        picked,
        total: seed?.price ?? null,
        upfront: seed?.upfront || null,
    };
}

function stillScanned(
    seed: PurchaseSeed | undefined,
    form: Pick<PurchaseSeed, "count" | "every" | "price" | "upfront"> & {
        accountId: string | null;
        each: number | null;
        firstDueKey: string | null;
    }
) {
    const same =
        seed !== undefined &&
        seed.accountId === form.accountId &&
        seed.count === form.count &&
        seed.every === form.every &&
        seed.price === form.price &&
        seed.upfront === form.upfront &&
        form.each === null &&
        form.firstDueKey === dayKey(seed.firstDue);
    return same ? seed : null;
}

/** The custom count's text while it is being typed; empty means no value yet, not zero. */
function parseCount(text: string | null): number | null {
    if (text === null || text.trim() === "") {
        return null;
    }
    const value = Number(text);
    return Number.isFinite(value) ? Math.min(MAX_INSTALLMENT_COUNT, Math.max(1, Math.round(value))) : null;
}

function useCountField(initial: number) {
    const [count, setCount] = useState(initial);
    const [draft, setDraft] = useState<string | null>(null);
    const value = parseCount(draft) ?? count;
    const commit = () => {
        if (draft !== null) {
            setCount(value);
            setDraft(null);
        }
    };
    const preset = (next: number) => {
        setCount(next);
        setDraft(null);
    };
    return { commit, draft, preset, setDraft, value };
}

/** Records a purchase on a card or an installment app. The upfront is paid from outside: no other account moves. */
export function PurchaseForm({
    accountId,
    draft,
    onClose,
    onSwitch,
    seed,
}: {
    accountId?: string;
    draft?: PurchaseValues;
    onClose: () => void;
    onSwitch: (flow: AccountFlow) => void;
    seed?: PurchaseSeed;
}) {
    const { ledger } = useDashboard();
    const { flows, purchase } = useIntlayer("dashboard-accounts");
    const { fee } = useIntlayer("dashboard-installments");
    const committer = useLedgerCommitter();
    const { reopen } = useAccountFlows();
    const locked = useProLocked();
    const live = ledger.books.accounts
        .filter((row) => row.deletedAt === null)
        .map((row) => ({ kind: row.kind ?? "asset", name: row.name }));
    const caps = fullAccountCaps(live, locked);
    const usage = freeLimitUsage(live);
    const id = useId();
    const priceId = useId();
    const cards = openAccounts(ledger.books).filter((row) => row.kind === "liability");
    const [start] = useState(
        () => draft ?? startFields(seed, seed?.accountId ?? accountId ?? cards[0]?.localId ?? null)
    );
    const [name, setName] = useState(start.name);
    const [categoryId, setCategoryId] = useState(start.categoryId);
    const [totalAmount, setTotalAmount] = useState(start.total);
    const [picked, setPicked] = useState(start.picked);
    const [upfrontAmount, setUpfrontAmount] = useState(start.upfront);
    const countField = useCountField(start.count);
    const [other, setOther] = useState(!PRESET_COUNTS.some((value) => value === start.count));
    const [eachAmount, setEachAmount] = useState(start.each);
    const [every, setEvery] = useState(start.every);
    const [firstDueKey, setFirstDueKey] = useState(start.firstDueKey);
    const [attempted, setAttempted] = useState(false);
    const [appBlocked, setAppBlocked] = useState(false);
    const priceDraft = useAmountDraft();
    const upfrontDraft = useAmountDraft();
    const eachDraft = useAmountDraft();
    const pending = anyPendingDraft(priceDraft, upfrontDraft, eachDraft);

    const everyLabels: Record<EveryOption, string> = {
        days14: purchase.everyDays14.value,
        days15: purchase.everyDays15.value,
        fifteenthAndLast: purchase.everyFifteenthAndLast.value,
        firstAndSixteenth: purchase.everyFirstAndSixteenth.value,
        monthly: purchase.everyMonthly.value,
        weekly: purchase.everyWeekly.value,
    };
    const account = cards.find((row) => row.localId === picked) ?? null;
    const currency = account?.currency ?? ledger.currency;
    // Every figure follows the card's currency, so a new card restates all three at its precision.
    useOnChange([currency], () => {
        const restated = (value: number | null) => (value === null ? null : roundMoney(value, decimalsFor(currency)));
        const restatedEach = (value: number | null | undefined) => (value === undefined ? undefined : restated(value));
        setTotalAmount((last) => restated(last));
        setUpfrontAmount((last) => restated(last));
        setEachAmount((last) => restatedEach(last));
    });
    const price = totalAmount ?? 0;
    const upfront = upfrontAmount ?? 0;
    const each = eachAmount ?? null;
    const scanned = stillScanned(seed, {
        accountId: picked,
        count: countField.value,
        each,
        every,
        firstDueKey,
        price,
        upfront,
    });
    const plan = planPurchase({
        count: countField.value,
        currency,
        each,
        edits: scanned?.edits,
        every,
        firstDue: firstDueKey === null ? null : fromKey(firstDueKey),
        now: new Date(ledger.now),
        paidBefore: scanned?.paidBefore ?? null,
        price,
        purchaseDay: scanned?.purchaseDay ?? null,
        upfront,
    });
    const blocked = plan.over > 0 || plan.upfrontTooHigh;
    const eachInvalid = eachInvalidOf(plan, pending);
    const nameMissing = name.trim() === "";

    const addApp = (app: InstallmentApp) => {
        if (caps.installmentApps) {
            setAppBlocked(true);
            return;
        }
        setAppBlocked(false);
        const row = createdAccount(
            ledger.books,
            {
                creditLimit: null,
                currency: app.currency,
                customColor: null,
                emoji: null,
                icon: null,
                imageColor: null,
                imageKey: logoIdentity(app.domain).imageKey,
                kind: "liability",
                name: app.label,
                paymentDay: null,
                statementDay: null,
            },
            0,
            crypto.randomUUID(),
            Date.now()
        );
        setPicked(row.localId);
        void committer.commit([row], { failed: flows.saveFailed.value }).then((saved) => {
            if (!saved) {
                setPicked((now) => (now === row.localId ? null : now));
            }
        });
    };

    const createCard = () => {
        if (caps.accounts) {
            openPaywall("accounts");
            return;
        }
        onSwitch({ kind: "create", type: "card" });
    };

    const save = () => {
        countField.commit();
        setAttempted(true);
        if (nameMissing || !account || !plan.schedule || blocked) {
            return;
        }
        const rows = purchaseRows(ledger, {
            accountId: account.localId,
            categoryId,
            currency,
            name: name.trim(),
            paidBefore: plan.paidBefore,
            price,
            purchasedOn: plan.purchasedOn,
            schedule: plan.schedule,
        });
        const fees = scanned
            ? seededFees(ledger, rows, {
                  categoryId,
                  currency,
                  fees: scanned.fees,
                  note: fee.note({ order: name.trim() }).value,
                  paidBefore: plan.paidBefore,
              })
            : [];
        void committer.commit([...rows, ...fees], { failed: purchase.saveFailed.value }).then((saved) => {
            if (!saved) {
                reopen({
                    accountId,
                    draft: {
                        categoryId,
                        count: countField.value,
                        each: eachAmount,
                        every,
                        firstDueKey,
                        name,
                        picked,
                        total: totalAmount,
                        upfront: upfrontAmount,
                    },
                    kind: "purchase",
                    seed,
                });
            }
        });
        onClose();
    };

    return (
        <FlowDialog label={purchase.title}>
            <Dialog.Body>
                <form
                    className="flex flex-col gap-3.5"
                    id={id}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        save();
                    }}
                >
                    <div className="grid grid-cols-2 gap-3">
                        <Field invalid={attempted && nameMissing}>
                            <Field.Label>{purchase.for}</Field.Label>
                            <Input
                                onChange={(event) => setName(event.target.value)}
                                placeholder={purchase.forPlaceholder.value}
                                ref={focusNode}
                                value={name}
                            />
                            {attempted && nameMissing ? <Field.Error match>{purchase.nameRequired}</Field.Error> : null}
                        </Field>
                        <CategoryField onPick={setCategoryId} value={categoryId} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <AccountField
                            error={attempted && !account}
                            onAdd={addApp}
                            onOther={createCard}
                            onPick={(next) => {
                                setPicked(next);
                                setAppBlocked(false);
                            }}
                            value={picked}
                        />
                        <Field>
                            <Field.Label>{purchase.count}</Field.Label>
                            <div className="flex flex-wrap gap-1.5">
                                {PRESET_COUNTS.map((value) => (
                                    <Chip
                                        className={CHIP}
                                        key={value}
                                        onClick={() => {
                                            countField.preset(value);
                                            setOther(false);
                                        }}
                                        pressed={!other && countField.value === value}
                                    >
                                        {value}
                                    </Chip>
                                ))}
                                <Chip className={CHIP} onClick={() => setOther(true)} pressed={other}>
                                    {purchase.other}
                                </Chip>
                            </div>
                            {other ? (
                                <Input
                                    aria-label={purchase.count.value}
                                    max={MAX_INSTALLMENT_COUNT}
                                    min={1}
                                    onBlur={countField.commit}
                                    onChange={(event) => countField.setDraft(event.target.value)}
                                    type="number"
                                    value={countField.draft ?? String(countField.value)}
                                />
                            ) : null}
                        </Field>
                    </div>
                    <Field invalid={attempted && price <= 0}>
                        <MoneyField
                            className={attempted && price <= 0 ? "border-destructive max-w-none" : "max-w-none"}
                            codes={[currency]}
                            describedBy={attempted && price <= 0 ? priceId : undefined}
                            invalid={attempted && price <= 0}
                            label={purchase.total}
                            onDraft={priceDraft.report}
                            onValueChange={(next) => setTotalAmount(next.amount)}
                            value={{ amount: totalAmount, code: currency }}
                        />
                        {attempted && price <= 0 ? (
                            <Field.Error id={priceId} match role="alert">
                                {purchase.totalRequired}
                            </Field.Error>
                        ) : null}
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                        <MoneyField
                            className="max-w-none"
                            codes={[currency]}
                            label={purchase.upfront}
                            onDraft={upfrontDraft.report}
                            onValueChange={(next) => setUpfrontAmount(next.amount)}
                            value={{ amount: upfrontAmount, code: currency }}
                        />
                        <Field invalid={eachInvalid} onBlur={() => eachAmount === null && setEachAmount(undefined)}>
                            <MoneyField
                                className={eachInvalid ? "border-destructive max-w-none" : "max-w-none"}
                                codes={[currency]}
                                invalid={eachInvalid}
                                label={purchase.each}
                                onDraft={eachDraft.report}
                                onValueChange={(next) =>
                                    setEachAmount(next.amount === plan.split ? undefined : next.amount)
                                }
                                value={{ amount: eachAmount === undefined ? plan.split : eachAmount, code: currency }}
                            />
                        </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <ChoiceField
                            label={purchase.every}
                            onPick={setEvery}
                            options={EVERY_ORDER.map((value) => ({ label: everyLabels[value], value }))}
                            value={every}
                        />
                        <Field>
                            <Field.Label>{purchase.firstDue}</Field.Label>
                            <DayField
                                day={dayKey(plan.firstDue)}
                                label={purchase.firstDue.value}
                                onDay={setFirstDueKey}
                                trailing
                            />
                        </Field>
                    </div>
                    {pending ? null : <Summary currency={currency} plan={plan} />}
                </form>
                {appBlocked ? (
                    <CapStatus
                        count={usage.installmentApps}
                        onGetPro={() => {
                            onClose();
                            openPaywall("installment_apps");
                        }}
                        trigger="installment_apps"
                    />
                ) : null}
            </Dialog.Body>
            <Dialog.Footer>
                {blocked ? null : (
                    <Button
                        className="min-w-max!"
                        onClick={() => onSwitch({ accountId: picked ?? undefined, kind: "scan" })}
                        variant="secondary"
                    >
                        <Glyph icon={ImageAdd01Icon} size={16} />
                        {purchase.importScreenshot}
                    </Button>
                )}
                <Button onClick={onClose} variant="secondary">
                    {flows.cancel}
                </Button>
                <Button
                    className={pending ? "opacity-50" : undefined}
                    disabled={blocked || plan.eachTooSmall}
                    form={id}
                    type="submit"
                >
                    {purchase.save}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}
