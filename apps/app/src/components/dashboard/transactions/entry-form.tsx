import { Combobox } from "@base-ui/react/combobox";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { PICKABLE_CURRENCY_CODES } from "@outlayr/money/catalog";
import { currencyDisplayFor, decimalsFor } from "@outlayr/money/currency";
import { accountLook } from "@outlayr/money/ledger-log";
import type { EntryRateType } from "@outlayr/money/rates";
import { RECURRING_TYPE } from "@outlayr/money/recurrence";
import { roundMoney } from "@outlayr/money/round";
import { useOnUnmount } from "@outlayr/shared/lifecycle";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Tabs } from "panelui-web/tabs";
import { useId, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { useIntlayer } from "react-intlayer";

import { FlowDialog, QUIET_ROW } from "@/components/dashboard/accounts/fields";
import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import type { AccountFlow } from "@/components/dashboard/accounts/flows";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { AccountTile, LookTile, MerchantTile } from "@/components/ledger/tiles";
import { DateTimeField } from "@/components/ui/date-time-field";
import { ExchangeField } from "@/components/ui/exchange-field";
import { Pick, SUB_OPTION } from "@/components/ui/pick";
import type { PickOption } from "@/components/ui/pick";
import { Textarea } from "@/components/ui/textarea";
import { parseAmount } from "@/lib/account-writes";
import { openAccounts } from "@/lib/dashboard-series-ledger";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import {
    baseOf,
    blankValues,
    createdEntry,
    draftOf,
    editedEntry,
    entryProblem,
    entryRateTypes,
    isPlanPurchase,
    logAgainValues,
    parseFee,
    previewUsd,
    wallText,
} from "@/lib/entry-writes";
import type { Doc, EntryBase, EntryProblem, EntryValues } from "@/lib/entry-writes";
import { useNumberLocale } from "@/lib/exchange-locale";
import { quoteDirection, RATE_DECIMALS } from "@/lib/exchange-quote";
import { track } from "@/lib/launch-analytics";
import { money, wallTimeExists } from "@/lib/ledger";
import { recordBooks } from "@/lib/ledger-db";
import { splitProblem } from "@/lib/record-writes";
import { newLink } from "@/lib/rule-writes";
import { currencyPerUsd, newTransferValues, transferAccounts } from "@/lib/transfer-create";
import { cn } from "@/lib/utils";

import { useCategoryName } from "../home/format";
import { useIncomingRules } from "../rules/incoming";
import { DraftReceipt, FilesLabel, ScanCard } from "./receipt-card";

const REPEATS = [
    RECURRING_TYPE.none,
    RECURRING_TYPE.daily,
    RECURRING_TYPE.weekly,
    RECURRING_TYPE.monthly,
    RECURRING_TYPE.yearly,
] as const;

const POPUP = "app-shell z-60";
const NO_ACCOUNT = "none";
export const QUIET_INPUT = "border-transparent! bg-transparent! text-right shadow-none! focus-visible:border-ring!";

export function Slot({
    children,
    error,
    label,
    quiet,
    wide = false,
}: {
    children: ReactNode;
    error?: ReactNode;
    label: ReactNode;
    quiet: boolean;
    wide?: boolean;
}) {
    const wideClass = wide ? "col-span-full" : undefined;
    return (
        <Field className={quiet ? QUIET_ROW : wideClass} invalid={Boolean(error)}>
            <Field.Label className={quiet ? "text-muted-foreground font-normal" : undefined}>{label}</Field.Label>
            {children}
            {error ? (
                <Field.Error className={quiet ? "col-span-full text-right" : undefined} match>
                    {error}
                </Field.Error>
            ) : null}
        </Field>
    );
}

export { Pick, SUB_OPTION } from "@/components/ui/pick";
export type { PickOption } from "@/components/ui/pick";

function SearchPick({
    disabled = false,
    invalid,
    onPick,
    options,
    placeholder,
    quiet,
    searchLabel,
    triggerRef,
    value,
}: {
    disabled?: boolean;
    invalid?: boolean;
    onPick: (value: string) => void;
    options: readonly PickOption[];
    placeholder?: string;
    quiet: boolean;
    searchLabel: string;
    triggerRef?: RefObject<HTMLButtonElement | null>;
    value: string | null;
}) {
    const { palette } = useIntlayer("dashboard-shell");
    const selected = options.find((option) => option.value === value) ?? null;
    const [query, setQuery] = useState("");
    const searching = query.trim() !== "";
    return (
        <Combobox.Root
            autoHighlight
            disabled={disabled}
            isItemEqualToValue={(item, choice) => item.value === choice.value}
            items={options}
            itemToStringLabel={(item) => item.label}
            itemToStringValue={(item) => item.value}
            onInputValueChange={setQuery}
            onValueChange={(next) => next !== null && onPick(next.value)}
            value={selected}
        >
            <Combobox.Trigger
                aria-invalid={invalid || undefined}
                ref={triggerRef}
                render={
                    <Button
                        className={
                            quiet
                                ? "text-muted-foreground data-popup-open:bg-accent data-popup-open:text-accent-foreground -me-2 ml-auto min-w-0 px-3 font-normal active:not-disabled:scale-100"
                                : "data-popup-open:border-ring w-full min-w-0 justify-start font-normal"
                        }
                        variant={quiet ? "ghost" : "outline"}
                    />
                }
            >
                {selected?.icon}
                <span
                    className="data-placeholder:text-muted-foreground/80 truncate"
                    data-placeholder={selected === null || value === NO_ACCOUNT ? "" : undefined}
                >
                    <Combobox.Value placeholder={placeholder} />
                </span>
                <HugeiconsIcon className="text-muted-foreground ms-auto shrink-0" icon={ArrowDown01Icon} size={16} />
            </Combobox.Trigger>
            <Combobox.Portal>
                <Combobox.Positioner align={quiet ? "end" : "start"} className={POPUP} sideOffset={6}>
                    <Combobox.Popup className="ph-no-capture bg-popover text-popover-foreground rounded-app-lg flex max-h-(--available-height) w-[max(var(--anchor-width),14rem)] max-w-(--available-width) flex-col border p-1 shadow-(--shadow-app-popover) outline-none">
                        <div className="border-input rounded-app-sm focus-within:border-ring flex shrink-0 items-center gap-2 border px-2">
                            <HugeiconsIcon className="text-muted-foreground shrink-0" icon={Search01Icon} size={15} />
                            <Combobox.Input
                                aria-label={searchLabel}
                                aria-labelledby={undefined}
                                className="placeholder:text-muted-foreground text-app-label h-8 min-w-0 flex-1 outline-none pointer-coarse:text-base"
                                placeholder={searchLabel}
                            />
                        </div>
                        <Combobox.Empty className="text-muted-foreground text-app-label not-empty:px-2 not-empty:py-2">
                            {palette.noMatches}
                        </Combobox.Empty>
                        <Combobox.List className="mt-1 max-h-64 min-h-0 overflow-y-auto overscroll-contain">
                            {(option: PickOption) => (
                                <Combobox.Item
                                    className={cn(
                                        "data-highlighted:bg-accent data-highlighted:text-accent-foreground rounded-app-sm text-app-body flex min-h-8 cursor-default items-center gap-2 px-2 outline-none select-none",
                                        option.parent && !searching && SUB_OPTION
                                    )}
                                    key={option.value}
                                    value={option}
                                >
                                    {option.icon}
                                    <span className="min-w-0 truncate">{option.label}</span>
                                    {searching && option.parent ? (
                                        <span className="text-muted-foreground max-w-[45%] shrink-0 truncate">
                                            {option.parent}
                                        </span>
                                    ) : null}
                                    <Combobox.ItemIndicator className="text-app-tint ms-auto flex shrink-0">
                                        <HugeiconsIcon icon={Tick02Icon} size={16} />
                                    </Combobox.ItemIndicator>
                                </Combobox.Item>
                            )}
                        </Combobox.List>
                    </Combobox.Popup>
                </Combobox.Positioner>
            </Combobox.Portal>
        </Combobox.Root>
    );
}

/** The day and time of an entry, through the shared date and time fields. */
export function DateRow({
    onChange,
    onDayInvalid,
    onInvalid,
    quiet,
    text,
}: {
    onChange: (text: string) => void;
    onDayInvalid?: (invalid: boolean) => void;
    onInvalid?: (invalid: boolean) => void;
    quiet: boolean;
    text: string;
}) {
    return (
        <DateTimeField
            onDayInvalid={onDayInvalid}
            onInvalid={onInvalid}
            onValue={onChange}
            quiet={quiet}
            value={text}
        />
    );
}

/** What a repeat setting reads as. */
export function useRepeatNames() {
    const { form } = useIntlayer("dashboard-transactions");
    return {
        [RECURRING_TYPE.daily]: form.repeatDaily.value,
        [RECURRING_TYPE.monthly]: form.repeatMonthly.value,
        [RECURRING_TYPE.none]: form.repeatNone.value,
        [RECURRING_TYPE.weekly]: form.repeatWeekly.value,
        [RECURRING_TYPE.yearly]: form.repeatYearly.value,
    };
}

/** Parents, each with its children under it. */
export function useCategoryOptions(
    ledger: Ledger,
    income: boolean,
    iconFor?: (category: Ledger["books"]["categories"][number]) => ReactNode
): PickOption[] {
    const categoryName = useCategoryName();
    const live = ledger.books.categories
        .filter((row) => row.deletedAt === null && row.income === income)
        .toSorted((left, right) => left.sortOrder - right.sortOrder);
    const option = (row: (typeof live)[number]): PickOption => ({
        icon: iconFor ? (
            iconFor(row)
        ) : (
            <i className="size-2 flex-none rounded-full" style={{ backgroundColor: row.color ?? undefined }} />
        ),
        label: categoryName({ id: row.localId, name: row.name ?? "" }),
        value: row.localId,
    });
    return live
        .filter((row) => row.parentId === null)
        .flatMap((parent) => {
            const head = option(parent);
            return [
                head,
                ...live
                    .filter((row) => row.parentId === parent.localId)
                    .map((row) => ({ ...option(row), parent: head.label })),
            ];
        });
}

/**
 * The fields the Add dialog and the edit drawer share. `onChange` carries a typed change and `onPick` a choice,
 * which a drawer saves at once while it waits for the blur on text.
 */
function feeOfRate({ amountText, currency }: EntryValues, rate: number) {
    const decimals = decimalsFor(currency);
    return roundMoney(parseAmount(amountText, decimals) * rate, decimals);
}

export const focusAmount = (node: HTMLDivElement | null) => {
    node?.querySelector("input")?.focus();
};

function EntryExchange({
    accountDisabled = false,
    accountTrigger,
    accounts,
    amountKey,
    autoFocus,
    base,
    codes,
    onChange,
    onPick,
    onPickCurrency,
    problem,
    values,
}: {
    accountDisabled?: boolean;
    accountTrigger?: RefObject<HTMLButtonElement | null>;
    accounts: readonly Ledger["books"]["accounts"][number][];
    amountKey?: number;
    autoFocus: boolean;
    base?: EntryBase | null;
    codes: readonly string[];
    onChange: (patch: Partial<EntryValues>) => void;
    onPick: (patch: Partial<EntryValues>) => void;
    onPickCurrency: (currency: string) => void;
    problem: EntryProblem | null;
    values: EntryValues;
}) {
    const { ledger } = useDashboard();
    const { form } = useIntlayer("dashboard-transactions");
    const account = accounts.find((row) => row.localId === values.accountId);
    const toCurrency = account?.currency ?? values.currency;
    const crossed = values.currency !== toCurrency;
    const amount =
        values.amountText.trim() === "" ? null : parseAmount(values.amountText, decimalsFor(values.currency));
    const sourceType = values.rateType === "eur_reference" ? "eur_reference" : "official";
    const officialFrom = currencyPerUsd(ledger, values.currency, values.dateText);
    const sourcePerUsd = currencyPerUsd(ledger, values.currency, values.dateText, sourceType);
    const toPerUsd = currencyPerUsd(ledger, toCurrency, values.dateText);
    const officialPair = officialFrom !== null && toPerUsd !== null ? toPerUsd / officialFrom : null;
    const sourcePair = sourcePerUsd !== null && toPerUsd !== null ? toPerUsd / sourcePerUsd : null;
    const customFrom = values.rateType === "custom" ? parseAmount(values.rateText, RATE_DECIMALS, false) : null;
    const customPair = customFrom !== null && customFrom > 0 && toPerUsd !== null ? toPerUsd / customFrom : null;
    // The writer keeps a frozen USD, so the tape previews that same value instead of today's lookup.
    const frozen = previewUsd(ledger, values, base ?? null);
    const converted =
        frozen === null || toPerUsd === null ? null : roundMoney(frozen * toPerUsd, decimalsFor(toCurrency));
    let preview = amount;
    if (crossed) {
        preview = amount === null ? null : converted;
    }
    const rateTypes = entryRateTypes(values.currency);
    const rateNames: Record<EntryRateType, string> = {
        custom: form.rateCustom.value,
        eur_reference: "EUR (BCV)",
        official: values.currency === "VES" ? "USD (BCV)" : form.rateOfficial.value,
    };
    const currencyOptions = codes.map((code) => ({ label: currencyDisplayFor(code).name, value: code }));
    const accountOptions = [
        { label: form.none.value, value: NO_ACCOUNT },
        ...accounts.map((row) => ({
            icon: <AccountTile account={accountLook(row)} size="sm" />,
            label: row.name,
            value: row.localId,
        })),
    ];
    const pickAccount = (id: string) => {
        const accountId = id === NO_ACCOUNT ? null : id;
        const picked = accounts.find((row) => row.localId === accountId);
        onPick(
            !values.currencyByHand && picked
                ? { accountId, currency: picked.currency, rateType: "official" }
                : { accountId }
        );
    };
    const pickRateType = (next: string) => {
        const rateType = rateTypes.find((type) => type === next);
        if (rateType) {
            onPick({ rateType });
        }
    };
    let generalError: ReactNode = null;
    if (problem === "amount") {
        generalError = form.amountRequired;
    }
    if (problem === "split") {
        generalError = form.splitOff;
    }
    let rateError: ReactNode = null;
    if (problem === "rate") {
        rateError = form.rateRequired;
    }
    if (problem === "rateMissing") {
        rateError = form.rateMissing;
    }
    return (
        <div className="min-w-0">
            <ExchangeField
                key={amountKey}
                amount={{
                    autoFocus,
                    code: values.currency,
                    invalid: problem === "amount" || problem === "split",
                    label: form.price.value,
                    onChange: (text) => onChange({ amountText: text }),
                    text: values.amountText,
                }}
                error={generalError}
                from={{
                    label: form.price.value,
                    onPick: onPickCurrency,
                    options: currencyOptions,
                    value: values.currency,
                }}
                rate={
                    crossed
                        ? {
                              direction: quoteDirection(officialFrom, toPerUsd),
                              edited: values.rateType === "custom",
                              officialAmount: amount !== null && officialPair !== null ? amount * officialPair : null,
                              officialPair,
                              officialSource: "BCV",
                              onPickSource: pickRateType,
                              onRate: (next) => {
                                  if (!(next > 0) || toPerUsd === null) {
                                      return;
                                  }
                                  onChange({
                                      rateText: String(roundMoney(toPerUsd / next, RATE_DECIMALS)),
                                      rateType: "custom",
                                  });
                              },
                              onReset: () => onPick({ rateText: "", rateType: "official" }),
                              pair: values.rateType === "custom" ? customPair : sourcePair,
                              readOnly: values.currency === "USD",
                              sourceCode: values.currency,
                              sourceLabel: form.rate.value,
                              sourceOptions: rateTypes.map((type) => ({ label: rateNames[type], value: type })),
                              sourceValue: values.rateType,
                              targetCode: toCurrency,
                              error: rateError,
                          }
                        : null
                }
                result={{ code: toCurrency, label: form.chargedTo.value, muted: !crossed, value: preview }}
                to={{
                    disabled: accountDisabled,
                    label: form.chargedTo.value,
                    onPick: pickAccount,
                    options: accountOptions,
                    triggerRef: accountTrigger,
                    value: values.accountId ?? NO_ACCOUNT,
                }}
            />
            {!crossed && values.currency !== "USD" ? (
                <div className="mt-1 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-3">
                        <Pick
                            align="start"
                            onPick={pickRateType}
                            options={rateTypes.map((type) => ({ label: rateNames[type], value: type }))}
                            quiet
                            value={values.rateType}
                        />
                        {values.rateType === "custom" ? (
                            <Input
                                aria-label={form.ratePerUsd.value}
                                className="w-24 font-mono tabular-nums"
                                inputMode="decimal"
                                onChange={(event) => onChange({ rateText: event.target.value })}
                                value={values.rateText}
                            />
                        ) : null}
                    </div>
                    {rateError ? (
                        <span className="text-destructive text-app-label text-right" role="alert">
                            {rateError}
                        </span>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

export function NoteSlot({
    onChange,
    quiet,
    text,
}: {
    onChange: (text: string) => void;
    quiet: boolean;
    text: string;
}) {
    const { form } = useIntlayer("dashboard-transactions");
    return (
        <Slot label={form.note} quiet={quiet} wide>
            <Textarea
                className={quiet ? "text-muted-foreground focus:text-foreground min-h-0! py-0! text-right" : undefined}
                minRows={quiet ? 1 : 2}
                onChange={(event) => onChange(event.target.value)}
                placeholder={quiet ? form.noteAdd.value : undefined}
                value={text}
                variant={quiet ? "ghost" : "default"}
            />
        </Slot>
    );
}

function EntryTile({ imageUrl, name, onEdit }: { imageUrl?: string; name: string; onEdit?: () => void }) {
    const merchant = useIntlayer("dashboard-merchant");
    const tile = <MerchantTile imageUrl={imageUrl} name={name} size="xl" />;
    if (!onEdit) {
        return tile;
    }
    return (
        <button
            aria-label={merchant.edit.value}
            className="focus-visible:ring-ring/30 shrink-0 rounded-xl outline-none focus-visible:ring-3"
            onClick={onEdit}
            title={merchant.edit.value}
            type="button"
        >
            {tile}
        </button>
    );
}

const KINDS = ["expense", "income", "transfer"] as const;
type EntryKind = (typeof KINDS)[number];

/** Expense or income, plus Transfer where picking it can swap in the transfer form. */
export function KindTabs({
    disabled = false,
    onPick,
    transfer,
    value,
    wide,
}: {
    disabled?: boolean;
    onPick: (kind: EntryKind) => void;
    transfer: boolean;
    value: EntryKind;
    wide: boolean;
}) {
    const { kind } = useIntlayer("dashboard-transactions");
    return (
        <Tabs
            onValueChange={(next) => {
                const picked = KINDS.find((each) => each === next);
                if (picked) {
                    onPick(picked);
                }
            }}
            value={value}
        >
            <Tabs.List className={wide ? "w-full [&>*]:flex-1" : undefined}>
                <Tabs.Trigger disabled={disabled} value="expense">
                    {kind.expense}
                </Tabs.Trigger>
                <Tabs.Trigger disabled={disabled} value="income">
                    {kind.income}
                </Tabs.Trigger>
                {transfer ? <Tabs.Trigger value="transfer">{kind.transfer}</Tabs.Trigger> : null}
            </Tabs.List>
        </Tabs>
    );
}

function EntryFields({
    accountTrigger,
    amountKey,
    autoAmountFocus = true,
    base,
    categoryTrigger,
    imageUrl,
    layout,
    onChange,
    onCreateAccount,
    onDateInvalid,
    onTimeInvalid,
    onEditMerchant,
    onPick,
    onTransfer,
    planPurchase = false,
    problem,
    values,
}: {
    accountTrigger?: RefObject<HTMLButtonElement | null>;
    amountKey?: number;
    autoAmountFocus?: boolean;
    base?: EntryBase | null;
    categoryTrigger?: RefObject<HTMLButtonElement | null>;
    imageUrl?: string;
    layout: "dialog" | "drawer";
    onChange: (patch: Partial<EntryValues>) => void;
    onCreateAccount?: () => void;
    onDateInvalid?: (invalid: boolean) => void;
    onTimeInvalid?: (invalid: boolean) => void;
    onEditMerchant?: () => void;
    onPick: (patch: Partial<EntryValues>) => void;
    onTransfer?: () => void;
    /** A plan's purchase stays the expense, account and currency its plan was priced from. */
    planPurchase?: boolean;
    problem: EntryProblem | null;
    values: EntryValues;
}) {
    const { ledger, overview } = useDashboard();
    const numberLocale = useNumberLocale();
    const { form } = useIntlayer("dashboard-transactions");
    const { filters } = useIntlayer("dashboard");
    const quiet = layout === "drawer";
    const accounts = openAccounts(ledger.books);
    const inUse = useMemo(
        () => [...new Set([ledger.currency, ...overview.balances.accounts.map((row) => row.currency)])],
        [ledger.currency, overview.balances.accounts]
    );
    const categoryOptions = useCategoryOptions(ledger, values.income, (row) => <LookTile look={row} size="sm" />);
    const category = ledger.books.categories.find((row) => row.localId === values.categoryId);
    const account = ledger.books.accounts.find((row) => row.localId === values.accountId);
    const flip = (income: boolean) =>
        onPick({ categoryId: category?.income === income ? values.categoryId : null, income });
    const repeatNames = useRepeatNames();
    const kinds = (
        <KindTabs
            disabled={planPurchase}
            onPick={(next) => (next === "transfer" ? onTransfer?.() : flip(next === "income"))}
            transfer={onTransfer !== undefined}
            value={values.income ? "income" : "expense"}
            wide={!quiet}
        />
    );
    const pickCurrency = (currency: string) => {
        if (currency !== values.currency) {
            onPick({
                amountText:
                    values.amountText.trim() === ""
                        ? ""
                        : money(parseAmount(values.amountText, decimalsFor(values.currency)), currency),
                currency,
                currencyByHand: true,
                rateType: "official",
            });
        }
    };
    const amount = (
        <EntryExchange
            accountDisabled={planPurchase}
            accountTrigger={accountTrigger}
            accounts={[...accounts, ...(account && !accounts.includes(account) ? [account] : [])]}
            amountKey={amountKey}
            autoFocus={autoAmountFocus}
            base={base}
            codes={
                planPurchase
                    ? [values.currency]
                    : [...inUse, ...PICKABLE_CURRENCY_CODES.filter((code) => !inUse.includes(code))]
            }
            onChange={onChange}
            onPick={onPick}
            onPickCurrency={pickCurrency}
            problem={problem}
            values={values}
        />
    );
    const feeRate = parseFee(values.feeText, values.currency)?.rate;
    const feeShown =
        feeRate == null ? null : money(feeOfRate(values, feeRate), values.currency, "auto", true, numberLocale);
    const name = <Input onChange={(event) => onChange({ note: event.target.value })} value={values.note} />;
    let dateError: ReactNode = null;
    if (problem === "date") {
        dateError = form.dateRequired;
    }
    if (problem === "time") {
        dateError = form.timeRequired;
    }
    return (
        <>
            {quiet ? (
                <div className="flex flex-col gap-3 pb-3">
                    <Field className="flex-row! items-center gap-3">
                        <EntryTile
                            imageUrl={imageUrl}
                            name={values.note || (category?.name ?? "")}
                            onEdit={onEditMerchant}
                        />
                        <Field.Label className="sr-only">{form.name}</Field.Label>
                        <div className="min-w-0 flex-1">{name}</div>
                    </Field>
                    {kinds}
                    {amount}
                </div>
            ) : (
                <div className="flex flex-col gap-4 pb-4">
                    {kinds}
                    {amount}
                </div>
            )}
            <div className={quiet ? undefined : "grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2"}>
                {quiet ? null : (
                    <Slot label={form.name} quiet={quiet}>
                        {name}
                    </Slot>
                )}
                <Slot error={problem === "category" ? form.categoryRequired : null} label={form.category} quiet={quiet}>
                    <SearchPick
                        invalid={problem === "category"}
                        onPick={(categoryId) => onPick({ categoryId })}
                        options={categoryOptions}
                        placeholder={form.none.value}
                        quiet={quiet}
                        searchLabel={filters.searchCategories.value}
                        triggerRef={categoryTrigger}
                        value={values.categoryId}
                    />
                </Slot>
                {accounts.length === 0 && onCreateAccount ? (
                    <p className="border-border text-app-label text-muted-foreground rounded-app-md col-span-full flex items-center gap-3 border px-3 py-2.5">
                        <span className="min-w-0 flex-1">{form.noAccountLine}</span>
                        <Button
                            className="text-app-tint shrink-0"
                            onClick={onCreateAccount}
                            size="sm"
                            type="button"
                            variant="link"
                        >
                            {form.createAccount}
                        </Button>
                    </p>
                ) : null}
                <Slot error={dateError} label={form.date} quiet={quiet}>
                    <DateRow
                        onChange={(dateText) => (quiet ? onPick({ dateText }) : onChange({ dateText }))}
                        onDayInvalid={onDateInvalid}
                        onInvalid={onTimeInvalid}
                        quiet={quiet}
                        text={values.dateText}
                    />
                </Slot>
                {values.income || values.accountId === null ? null : (
                    <Slot label={form.fee} quiet={quiet}>
                        <div className="flex min-w-0 items-center justify-end">
                            {quiet && feeShown ? (
                                <span className="font-mono font-medium tabular-nums">+{feeShown}</span>
                            ) : null}
                            <Input
                                className={`font-mono tabular-nums ${quiet ? `${QUIET_INPUT} text-muted-foreground w-14 px-1.5!` : ""}`}
                                inputMode="decimal"
                                onChange={(event) => onChange({ feeText: event.target.value })}
                                placeholder={form.feePlaceholder.value}
                                value={values.feeText}
                            />
                            {quiet && values.feeText.trim() !== "" ? (
                                <Button
                                    aria-label={form.removeFee.value}
                                    className="text-muted-foreground"
                                    onClick={() => onPick({ feeText: "" })}
                                    size="icon-sm"
                                    type="button"
                                    variant="ghost"
                                >
                                    <HugeiconsIcon icon={Cancel01Icon} size={15} />
                                </Button>
                            ) : null}
                        </div>
                    </Slot>
                )}
                <Slot label={form.repeat} quiet={quiet}>
                    <Pick
                        onPick={(next) => {
                            const recurringType = REPEATS.find((type) => String(type) === next);
                            if (recurringType !== undefined) {
                                onPick({ recurringType });
                            }
                        }}
                        options={REPEATS.map((type) => ({ label: repeatNames[type], value: String(type) }))}
                        quiet={quiet}
                        value={String(values.recurringType)}
                    />
                </Slot>
                <NoteSlot onChange={(details) => onChange({ details })} quiet={quiet} text={values.details} />
            </div>
        </>
    );
}

export const merchantOf = (ledger: Ledger, values: EntryValues) =>
    values.note.trim() || (ledger.books.categories.find((row) => row.localId === values.categoryId)?.name ?? "");

const ruleInput = (values: EntryValues) => ({
    amount: parseAmount(values.amountText, decimalsFor(values.currency)),
    details: values.details,
    income: values.income,
    note: values.note,
});

/** Saves a new entry the way Add entry does, rules included, and answers with the problem that stopped it. */
export function useAddEntry(source: "form" | "voice" = "form") {
    const { ledger } = useDashboard();
    const committer = useLedgerCommitter();
    const rules = useIncomingRules();
    const { form } = useIntlayer("dashboard-transactions");
    return (values: EntryValues, receipt?: string): EntryProblem | null => {
        if (values.dateText !== "" && !wallTimeExists(values.dateText, ledger.offsetAt)) {
            return "time";
        }
        const at = Date.now();
        const current = committer.current();
        const ruled = rules(ruleInput(values));
        const filled =
            values.categoryId === null && ruled.categoryId !== null
                ? { ...values, categoryId: ruled.categoryId }
                : values;
        const draft = {
            ...draftOf(current, filled, null, form.feeNote({ merchant: merchantOf(ledger, filled) }).value),
            receipt,
        };
        // The default minute keeps its seconds, so entries added back to back stay in the order they were typed.
        const dated = values.dateText === wallText(at, ledger) ? { ...draft, date: at } : draft;
        const found = entryProblem(current, dated, null, at);
        if (found !== null) {
            return found;
        }
        const id = crypto.randomUUID();
        const links = ruled.tagIds.map((tagId) => newLink(id, tagId, at));
        void committer
            .commit([...createdEntry(current, id, dated, at), ...links], {
                failed: form.saveFailed.value,
                saved: form.added.value,
            })
            .then((saved) => {
                if (saved) {
                    track({
                        event: "transaction_saved",
                        properties: { mode: "create", source, transaction_type: values.income ? "income" : "expense" },
                    });
                }
            });
        return null;
    };
}

/** Add entry. It closes at once: the row shows from the local copy, and a push that fails says so in a toast. */
export function EntryDialog({
    flow,
    onClose,
    onSwitch,
}: {
    flow: Extract<AccountFlow, { kind: "entry" }>;
    onClose: () => void;
    onSwitch: (flow: AccountFlow) => void;
}) {
    const { ledger } = useDashboard();
    const { add } = useIntlayer("dashboard");
    const { flows } = useIntlayer("dashboard-accounts");
    const { form } = useIntlayer("dashboard-transactions");
    const [values, setValues] = useState(() => {
        if (flow.scanned) {
            return flow.scanned.values;
        }
        if (flow.seed) {
            return flow.seed;
        }
        const source = ledger.books.transactions.find((row) => row.localId === flow.from);
        return source
            ? logAgainValues(ledger, source, Date.now())
            : {
                  ...blankValues(ledger, flow.accountId ?? null, Date.now()),
                  income: flow.income ?? false,
                  note: flow.note ?? "",
              };
    });
    const [scan, setScan] = useState(flow.scanned ?? null);
    const [problem, setProblem] = useState<EntryProblem | null>(null);
    const dateInvalid = useRef(false);
    const timeInvalid = useRef(false);
    const [round, setRound] = useState(0);
    const formId = useId();
    const addEntry = useAddEntry(flow.seed ? "voice" : "form");
    const ruled = useIncomingRules()(ruleInput(values));
    const filled =
        values.categoryId === null && ruled.categoryId !== null ? { ...values, categoryId: ruled.categoryId } : values;
    const change = (patch: Partial<EntryValues>) => {
        setValues((current) => ({ ...current, ...patch }));
        setProblem(null);
    };
    const submit = (another: boolean) => {
        if (dateInvalid.current) {
            setProblem("date");
            return;
        }
        if (timeInvalid.current) {
            setProblem("time");
            return;
        }
        const found = addEntry(values, scan?.receipt ? JSON.stringify(scan.receipt) : undefined);
        setProblem(found);
        if (found !== null) {
            return;
        }
        if (another) {
            change({ amountText: "", details: "", feeText: "", note: "" });
            setScan(null);
            setRound((count) => count + 1);
        } else {
            onClose();
        }
    };
    return (
        <FlowDialog label={add.entry}>
            <Dialog.Body>
                <form
                    id={formId}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
                        submit(submitter instanceof HTMLButtonElement && submitter.name === "addAnother");
                    }}
                >
                    <EntryFields
                        amountKey={round}
                        layout="dialog"
                        onChange={change}
                        onCreateAccount={() => onSwitch({ kind: "create", type: "bank" })}
                        onDateInvalid={(invalid) => {
                            dateInvalid.current = invalid;
                        }}
                        onTimeInvalid={(invalid) => {
                            timeInvalid.current = invalid;
                        }}
                        onPick={change}
                        onTransfer={() => {
                            const from = values.accountId ?? transferAccounts(ledger.books)[0]?.localId;
                            onSwitch({
                                kind: "transfer",
                                kinds: true,
                                // A plain transfer from the picked account, even a card, not the Pay card defaults.
                                seed:
                                    from === undefined ? undefined : newTransferValues(ledger, from, null, Date.now()),
                            });
                        }}
                        problem={problem}
                        values={filled}
                    />
                    <section className="mt-5 flex flex-col gap-2">
                        <FilesLabel />
                        {scan ? (
                            <DraftReceipt
                                currency={values.currency}
                                merchant={values.note.trim()}
                                onRemove={() => setScan(null)}
                                receipt={scan.receipt}
                            />
                        ) : (
                            <ScanCard
                                onScan={(file) =>
                                    onSwitch({ accountId: values.accountId ?? undefined, file, kind: "receipt" })
                                }
                            />
                        )}
                    </section>
                </form>
            </Dialog.Body>
            <Dialog.Footer>
                <Button onClick={onClose} variant="secondary">
                    {flows.cancel}
                </Button>
                <Button form={formId} type="submit">
                    {add.entry}
                </Button>
                {/* Enter must keep saving, so this stays after Save in the DOM and moves left in the flex row. */}
                <Button className="order-first" form={formId} name="addAnother" type="submit" variant="secondary">
                    {form.addAnother}
                </Button>
            </Dialog.Footer>
        </FlowDialog>
    );
}

/** The drawer's editor. There is no Save: a choice saves at once, typing on blur, and whatever is left on close. */
export function EntryEditor({
    accountTrigger,
    autoAmountFocus = true,
    categoryTrigger,
    children,
    doc,
    imageUrl,
    onDelete,
    onEditMerchant,
    onLogAgain,
    total,
}: {
    accountTrigger?: RefObject<HTMLButtonElement | null>;
    autoAmountFocus?: boolean;
    categoryTrigger?: RefObject<HTMLButtonElement | null>;
    children?: ReactNode;
    doc: Doc;
    imageUrl?: string;
    onDelete: () => void;
    onEditMerchant?: () => void;
    onLogAgain: () => void;
    total: ReactNode;
}) {
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const { bulk, form } = useIntlayer("dashboard-transactions");
    const [base] = useState<EntryBase>(() => baseOf(ledger, doc));
    const [values, setValues] = useState(base.start);
    const latest = useRef(values);
    const [problem, setProblem] = useState<EntryProblem | null>(null);
    const dateInvalid = useRef(false);
    const timeInvalid = useRef(false);
    const saved = useRef(JSON.stringify(draftOf(ledger, base.start, base, "")));
    // A sync can move the draft key while nothing was typed, so closing checks the typed values before writing.
    const typed = useRef(JSON.stringify(base.start));
    const save = (next: EntryValues, closing = false) => {
        const nextText = JSON.stringify(next);
        if (closing && nextText === typed.current) {
            return;
        }
        const current = committer.current();
        const live = current.books.transactions.find((row) => row.localId === doc.localId);
        if (!live || live.deletedAt !== null) {
            return;
        }
        const at = Date.now();
        const draft = draftOf(current, next, base, "");
        const key = JSON.stringify(draft);
        const missingTime = next.dateText !== "" && !wallTimeExists(next.dateText, current.offsetAt);
        const found =
            (dateInvalid.current ? "date" : null) ??
            (timeInvalid.current || missingTime ? "time" : null) ??
            entryProblem(current, draft, live, at) ??
            splitProblem(
                recordBooks(db),
                { amount: live.amount, currency: live.currency ?? current.currency, id: live.localId },
                draft
            );
        if (!closing) {
            setProblem(found);
        } else if (found !== null) {
            const messages = {
                amount: form.amountRequired,
                category: form.categoryRequired,
                date: form.dateRequired,
                rate: form.rateRequired,
                rateMissing: form.rateMissing,
                split: form.splitOff,
                time: form.timeRequired,
            };
            committer.notify({ failed: true, text: messages[found].value });
        }
        if (found !== null) {
            return;
        }
        typed.current = nextText;
        if (key === saved.current) {
            return;
        }
        saved.current = key;
        const feeNote = form.feeNote({ merchant: merchantOf(ledger, next) }).value;
        const rows = editedEntry(current, live, { ...draft, feeNote }, at);
        void committer.commit(rows, { failed: form.saveFailed.value }).then((kept) => {
            // Cleared, not restored: the save before this one may have failed too. A repeat send changes nothing.
            if (!kept && saved.current === key) {
                saved.current = "";
                typed.current = "";
            }
        });
    };
    // Esc and J K unmount this with no blur to save on.
    useOnUnmount(() => save(latest.current, true));
    return (
        <>
            <div onBlur={() => save(latest.current)}>
                <EntryFields
                    accountTrigger={accountTrigger}
                    autoAmountFocus={autoAmountFocus}
                    base={base}
                    categoryTrigger={categoryTrigger}
                    imageUrl={imageUrl}
                    layout="drawer"
                    onDateInvalid={(invalid) => {
                        dateInvalid.current = invalid;
                    }}
                    onTimeInvalid={(invalid) => {
                        timeInvalid.current = invalid;
                    }}
                    onEditMerchant={onEditMerchant}
                    onChange={(patch) => {
                        setValues((current) => {
                            const next = { ...current, ...patch };
                            latest.current = next;
                            return next;
                        });
                        setProblem(null);
                    }}
                    onPick={(patch) => {
                        const next = { ...latest.current, ...patch };
                        latest.current = next;
                        setValues(next);
                        save(next);
                    }}
                    planPurchase={isPlanPurchase(ledger.books, doc)}
                    problem={problem}
                    values={values}
                />
            </div>
            {children}
            <div className="flex flex-wrap items-center gap-2 py-4">
                <Button onClick={onLogAgain} size="sm" variant="outline">
                    <HugeiconsIcon icon={Copy01Icon} size={14} />
                    {form.logAgain}
                </Button>
                <Button onClick={onDelete} size="sm" variant="outline">
                    <HugeiconsIcon icon={Delete02Icon} size={14} />
                    {bulk.delete}
                </Button>
                <span className="text-muted-foreground text-app-label ml-auto">
                    {form.total} <span className="text-foreground font-mono tabular-nums">{total}</span>
                </span>
            </div>
        </>
    );
}
