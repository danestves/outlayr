import { landingDate } from "@outlayr/money/recurrence";
import type { RateTable } from "@outlayr/money/valuation";
import { View } from "react-native";

import type { ActionMenuItem } from "@/components/action-menu";
import { intervalPhrase } from "@/components/custom-schedule-sheet";
import { DuePaymentRow } from "@/components/due-payment-row";
import { MonoLabel } from "@/components/mono-label";
import { TransactionRow } from "@/components/transaction-row";
import { cn } from "@/components/tw";
import type { Account } from "@/data/accounts-core";
import type { DuePayment } from "@/data/due-payments";
import type { PurchaseIdentity } from "@/data/purchase-identities";
import type { TransactionWithCategory } from "@/data/transactions";
import { mergeUpcoming } from "@/data/upcoming-merge";
import { formatDueDay, monthLongTitle } from "@/domain/dates";
import { foldFees, valueRows } from "@/domain/day-sections";
import { cadenceLabel } from "@/domain/transaction-form-labels";
import { groupByMonth } from "@/domain/upcoming";
import { useLanguage, useTranslation } from "@/i18n/context";

import { useLogSelectedId } from "./log-selection";

interface UpcomingRowsProps {
    accounts?: readonly Account[];
    /** First name of whoever logged someone else's entry. */
    authorOf: (createdBy: string | null | undefined, unsent: boolean) => string | null;
    currency: string;
    dues?: readonly DuePayment[];
    menuItems: (transaction: TransactionWithCategory) => readonly ActionMenuItem[];
    /** Frozen "now", so a row's landing date does not drift mid-session. */
    nowMs: number;
    onPress: (id: string) => void;
    onPressDue?: (due: DuePayment) => void;
    purchaseIdentities?: ReadonlyMap<string, PurchaseIdentity>;
    rates: RateTable;
    transactions: TransactionWithCategory[];
}

export function valueUpcoming(
    transactions: readonly TransactionWithCategory[],
    currency: string,
    rates: RateTable,
    nowMs: number
) {
    const now = new Date(nowMs);
    // Valued at the coming charge: a renewal's saved date can predate every held rate.
    const valued = valueRows(
        transactions.map((transaction) => ({ ...transaction, date: landingDate(transaction, now) })),
        currency,
        rates
    );
    // The rows keep their stored date, which the menu reads, and only borrow the value.
    return foldFees(
        transactions.map((transaction, index) => ({ ...transaction, valued: valued[index]?.valued ?? null }))
    );
}

interface UpcomingRowProps extends Omit<UpcomingRowsProps, "transactions"> {
    transaction: TransactionWithCategory;
}

function UpcomingRow({ transaction, currency, rates, nowMs, onPress, menuItems, authorOf }: UpcomingRowProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const selectedId = useLogSelectedId();
    const selected = selectedId === transaction.id;
    const now = new Date(nowMs);
    const { recurringCoefficient: every, recurringType } = transaction;
    const day = formatDueDay(landingDate(transaction, now), now, language);
    const cadence =
        every > 1
            ? t("transaction.schedule.every", { interval: intervalPhrase(t, recurringType, every) })
            : cadenceLabel(t, recurringType);

    return (
        <View className={selected ? "bg-surface-secondary -mx-2 rounded-xl px-2" : undefined}>
            <TransactionRow
                author={authorOf(transaction.createdBy, transaction.unsent)}
                currency={currency}
                future
                menuItems={menuItems(transaction)}
                onPress={onPress}
                rates={rates}
                selected={selected}
                transaction={transaction}
                upcomingLabel={recurringType > 0 ? `${day} · ${cadence}` : day}
            />
        </View>
    );
}

export function UpcomingList(props: UpcomingRowsProps) {
    const { language } = useLanguage();
    const now = new Date(props.nowMs);
    const accountsById = new Map((props.accounts ?? []).map((account) => [account.id, account]));
    const months = groupByMonth(
        mergeUpcoming(
            valueUpcoming(props.transactions, props.currency, props.rates, props.nowMs),
            props.dues ?? [],
            now
        ),
        (entry) => entry.date
    );

    return (
        <View>
            {months.map(({ month, rows }, index) => (
                <View key={month.getTime()}>
                    <View className={cn("gap-1.25", index === 0 ? "pt-2.5" : "pt-7")}>
                        <MonoLabel accessibilityRole="header">
                            {month.getFullYear() === now.getFullYear()
                                ? monthLongTitle(month, language)
                                : `${monthLongTitle(month, language)} ${month.getFullYear()}`}
                        </MonoLabel>
                        <View className="bg-border" style={{ borderRadius: 0.65, height: 1.3 }} />
                    </View>
                    {rows.map((entry) =>
                        entry.kind === "due" ? (
                            <DuePaymentRow
                                account={accountsById.get(entry.due.accountId) ?? null}
                                due={entry.due}
                                identity={
                                    entry.due.kind === "cuota" && entry.due.purchase !== null
                                        ? (props.purchaseIdentities?.get(entry.due.purchase.id) ?? null)
                                        : null
                                }
                                key={entry.id}
                                nowMs={props.nowMs}
                                onPress={props.onPressDue ?? (() => undefined)}
                            />
                        ) : (
                            <UpcomingRow key={entry.id} transaction={entry.transaction} {...props} />
                        )
                    )}
                </View>
            ))}
        </View>
    );
}
