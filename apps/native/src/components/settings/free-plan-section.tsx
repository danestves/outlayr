import ArrowUpRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowUpRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";

import { SettingsSection } from "@/components/list/list-row";
import { SegmentMeter } from "@/components/segment-meter";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccounts } from "@/data/accounts";
import { useAutologUsage } from "@/data/autolog-cap";
import { useCategoryBudgetCount } from "@/data/budgets";
import { useNow } from "@/data/use-now";
import { formatSentenceDate } from "@/domain/dates";
import { meterFill, monthlyResetDate } from "@/domain/free-plan";
import { paywallHref } from "@/domain/paywall-trigger";
import {
    countedCurrenciesUsed,
    FREE_ACCOUNTS,
    FREE_BUDGETS,
    FREE_CURRENCIES,
    FREE_FILLED_PER_MONTH,
} from "@/domain/pro-limits";
import { useFreeAccountsUsed } from "@/hooks/use-pro-gate";
import { useProLocked } from "@/hooks/use-pro-locked";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useAuthSession } from "@/lib/auth-session";
import { useColors } from "@/theme/use-colors";

export function LimitRow({
    detail,
    label,
    limit,
    onPress,
    segments,
    used,
}: {
    detail?: string;
    label: string;
    limit: number;
    onPress?: () => void;
    segments: number;
    used: number;
}) {
    const { full, filled } = meterFill(used, limit, segments);
    const body = (
        <View className="border-border flex-row items-center gap-3 border-b py-3.5">
            <View className="flex-1">
                <Text className="text-body text-foreground">{label}</Text>
                {detail ? <Text className="text-muted text-subtitle">{detail}</Text> : null}
            </View>
            <View className="w-24">
                <SegmentMeter filled={filled} full={full} segments={segments} />
            </View>
            <Text
                className={`text-body w-14 text-right font-mono tabular-nums ${full ? "text-tint" : "text-foreground"}`}
            >
                {`${used}/${limit}`}
            </Text>
        </View>
    );
    if (onPress === undefined) {
        return body;
    }
    return (
        <Pressable accessibilityRole="button" className="active:opacity-60" onPress={onPress}>
            {body}
        </Pressable>
    );
}

export function FreePlanSection() {
    const db = useDatabase();
    const t = useTranslation();
    const { language } = useLanguage();
    const router = useRouter();
    const colors = useColors();
    const locked = useProLocked();
    const { accountId } = useAuthSession();
    const accountsUsed = useFreeAccountsUsed() ?? 0;
    const pool = useAutologUsage(db);
    const currencyUsed = countedCurrenciesUsed(useAccounts(db));
    const budgetUsed = useCategoryBudgetCount(db);
    const now = useNow();
    if (!locked) {
        return null;
    }
    const reset = formatSentenceDate(monthlyResetDate(now), language);
    const cta = (
        <Pressable
            accessibilityRole="link"
            className="flex-row items-center gap-1 active:opacity-60"
            onPress={() => router.push(paywallHref("free_plan"))}
        >
            <Text className="text-tint text-subtitle font-sans-semibold">{t("settings.freePlan.cta")}</Text>
            <HugeiconsIcon color={colors.tint} icon={ArrowUpRight01Icon} size={14} strokeWidth={2.2} />
        </Pressable>
    );
    return (
        <SettingsSection accessory={cta} title={t("settings.freePlan.title")}>
            <LimitRow
                label={t("settings.freePlan.accounts")}
                limit={FREE_ACCOUNTS}
                segments={FREE_ACCOUNTS}
                used={accountsUsed}
            />
            <LimitRow
                detail={t("settings.usage.resets", { date: reset })}
                label={t("settings.freePlan.pool")}
                limit={FREE_FILLED_PER_MONTH}
                onPress={accountId === null ? undefined : () => router.push("/settings/usage")}
                segments={10}
                used={pool.used}
            />
            <LimitRow
                label={t("settings.freePlan.currencies")}
                limit={FREE_CURRENCIES}
                segments={FREE_CURRENCIES}
                used={currencyUsed}
            />
            <LimitRow
                label={t("settings.freePlan.budgets")}
                limit={FREE_BUDGETS}
                segments={FREE_BUDGETS}
                used={budgetUsed}
            />
        </SettingsSection>
    );
}
