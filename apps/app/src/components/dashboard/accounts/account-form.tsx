import Archive02Icon from "@hugeicons/core-free-icons/Archive02Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import BankIcon from "@hugeicons/core-free-icons/BankIcon";
import CreditCardIcon from "@hugeicons/core-free-icons/CreditCardIcon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import Wallet01Icon from "@hugeicons/core-free-icons/Wallet01Icon";
import { toAccountKind } from "@outlayr/money/account-kind";
import { PICKABLE_CURRENCY_CODES } from "@outlayr/money/catalog";
import { decimalsFor } from "@outlayr/money/currency";
import { blocksSavedCurrency, fillsFullCap, freeLimitUsage, fullAccountCaps } from "@outlayr/money/free-limits";
import type { FreeLimitUsage } from "@outlayr/money/free-limits";
import { isInstallmentAppAccount, resolveInstitutionDomain } from "@outlayr/money/institution-map";
import { merchantKey } from "@outlayr/money/merchant-key";
import { roundMoney } from "@outlayr/money/round";
import { useForm, useStore } from "@tanstack/react-form";
import { Button } from "panelui-web/button";
import { ChoiceCards } from "panelui-web/choice-cards";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Label } from "panelui-web/label";
import { Select } from "panelui-web/select";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { CapStatus } from "@/components/dashboard/paywall/cap-copy";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { useAmountDraft } from "@/components/ui/amount-draft";
import { SelectContent } from "@/components/ui/select-content";
import { Switch } from "@/components/ui/switch";
import { useProLocked } from "@/lib/account-state";
import { createdAccount, editedAccount } from "@/lib/account-writes";
import type { LedgerBooks } from "@/lib/ledger-books";
import { openPaywall } from "@/lib/paywall-trigger";
import { photoSrc } from "@/lib/photo-src";

import { CurrencyAmountField, FlowDialog, focusNode } from "./fields";
import { useAccountFlows } from "./flows";
import type { AccountFlow, AccountType } from "./flows";
import { Glyph } from "./glyph";
import { IdentityPicker, logoIdentity, logoUrl } from "./identity-picker";
import type { Identity } from "./identity-picker";
import { heldBalance } from "./model";
import { SignedMoney } from "./signed-money";

type Account = LedgerBooks["accounts"][number];

const DEFAULT_ICON: Record<AccountType, string> = { bank: "Bank", card: "CreditCard", cash: "Wallet01" };
const DAYS = Array.from({ length: 28 }, (_, index) => String(index + 1));
const DEFAULT_STATEMENT = 25;
const DEFAULT_PAYMENT = 20;
const TYPE_ITEM =
    "border-border bg-app-hover hover:bg-muted/60 data-checked:border-primary data-checked:bg-app-tint/14 h-11 flex-row items-center gap-2 rounded-app-md border px-3 py-0 data-checked:outline-none [&>[data-slot=choice-cards-check]]:hidden [&>[data-slot=choice-cards-text]]:min-w-0 [&>[data-slot=choice-cards-text]]:p-0";
const TYPE_MEDIA =
    "text-muted-foreground group-data-checked/choice:text-primary aspect-auto w-auto flex-none rounded-none bg-transparent ring-0 group-data-checked/choice:[&>*]:scale-100 dark:bg-transparent";

const blankIdentity = (type: AccountType): Identity => ({
    color: null,
    emoji: null,
    icon: DEFAULT_ICON[type],
    imageKey: null,
    preview: null,
});

const identityOf = (account: Account): Identity => {
    const domain = account.imageKey?.startsWith("merchants/") ? account.imageKey.slice("merchants/".length) : null;
    return {
        color: account.customColor,
        emoji: account.emoji,
        icon: account.icon,
        imageKey: account.imageKey,
        preview: domain === null ? null : logoUrl(domain),
    };
};

const logoFor = (name: string) => {
    const domain = resolveInstitutionDomain(merchantKey(name));
    return domain === null ? null : logoIdentity(domain);
};

type FormCap = "accounts" | "installment_apps" | null;

const formCapOf = (
    caps: ReturnType<typeof fullAccountCaps>,
    draft: { kind: string; name: string },
    before: { kind: string; name: string } | null
): FormCap => {
    if (!fillsFullCap(caps, draft, before)) {
        return null;
    }
    return isInstallmentAppAccount(draft) ? "installment_apps" : "accounts";
};

/** Its own component so the cap check stays out of the form's render, which the compiler already leaves alone. */
function AccountCapStatus({
    before,
    caps,
    counts,
    currencyBlocked,
    draft,
    onGetPro,
}: {
    before: { kind: string; name: string } | null;
    caps: ReturnType<typeof fullAccountCaps>;
    counts: FreeLimitUsage;
    currencyBlocked: boolean;
    draft: { kind: string; name: string };
    onGetPro: () => void;
}) {
    const cap = formCapOf(caps, draft, before);
    if (cap === "installment_apps") {
        return <CapStatus count={counts.installmentApps} trigger="installment_apps" />;
    }
    if (cap === "accounts") {
        return <CapStatus count={counts.accounts} trigger="accounts" />;
    }
    if (!currencyBlocked) {
        return null;
    }
    return <CapStatus count={counts.currencies} onGetPro={onGetPro} trigger="currencies" />;
}

function AccountSaveAction({
    before,
    caps,
    dim,
    draft,
    formId,
    onClose,
    recasting,
    saveLabel,
}: {
    before: { kind: string; name: string } | null;
    caps: ReturnType<typeof fullAccountCaps>;
    dim: boolean;
    draft: { kind: string; name: string };
    formId: string;
    onClose: () => void;
    recasting: boolean;
    saveLabel: ReactNode;
}) {
    const { getPro } = useIntlayer("paywall");
    const cap = formCapOf(caps, draft, before);
    if (cap === null) {
        return (
            <Button
                className={dim ? `opacity-50 ${FOOTER_PILL}` : FOOTER_PILL}
                disabled={recasting}
                form={formId}
                type="submit"
            >
                {saveLabel}
            </Button>
        );
    }
    return (
        <Button
            className={FOOTER_PILL}
            onClick={() => {
                onClose();
                openPaywall(cap);
            }}
        >
            {getPro}
        </Button>
    );
}

function DayField({ label, onChange, value }: { label: ReactNode; onChange: (day: number) => void; value: number }) {
    const { flows } = useIntlayer("dashboard-accounts");
    return (
        <Field>
            <Field.Label>{label}</Field.Label>
            <Select
                items={DAYS.map((day) => ({ label: flows.day({ day }).value, value: day }))}
                onValueChange={(day) => day && onChange(Number(day))}
                value={String(value)}
            >
                <Select.Trigger icon={<Glyph icon={ArrowDown01Icon} size={16} />}>
                    <Select.Value className="font-mono tabular-nums" />
                </Select.Trigger>
                <SelectContent>
                    {DAYS.map((day) => (
                        <Select.Item key={day} value={day}>
                            {flows.day({ day })}
                        </Select.Item>
                    ))}
                </SelectContent>
            </Select>
        </Field>
    );
}

// Wider than an equal share when the row is full, and the padding the frames give a footer pill.
const FOOTER_PILL = "min-w-max! px-3.5";

function startValues(account: Account | null, type: AccountType, balance: number, mainCurrency: string) {
    const currency = account?.currency ?? mainCurrency;
    const liability = account ? toAccountKind(account.kind) === "liability" : type === "card";
    return {
        balance: account ? Math.abs(balance) : null,
        currency,
        identity: account ? identityOf(account) : blankIdentity(type),
        identityByHand: account ? Boolean(account.imageKey || account.emoji || account.icon) : false,
        limit: account?.creditLimit ?? null,
        liability,
        name: account?.name ?? "",
        negative: balance < 0 || (balance === 0 && liability),
        paymentDay: account?.paymentDay ?? DEFAULT_PAYMENT,
        statementDay: account?.statementDay ?? DEFAULT_STATEMENT,
        type,
    };
}

export type AccountValues = ReturnType<typeof startValues>;

function accountDraft(
    value: {
        currency: string;
        identity: Identity;
        liability: boolean;
        name: string;
        paymentDay: number;
        statementDay: number;
    },
    limit: number
) {
    return {
        creditLimit: value.liability && limit > 0 ? limit : null,
        currency: value.currency,
        customColor: value.identity.color,
        emoji: value.identity.emoji,
        icon: value.identity.icon,
        imageColor: null,
        imageKey: value.identity.imageKey,
        kind: value.liability ? ("liability" as const) : ("asset" as const),
        name: value.name.trim(),
        paymentDay: value.liability ? value.paymentDay : null,
        statementDay: value.liability ? value.statementDay : null,
    };
}

function TypePicker({ onPick, value }: { onPick: (type: AccountType) => void; value: AccountType }) {
    const { flows } = useIntlayer("dashboard-accounts");
    const types = [
        { icon: BankIcon, label: flows.bank, type: "bank" },
        { icon: Wallet01Icon, label: flows.cash, type: "cash" },
        { icon: CreditCardIcon, label: flows.cardOrLoan, type: "card" },
    ] as const;
    return (
        <ChoiceCards
            aria-label={flows.accountType.value}
            onValueChange={(next) => {
                const picked = types.find((each) => each.type === next);
                if (picked) {
                    onPick(picked.type);
                }
            }}
            value={value}
        >
            {types.map(({ icon, label, type }) => (
                <ChoiceCards.Item className={TYPE_ITEM} key={type} value={type}>
                    <ChoiceCards.Media className={TYPE_MEDIA}>
                        <Glyph icon={icon} size={17} />
                    </ChoiceCards.Media>
                    <ChoiceCards.Label className="text-foreground group-data-checked/choice:text-foreground">
                        {label}
                    </ChoiceCards.Label>
                </ChoiceCards.Item>
            ))}
        </ChoiceCards>
    );
}

function EditActions({ accountId, onSwitch }: { accountId: string; onSwitch: (flow: AccountFlow) => void }) {
    const { actions, flows } = useIntlayer("dashboard-accounts");
    return (
        <>
            <Button
                className={FOOTER_PILL}
                onClick={() => onSwitch({ accountId, kind: "archive" })}
                variant="secondary"
            >
                <Glyph icon={Archive02Icon} className="text-muted-foreground" size={16} />
                {flows.archive}
            </Button>
            <Button
                className={`text-destructive ${FOOTER_PILL}`}
                onClick={() => onSwitch({ accountId, kind: "delete" })}
                variant="secondary"
            >
                <Glyph icon={Delete02Icon} size={16} />
                {actions.delete}
            </Button>
        </>
    );
}

/** Create and edit. Picking an identity by hand stops the name from replacing it with a matched logo. */
export function AccountForm({
    account,
    draft: kept,
    onClose,
    onSwitch,
    type: startType,
}: {
    account: Account | null;
    draft?: AccountValues;
    onClose: () => void;
    onSwitch: (flow: AccountFlow) => void;
    type: AccountType;
}) {
    const { ledger, overview } = useDashboard();
    const committer = useLedgerCommitter();
    const { reopen } = useAccountFlows();
    const { flows } = useIntlayer("dashboard-accounts");
    const { locale } = useLocale();
    const id = useId();
    const startBalance = account ? heldBalance(ledger, account.localId) : 0;
    const start = startValues(account, startType, startBalance, ledger.currency);
    const locked = useProLocked();
    const live = ledger.books.accounts
        .filter((row) => row.deletedAt === null)
        .map((row) => ({ currency: row.currency, kind: row.kind ?? "asset", name: row.name, localId: row.localId }));
    const before = account ? { currency: account.currency, kind: account.kind ?? "asset", name: account.name } : null;
    const others = live.filter((row) => row.localId !== account?.localId);
    const usage = freeLimitUsage(live);
    const caps = fullAccountCaps(live, locked);
    const currencyBlocked = (next: { currency: string; kind: string; name: string }) =>
        blocksSavedCurrency(next, before, others, locked);
    const saveLimitOf = (draft: { currency: string; kind: string; name: string }) => {
        if (fillsFullCap(caps, draft, before)) {
            return isInstallmentAppAccount(draft) ? ("installment_apps" as const) : ("accounts" as const);
        }
        return currencyBlocked(draft) ? ("currencies" as const) : null;
    };
    const balanceDraft = useAmountDraft();
    const limitDraft = useAmountDraft();
    const [amountTried, setAmountTried] = useState(false);
    const [currencyNotice, setCurrencyNotice] = useState(false);

    const form = useForm({
        defaultValues: kept ?? start,
        onSubmit: ({ value }) => {
            if (balanceDraft.held.current || limitDraft.held.current) {
                setAmountTried(true);
                return;
            }
            const magnitude = value.balance ?? 0;
            const balance = value.negative ? -magnitude : magnitude;
            const draft = accountDraft(value, value.limit ?? 0);
            const { books, opening } = committer.current();
            if (account && opening !== null && value.currency !== account.currency) {
                return;
            }
            const limit = saveLimitOf(draft);
            if (limit !== null) {
                if (limit === "currencies") {
                    setCurrencyNotice(true);
                    return;
                }
                onClose();
                openPaywall(limit);
                return;
            }
            const at = Date.now();
            const moneyTouched =
                value.balance !== start.balance ||
                value.negative !== start.negative ||
                value.currency !== start.currency;
            const row = account
                ? editedAccount(books, account, draft, moneyTouched ? balance : null, at, opening)
                : createdAccount(books, draft, balance, crypto.randomUUID(), at);
            void committer.commit([row], { failed: flows.saveFailed.value }).then((saved) => {
                if (!saved) {
                    reopen(
                        account
                            ? { accountId: account.localId, draft: value, kind: "edit" }
                            : { draft: value, kind: "create", type: value.type }
                    );
                }
            });
            onClose();
        },
        validators: {
            onSubmit: ({ value }) =>
                value.name.trim() === "" ? { fields: { name: flows.nameRequired.value } } : undefined,
        },
    });

    const type = useStore(form.store, (state) => state.values.type);
    const liability = useStore(form.store, (state) => state.values.liability);
    const currency = useStore(form.store, (state) => state.values.currency);
    const identity = useStore(form.store, (state) => state.values.identity);
    const name = useStore(form.store, (state) => state.values.name);
    const attempted = useStore(form.store, (state) => state.submissionAttempts > 0);
    const seenPhoto = photoSrc(account?.imageKey);
    const editing = account !== null;
    const codes = [
        ...new Set([
            ledger.currency,
            ...overview.balances.accounts.map((row) => row.currency),
            ...PICKABLE_CURRENCY_CODES,
        ]),
    ];

    const pickType = (next: AccountType) => {
        form.setFieldValue("type", next);
        form.setFieldValue("liability", next === "card");
        form.setFieldValue("negative", next === "card");
        if (!form.state.values.identityByHand && form.state.values.identity.imageKey === null) {
            form.setFieldValue("identity", blankIdentity(next));
        }
    };
    // Either pill can change the currency, so both amounts are rounded here, not only the one whose pill was used.
    const pickCurrency = (code: string) => {
        if (currencyBlocked({ currency: code, kind: liability ? "liability" : "asset", name })) {
            setCurrencyNotice(true);
            return;
        }
        setCurrencyNotice(false);
        const rounded = (amount: number | null) => (amount === null ? null : roundMoney(amount, decimalsFor(code)));
        form.setFieldValue("currency", code);
        form.setFieldValue("balance", rounded(form.state.values.balance));
        form.setFieldValue("limit", rounded(form.state.values.limit));
    };
    const onName = (next: string) => {
        form.setFieldValue("name", next);
        if (!form.state.values.identityByHand) {
            form.setFieldValue("identity", logoFor(next) ?? blankIdentity(form.state.values.type));
        }
    };
    const card = !editing && type === "card";
    const createTitle = card ? flows.newCardTitle : flows.newTitle;
    const dim = name.trim() === "" && !attempted;
    const recasting = account !== null && ledger.opening !== null && currency !== account.currency;
    const draftNow = { currency, kind: liability ? "liability" : "asset", name };
    return (
        <FlowDialog label={editing ? flows.editTitle : createTitle}>
            <Dialog.Body>
                <form
                    className="flex flex-col gap-4"
                    id={id}
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        void form.handleSubmit();
                    }}
                >
                    {editing ? null : <TypePicker onPick={pickType} value={type} />}
                    <form.Field name="name">
                        {(field) => {
                            const [error] = field.state.meta.errors;
                            return (
                                <div
                                    className={`flex gap-4 ${editing ? "" : "mt-1"} ${error ? "items-start" : "items-end"}`}
                                >
                                    <IdentityPicker
                                        handPicked={form.state.values.identityByHand}
                                        identity={
                                            seenPhoto && !identity.preview
                                                ? { ...identity, preview: seenPhoto }
                                                : identity
                                        }
                                        initials={name.trim().charAt(0).toLocaleUpperCase(locale)}
                                        label={flows.icon.value}
                                        onChange={(next) => {
                                            form.setFieldValue("identity", next);
                                            form.setFieldValue("identityByHand", true);
                                        }}
                                        photoError={flows.photoFailed.value}
                                    />
                                    <Field className="flex-1" invalid={Boolean(error)}>
                                        <Field.Label className="data-invalid:text-foreground">{flows.name}</Field.Label>
                                        <Input
                                            className="aria-invalid:ring-3"
                                            onBlur={field.handleBlur}
                                            onChange={(event) => onName(event.target.value)}
                                            placeholder={flows.namePlaceholder.value}
                                            ref={editing ? undefined : focusNode}
                                            value={field.state.value}
                                        />
                                        {error ? <Field.Error match>{String(error)}</Field.Error> : null}
                                    </Field>
                                </div>
                            );
                        }}
                    </form.Field>
                    <form.Field name="balance">
                        {(amount) => (
                            <form.Field name="negative">
                                {(negative) => (
                                    <SignedMoney
                                        amount={amount.state.value}
                                        codes={codes}
                                        currency={currency}
                                        error={amountTried && balanceDraft.pending ? flows.amountRequired : undefined}
                                        invalid={amountTried && balanceDraft.pending}
                                        label={flows.balance}
                                        negative={negative.state.value}
                                        onAmount={amount.handleChange}
                                        onCurrency={pickCurrency}
                                        onDraft={balanceDraft.report}
                                        onNegative={negative.handleChange}
                                    />
                                )}
                            </form.Field>
                        )}
                    </form.Field>
                    {editing ? (
                        <form.Field name="liability">
                            {(field) => (
                                <Field className="-mb-2 h-9 justify-center">
                                    <Field.Label>
                                        <Label.Text className="text-app-label">{flows.moneyIOwe}</Label.Text>
                                        <Label.Action>
                                            <Switch
                                                className="[--switch-thumb:white]"
                                                checked={field.state.value}
                                                onCheckedChange={field.handleChange}
                                                size="xs"
                                            />
                                        </Label.Action>
                                    </Field.Label>
                                </Field>
                            )}
                        </form.Field>
                    ) : null}
                    {liability ? (
                        <>
                            <form.Field name="limit">
                                {(field) => (
                                    <CurrencyAmountField
                                        amount={field.state.value}
                                        codes={codes}
                                        currency={currency}
                                        error={amountTried && limitDraft.pending ? flows.amountRequired : undefined}
                                        invalid={amountTried && limitDraft.pending}
                                        label={flows.creditLimit}
                                        onAmount={field.handleChange}
                                        onCurrency={pickCurrency}
                                        onDraft={limitDraft.report}
                                    />
                                )}
                            </form.Field>
                            <div className="grid grid-cols-2 gap-3">
                                <form.Field name="statementDay">
                                    {(field) => (
                                        <DayField
                                            label={flows.statementCloses}
                                            onChange={field.handleChange}
                                            value={field.state.value}
                                        />
                                    )}
                                </form.Field>
                                <form.Field name="paymentDay">
                                    {(field) => (
                                        <DayField
                                            label={flows.paymentDue}
                                            onChange={field.handleChange}
                                            value={field.state.value}
                                        />
                                    )}
                                </form.Field>
                            </div>
                        </>
                    ) : null}
                </form>
                <AccountCapStatus
                    before={before}
                    caps={caps}
                    counts={usage}
                    currencyBlocked={currencyNotice}
                    draft={draftNow}
                    onGetPro={() => {
                        onClose();
                        openPaywall("currencies");
                    }}
                />
            </Dialog.Body>
            <Dialog.Footer>
                {account ? <EditActions accountId={account.localId} onSwitch={onSwitch} /> : null}
                <Button className={FOOTER_PILL} onClick={onClose} variant="secondary">
                    {flows.cancel}
                </Button>
                <AccountSaveAction
                    before={before}
                    caps={caps}
                    dim={dim}
                    draft={draftNow}
                    formId={id}
                    onClose={onClose}
                    recasting={recasting}
                    saveLabel={card ? flows.saveCard : flows.saveAccount}
                />
            </Dialog.Footer>
        </FlowDialog>
    );
}
