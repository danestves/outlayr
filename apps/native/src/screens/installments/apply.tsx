import { useRouter } from "expo-router";
import { useRef } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EditorCta } from "@/components/editor-cta";
import { InlineFailure } from "@/components/form/inline-failure";
import { ChoiceRow } from "@/components/list/list-row";
import { MonoLabel } from "@/components/mono-label";
import { ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccounts } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import { formatSentenceDate } from "@/domain/dates";
import { orderName } from "@/domain/order-name";
import { useLeaveWhenGone } from "@/hooks/use-leave-when-gone";
import { useLanguage, useTranslation } from "@/i18n/context";

import { useApplyPayment } from "./use-apply-payment";

export function ApplyPayment({ accountId }: { accountId: string }) {
    const db = useDatabase();
    const router = useRouter();
    const accounts = useAccounts(db);
    const account = accounts.find((row) => row.id === accountId) ?? null;
    const left = useRef(false);
    const leave = () => {
        if (!left.current) {
            left.current = true;
            router.back();
        }
    };
    useLeaveWhenGone(account === null, leave);
    return account === null ? null : <ApplyForm account={account} />;
}

function ApplyForm({ account }: { account: Account }) {
    const t = useTranslation();
    const { language } = useLanguage();
    const insets = useSafeAreaInsets();
    const form = useApplyPayment(account);
    if (form === null) {
        return null;
    }
    const { amount, busy, checked, confirm, cuotas, failure, money, payments, toggle, totalFree } = form;
    const [first] = payments;
    const summary =
        payments.length === 1 && first
            ? t("installments.apply.payment", { date: formatSentenceDate(first.date, language) })
            : t("installments.apply.payments", { count: payments.length });

    return (
        <View className="bg-background flex-1" collapsable={false}>
            <ScreenHeader title={t("installments.apply.title")} />
            <View collapsable={false} />
            <View className="flex-1">
                <ScrollView
                    contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 20 }}
                    contentInsetAdjustmentBehavior="automatic"
                >
                    <View className="border-border flex-row items-center gap-3 border-y py-3.5">
                        <Text className="text-body text-foreground flex-1">{summary}</Text>
                        <Text className="text-body text-muted" numberOfLines={1}>
                            {money(totalFree)}
                        </Text>
                    </View>
                    <MonoLabel accessibilityRole="header" className="pt-4 pb-1.5">
                        {t("installments.apply.cuotas")}
                    </MonoLabel>
                    <View className="border-border border-t">
                        {cuotas.map((cuota) => (
                            <ChoiceRow
                                detail={`${t("installments.cuota", {
                                    count: cuota.installmentsTotal,
                                    index: cuota.sequence,
                                })} · ${formatSentenceDate(cuota.dueDate, language)}`}
                                key={cuota.installmentId}
                                label={orderName(t, cuota.purchase)}
                                onPress={() => toggle(cuota.installmentId)}
                                selected={checked.has(cuota.installmentId)}
                                value={money(cuota.remaining)}
                            />
                        ))}
                    </View>
                    <Text className="text-muted text-subtitle pt-3">
                        {t("installments.apply.applied", { amount: money(amount), total: money(totalFree) })}
                    </Text>
                </ScrollView>
            </View>
            <View className="px-5" style={{ paddingBottom: insets.bottom + 8 }}>
                <InlineFailure message={failure} />
                <EditorCta
                    busy={busy}
                    canSave={amount > 0}
                    label={t("installments.apply.cta", { amount: money(amount) })}
                    onPress={confirm}
                />
            </View>
        </View>
    );
}
