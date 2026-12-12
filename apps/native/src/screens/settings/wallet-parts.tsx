import { and, eq, isNull } from "drizzle-orm";
import * as Cause from "effect/Cause";
import { View } from "react-native";

import { PickerRow, SettingsSection } from "@/components/list/list-row";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useBankAccounts } from "@/data/accounts";
import { useGlobalCurrency, useMeta } from "@/data/app-meta";
import { useLiveQuery } from "@/data/live-query";
import { cardStatus } from "@/data/wallet-state-core";
import type { Database } from "@/db/client";
import { transactions } from "@/db/schema";
import { formatChargeDate, formatSentenceDate, formatTime } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import { SILENT } from "@/state/atom-command";
import { pickCardAccountCommand } from "@/state/lifecycle-commands";
import { useAtomAction } from "@/state/use-atom-action";

export function LastEntry({ db, txId }: { db: Database; txId: string }) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents, use24Hour } = useDisplaySettings().state;
    const ledgerCurrency = useGlobalCurrency(db);
    const accounts = useBankAccounts(db);
    const rows = useLiveQuery(
        transactions,
        () =>
            db
                .select({
                    accountId: transactions.accountId,
                    amount: transactions.amount,
                    currency: transactions.currency,
                    date: transactions.date,
                    note: transactions.note,
                })
                .from(transactions)
                .where(and(eq(transactions.id, txId), isNull(transactions.deletedAt)))
                .limit(1),
        [txId]
    );
    const [row] = rows;
    if (!row) {
        // Deleted, or erased: the next purchase writes a fresh pointer.
        return null;
    }
    const account = accounts.find((candidate) => candidate.id === row.accountId);
    const when = `${formatChargeDate(row.date, undefined, language)} ${formatTime(row.date, use24Hour, language)}`;
    const parts = [row.note, account?.name ?? t("settings.wallet.unattached"), when];

    return (
        <ProofBlock
            detail={parts.join(" · ")}
            title={formatAmount(row.amount, row.currency ?? ledgerCurrency, showCents, language)}
        />
    );
}

export function ProofBlock({ title, detail, label }: { detail: string; label?: string; title: string }) {
    const t = useTranslation();
    return (
        <View className="gap-1.5 pt-6">
            <MonoLabel>{label ?? t("settings.wallet.lastSection")}</MonoLabel>
            <Text className="text-foreground text-title tabular-nums">{title}</Text>
            <Text className="text-muted text-subtitle" numberOfLines={2}>
                {detail}
            </Text>
        </View>
    );
}

const NO_ACCOUNT = "";
const UNPICKED = "unpicked";

/** Without `showEmpty`, nothing renders until a card has been seen. */
export function CardsSection({ db, showEmpty }: { db: Database; showEmpty: boolean }) {
    const t = useTranslation();
    const pickCardAccount = useAtomAction(
        pickCardAccountCommand,
        { onFailure: (cause) => console.warn("[outlayr] card pick failed", Cause.squash(cause)) },
        SILENT
    );
    const { language } = useLanguage();
    const accounts = useBankAccounts(db);
    const cards = [...useMeta(db, "walletCards")].sort((a, b) => b.lastAt - a.lastAt);
    const options = [
        ...accounts.map((account) => ({ label: account.name, value: account.id })),
        { label: t("settings.wallet.unattached"), value: NO_ACCOUNT },
    ];
    if (cards.length === 0 && !showEmpty) {
        return null;
    }

    return (
        <SettingsSection footer={t("settings.wallet.cardsFooter")} title={t("settings.wallet.cardsSection")}>
            {cards.length === 0 ? (
                <Text className="text-muted text-body py-3.5">{t("settings.wallet.noCards")}</Text>
            ) : (
                cards.map((card) => {
                    const { account, asks: unpicked } = cardStatus(card.text, cards, accounts);
                    const accountId = account?.id ?? (unpicked ? UNPICKED : NO_ACCOUNT);
                    return (
                        <PickerRow
                            attention={!account}
                            detail={t("settings.wallet.lastTap", {
                                when: formatSentenceDate(new Date(card.lastAt), language),
                            })}
                            icon="CreditCard"
                            key={card.text}
                            onChange={(next) => {
                                if (next === UNPICKED) {
                                    return;
                                }
                                pickCardAccount({ accountId: next || null, db, text: card.text });
                            }}
                            options={
                                unpicked
                                    ? [{ label: t("settings.wallet.chooseAccount"), value: UNPICKED }, ...options]
                                    : options
                            }
                            title={card.text}
                            value={accountId}
                        />
                    );
                })
            )}
        </SettingsSection>
    );
}

export function CheckRow({ title, detail }: { detail?: string; title: string }) {
    return (
        <View className="border-border flex-row items-center gap-3 border-b py-3">
            <View className="bg-income h-5.5 w-5.5 items-center justify-center rounded-full">
                <Text className="text-background text-eyebrow font-sans-semibold">✓</Text>
            </View>
            <Text className="text-body text-foreground flex-1" numberOfLines={1}>
                {title}
            </Text>
            {detail ? <Text className="text-body text-muted">{detail}</Text> : null}
        </View>
    );
}
