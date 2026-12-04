import type { BottomSheetModal } from "@expo/ui/community/bottom-sheet";
import { toAccountKind } from "@outlayr/money/account-kind";
import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";

import { AccountTile } from "@/components/account-tile";
import { CategoryIconTile } from "@/components/category-icon-tile";
import { ChoiceRow } from "@/components/list/list-row";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccountBalance, useAccounts, useBankAccounts } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { getLastUsedAccount } from "@/data/accounts-core";
import { useFreePayments } from "@/data/installment-allocations";
import type { FreePayment } from "@/data/installment-allocations";
import { usePaymentRate } from "@/data/installment-reads";
import type { PlanWithStanding } from "@/data/installments-core";
import { findNotificationDebt } from "@/data/notification-debts";
import { useNow } from "@/data/use-now";
import { paymentSource, paymentSources } from "@/domain/installment-payment";
import type { NotificationDebt } from "@/domain/meta-values";
import { formatAmount, minorUnitsFor } from "@/domain/money";
import { numberToNumpad, numpadToNumber } from "@/domain/numpad";
import { orderName } from "@/domain/order-name";
import { formatRateFigure, pairQuotedInverse, quotePairRate } from "@/domain/transaction-entry-rate";
import { quotedByBcv } from "@/domain/transaction-form-labels";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { TranslateFn } from "@/i18n/context";
import type { Language } from "@/i18n/languages";
import { useHaptics } from "@/lib/use-haptics";
import { SILENT } from "@/state/atom-command";
import { dropNotificationDebtCommand } from "@/state/debt-flow-commands";
import { applyInstallmentAllocationsCommand, recordInstallmentPaymentCommand } from "@/state/planning-commands";
import { rearmInstallmentReminders } from "@/state/surfaces-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

import { useInstallmentEntry } from "./use-order";

export interface PayFormProps {
    account: Account | null;
    accounts: readonly Account[];
    alreadyPaid: readonly FreePayment[];
    amount: number;
    entry: PlanWithStanding;
    forNext: boolean;
    pushed: NotificationDebt | null;
    sources: readonly Account[];
}

export function usePayEntry(planId: string, all: boolean, fromPush: string | undefined): PayFormProps | null {
    const db = useDatabase();
    const [pushed] = useState(() => (fromPush === undefined ? null : findNotificationDebt(db, fromPush)));
    const { entry } = useInstallmentEntry(planId);
    const accounts = useAccounts(db);
    const sources = paymentSources(useBankAccounts(db), entry?.plan.accountId);
    const freePayments = useFreePayments(db, entry?.plan.accountId ?? "");

    const owed = entry?.standing.next;
    if (entry == null || owed == null) {
        return null;
    }
    const purchaseDate = entry.purchase?.date.getTime();
    const alreadyPaid = freePayments
        .filter((payment) => purchaseDate === undefined || payment.date.getTime() >= purchaseDate)
        .sort((a, b) => b.date.getTime() - a.date.getTime());
    return {
        account: accounts.find((account) => account.id === entry.plan.accountId) ?? null,
        accounts,
        alreadyPaid,
        amount: pushed?.amount ?? (all ? entry.standing.remaining : owed.remaining),
        entry,
        forNext: !all,
        pushed,
        sources,
    };
}

export function usePayForm({ account, alreadyPaid, amount: owed, entry, forNext, pushed, sources }: PayFormProps) {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const haptics = useHaptics();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const { plan, purchase, standing } = entry;
    const minorUnits = minorUnitsFor(plan.currency);
    const padRef = useRef<BottomSheetModal>(null);
    const [padText, setPadText] = useState(() => numberToNumpad(owed, minorUnits));
    const [date, setDate] = useState(() => (pushed ? new Date(pushed.date) : new Date()));
    const [pickingDate, setPickingDate] = useState(false);
    const [pickingFrom, setPickingFrom] = useState(false);
    // Null is None: paid outside Outlayr.
    const [fromId, setFromId] = useState<string | null>(() => {
        // A card pays only when picked: the default stays a bank.
        const banks = sources.filter((source) => toAccountKind(source.kind) !== "liability");
        const last = getLastUsedAccount(db);
        return banks.find((source) => source.id === last?.id)?.id ?? banks[0]?.id ?? null;
    });
    const [applyFromId, setApplyFromId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    // A second tap lands before `busy` re-renders; this stops it from recording or applying twice.
    const submitting = useRef(false);
    const [failure, setFailure] = useState<string | null>(null);

    const from = sources.find((source) => source.id === fromId) ?? null;
    // Re-read by id so a sync that spends part of the payment shows its current free amount.
    const applyFrom = alreadyPaid.find((payment) => payment.transferId === applyFromId) ?? null;
    const applyGone = applyFromId !== null && applyFrom === null;
    const amount = applyFrom === null ? numpadToNumber(padText) : Math.min(owed, applyFrom.free);
    const rate = usePaymentRate(db, from?.currency ?? plan.currency, plan.currency, date);
    const source = from === null ? null : paymentSource(amount, from, plan.currency, rate);
    const canPay = applyFrom === null ? !applyGone && amount > 0 && (from === null || source !== null) : amount > 0;
    const money = (value: number, code?: string) => formatAmount(value, code ?? plan.currency, showCents, language);
    const converted = from ? convertedLine(t, language, amount, from.currency, plan.currency, rate) : null;

    const name = orderName(t, purchase);
    const { next } = standing;
    const forLabel =
        forNext && next
            ? t("installments.forOrder", {
                  count: standing.installmentsTotal,
                  index: next.row.sequence,
                  order: name,
              })
            : name;

    const pickFrom = (id: string | null) => {
        setFromId(id);
        setApplyFromId(null);
        setPickingFrom(false);
    };

    const pickPaid = (payment: FreePayment) => {
        setFromId(null);
        setApplyFromId(payment.transferId);
        setPickingFrom(false);
    };

    const succeed = () => {
        haptics("success");
        router.back();
    };

    const fail = (cause: Cause.Cause<unknown>) => {
        console.error("Failed to settle the installment payment", Cause.squash(cause));
        haptics("error");
        setFailure(t("installments.failedBody"));
        submitting.current = false;
        setBusy(false);
    };

    const recordPayment = useAtomAction(
        recordInstallmentPaymentCommand,
        {
            onFailure: fail,
            onSuccess: () => {
                rearmInstallmentReminders(db);
                succeed();
            },
        },
        SILENT
    );

    const dropAfterApply = useAtomAction(
        dropNotificationDebtCommand,
        {
            onFailure: (cause) => {
                console.error("Failed to discard the notification draft", Cause.squash(cause));
                succeed();
            },
            onSuccess: succeed,
        },
        SILENT
    );

    const applyPayment = useAtomAction(
        applyInstallmentAllocationsCommand,
        {
            onFailure: fail,
            onSuccess: () => {
                if (pushed === null) {
                    succeed();
                    return;
                }
                dropAfterApply({ db, id: pushed.id });
            },
        },
        SILENT
    );

    const dropDraft = useAtomAction(
        dropNotificationDebtCommand,
        {
            onFailure: fail,
            onSuccess: () => router.back(),
        },
        SILENT
    );

    const confirm = () => {
        if (submitting.current || !canPay) {
            return;
        }
        submitting.current = true;
        setBusy(true);
        setFailure(null);
        if (applyFrom !== null) {
            applyPayment({
                db,
                rows: [{ amount, planId: plan.id, transferId: applyFrom.transferId }],
            });
            return;
        }
        recordPayment({ db, fromPush: pushed?.id, payment: { amount, date, planId: plan.id, source } });
    };

    return {
        accountName: account?.name ?? "",
        amount,
        applyFrom,
        busy,
        canPay,
        confirm,
        converted,
        date,
        discard: pushed
            ? () => {
                  if (busy) {
                      return;
                  }
                  setBusy(true);
                  setFailure(null);
                  dropDraft({ db, id: pushed.id });
              }
            : null,
        failure,
        forLabel,
        from,
        minorUnits,
        money,
        padRef,
        padText,
        pickFrom,
        pickPaid,
        pickingDate,
        pickingFrom,
        plan,
        setDate,
        setPadText,
        setPickingDate,
        setPickingFrom,
    };
}

/** "Bs 4,370.60 at BCV 218.53" for a payment from another currency, null in the same one. */
function convertedLine(
    t: TranslateFn,
    language: Language,
    amount: number,
    fromCurrency: string,
    toCurrency: string,
    rate: number | null
): string | null {
    if (fromCurrency === toCurrency) {
        return null;
    }
    const source = paymentSource(amount, { currency: fromCurrency, id: "" }, toCurrency, rate);
    if (source === null || rate === null) {
        return t("installments.noRate");
    }
    return t("installments.pay.converted", {
        amount: formatAmount(source.fromAmount, fromCurrency, true, language),
        rate: `${quotedByBcv(fromCurrency, toCurrency) ? "BCV " : ""}${formatRateFigure(
            quotePairRate(pairQuotedInverse(fromCurrency, toCurrency), rate),
            language
        )}`,
    });
}

const TILE = 28;

export function SourceTile({ account }: { account: Account | null }) {
    const colors = useColors();
    return account ? (
        <AccountTile account={account} size={TILE} />
    ) : (
        <CategoryIconTile color={colors.muted} icon={null} size={TILE} type="solid" />
    );
}

interface SourceChoiceProps {
    account: Account;
    amount: number;
    date: Date;
    onPress: () => void;
    selected: boolean;
    toCurrency: string;
}

export function SourceChoice({ account, amount, date, onPress, selected, toCurrency }: SourceChoiceProps) {
    const db = useDatabase();
    const t = useTranslation();
    const nowMs = useNow();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const balance = useAccountBalance(db, account, nowMs);
    const rate = usePaymentRate(db, account.currency, toCurrency, date);
    return (
        <ChoiceRow
            detail={convertedLine(t, language, amount, account.currency, toCurrency, rate) ?? undefined}
            label={account.name}
            leading={<SourceTile account={account} />}
            onPress={onPress}
            selected={selected}
            value={formatAmount(balance.total, account.currency, showCents, language)}
        />
    );
}
