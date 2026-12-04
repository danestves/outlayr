import { toAccountKind } from "@outlayr/money/account-kind";
import { monthlyYield } from "@outlayr/money/fixed-yield";
import { useRouter } from "expo-router";
import { use } from "react";
import { Pressable, View } from "react-native";

import { AmountsHiddenContext } from "@/components/amount-text";
import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { Account } from "@/data/accounts-core";
import { localDayKey } from "@/domain/local-day";
import { formatAmount, maskedAmount, minorUnitsFor } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";

/** A prefilled entry the person saves themselves; nothing is posted on their behalf. */
export function YieldEntryRow({ account, balance, nowMs }: { account: Account; balance: number; nowMs: number }) {
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const hidden = use(AmountsHiddenContext);
    const rate = account.interestRate;
    const maturity = account.maturityDate;
    if (toAccountKind(account.kind) !== "asset" || rate === null || rate <= 0 || balance <= 0) {
        return null;
    }
    if (maturity !== null && localDayKey(maturity.getTime()) <= localDayKey(nowMs)) {
        return null;
    }
    const monthly = monthlyYield(balance, rate, minorUnitsFor(account.currency));
    if (monthly <= 0) {
        return null;
    }
    const money = hidden
        ? maskedAmount(account.currency)
        : formatAmount(monthly, account.currency, showCents, language);

    return (
        <View className="w-full flex-row items-center justify-between gap-3 pt-1">
            <Text className="font-sans-medium text-muted text-subtitle" numberOfLines={1}>
                {`${t("accounts.yield.monthly")} ≈ ${money}`}
            </Text>
            <Pressable
                accessibilityLabel={t("accounts.yield.recordA11y", { amount: money })}
                accessibilityRole="button"
                className="active:opacity-60"
                hitSlop={8}
                onPress={() =>
                    router.push({
                        params: {
                            accountId: account.id,
                            amount: String(monthly),
                            currency: account.currency,
                            income: "1",
                            note: t("accounts.yield.entryNote"),
                        },
                        pathname: "/transactions/create",
                    })
                }
            >
                <Text className="font-sans-semibold text-subtitle text-tint">{t("accounts.yield.record")}</Text>
            </Pressable>
        </View>
    );
}
