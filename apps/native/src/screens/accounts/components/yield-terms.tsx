import { grownBalance } from "@outlayr/money/fixed-yield";
import { use } from "react";
import { View } from "react-native";

import { AmountsHiddenContext } from "@/components/amount-text";
import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { Account } from "@/data/accounts-core";
import { formatFeeRate } from "@/domain/card-fee";
import { daysBetween, localDayKey, startOfLocalDay } from "@/domain/local-day";
import { formatAmount, maskedAmount, minorUnitsFor, numberLocale } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { Language } from "@/i18n/languages";

/** Display only: maturity is a projection of the yield, never a posted entry. */
export function YieldTerms({ account, balance, nowMs }: { account: Account; balance: number; nowMs: number }) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const hidden = use(AmountsHiddenContext);
    const rate = account.interestRate;
    const maturity = account.maturityDate;
    const todayKey = localDayKey(nowMs);
    const maturityKey = maturity === null ? null : localDayKey(maturity.getTime());
    const matured = maturityKey !== null && maturityKey < todayKey;
    const parts = [
        rate === null || rate <= 0 ? null : t("debts.interest.perYear", { rate: formatFeeRate(rate, language) }),
        maturity === null
            ? null
            : t(matured ? "accounts.yield.matured" : "accounts.yield.matures", {
                  date: termsDate(maturity, language),
              }),
    ].filter((part) => part !== null);
    if (parts.length === 0) {
        return null;
    }

    const days = maturity === null ? 0 : daysBetween(startOfLocalDay(nowMs), startOfLocalDay(maturity.getTime()));
    const money = (amount: number) =>
        hidden ? maskedAmount(account.currency) : formatAmount(amount, account.currency, showCents, language);

    return (
        <View className="w-full items-center gap-1.5 pt-2">
            <Text className="text-subtitle text-muted tabular-nums">{parts.join(" · ")}</Text>
            {rate !== null && rate > 0 && days > 0 ? (
                <Stat
                    label={t("accounts.yield.atMaturity")}
                    value={`≈ ${money(grownBalance(balance, rate, days, minorUnitsFor(account.currency)))}`}
                />
            ) : null}
        </View>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <View className="w-full gap-0.5">
            <Text className="text-caption text-muted" numberOfLines={1}>
                {label}
            </Text>
            <Text className="font-sans-semibold text-body text-foreground tabular-nums" numberOfLines={1}>
                {value}
            </Text>
        </View>
    );
}

function termsDate(date: Date, language: Language): string {
    return new Intl.DateTimeFormat(numberLocale(language).tag, {
        day: "numeric",
        month: "short",
        year: "numeric",
    }).format(date);
}
