import { monthlyInterest } from "@outlayr/money/debt-interest";
import { use } from "react";
import { View } from "react-native";

import { AmountsHiddenContext } from "@/components/amount-text";
import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { Account } from "@/data/accounts-core";
import { takesPayoffPlan } from "@/data/payoff-plans";
import type { PayoffLine } from "@/data/payoff-plans";
import { formatFeeRate } from "@/domain/card-fee";
import { formatAmount, maskedAmount, minorUnitsFor, numberLocale } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import type { Language } from "@/i18n/languages";

/** Display only: neither figure moves the balance. */
export function DebtTerms({
    account,
    balance,
    exact,
    line,
}: {
    account: Account;
    balance: number;
    exact: boolean;
    line: PayoffLine | null;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const hidden = use(AmountsHiddenContext);
    const rate = account.interestRate;
    const live = line === null || line.endedOn !== null ? null : line;
    const date = live === null ? null : termsDate(live.targetDate, language);
    const parts = [
        rate === null || rate <= 0 ? null : t("debts.interest.perYear", { rate: formatFeeRate(rate, language) }),
        date === null ? null : t("debts.interest.payBackBy", { date }),
    ].filter((part) => part !== null);
    if (parts.length === 0) {
        return null;
    }

    const interest =
        exact && takesPayoffPlan(account, balance)
            ? monthlyInterest(balance, rate, minorUnitsFor(account.currency))
            : 0;
    const money = (amount: number) =>
        hidden ? maskedAmount(account.currency) : formatAmount(amount, account.currency, showCents, language);

    return (
        <View className="w-full items-center gap-1.5 pt-2">
            <Text className="text-subtitle text-muted tabular-nums">{parts.join(" · ")}</Text>
            {interest > 0 ? <Stat label={t("debts.interest.monthly")} value={`≈ ${money(interest)}`} /> : null}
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
