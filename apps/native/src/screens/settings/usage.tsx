import { useRouter } from "expo-router";
import { View } from "react-native";

import { LinkRow, SettingsSection } from "@/components/list/list-row";
import type { SettingsIconName } from "@/components/settings/settings-icons";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useAutologUsage } from "@/data/autolog-cap";
import { formatSentenceDate } from "@/domain/dates";
import { monthlyResetDate } from "@/domain/free-plan";
import { paywallHref } from "@/domain/paywall-trigger";
import { formatWait, projectLimit } from "@/domain/usage-limits";
import type { LimitBucket } from "@/domain/usage-limits";
import { proSellable, useProLocked } from "@/hooks/use-pro-locked";
import { useTickingNow, useUsageLimits } from "@/hooks/use-usage-limits";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import { useAuthSession } from "@/lib/auth-session";

export function Usage() {
    const { accountId } = useAuthSession();
    return accountId === null ? <SettingsScreen>{null}</SettingsScreen> : <UsageLimitsView />;
}

function UsageLimitsView() {
    const t = useTranslation();
    const { language } = useLanguage();
    const router = useRouter();
    const limits = useUsageLimits();
    const now = useTickingNow(true);
    const autolog = useAutologUsage(useDatabase());
    const locked = useProLocked();

    if (!limits) {
        return <SettingsScreen>{null}</SettingsScreen>;
    }

    const poolLeft = Math.max(0, autolog.cap - autolog.used);
    const reset = monthlyResetDate(now);
    const rows: { bucket: LimitBucket; icon: SettingsIconName; title: TranslationKey }[] = [
        { bucket: limits.receiptScan, icon: "Camera01", title: "settings.usage.receipts" },
        { bucket: limits.voiceEntry, icon: "Mic01", title: "settings.usage.voice" },
        { bucket: limits.enrichment, icon: "Sparkles", title: "settings.usage.suggestions" },
    ];
    if (limits.csvImport) {
        rows.push({ bucket: limits.csvImport, icon: "FileImport", title: "settings.usage.imports" });
    }

    return (
        <SettingsScreen>
            <View className="gap-2 pt-6">
                <Text className="text-foreground tracking-hero text-hero font-sans tabular-nums">
                    {locked ? (
                        <>
                            {poolLeft}
                            <Text className="text-muted text-title font-sans">
                                {` ${t("settings.usage.captures", { count: autolog.cap })}`}
                            </Text>
                        </>
                    ) : (
                        t("pro.value.unlimited")
                    )}
                </Text>
                <View className="flex-row justify-between gap-4">
                    <Text className="text-muted text-subtitle">{t("settings.usage.capturesKinds")}</Text>
                    {locked ? (
                        <Text className="text-muted text-subtitle tabular-nums">
                            {t("settings.usage.resets", {
                                date: formatSentenceDate(reset, language),
                            })}
                        </Text>
                    ) : null}
                </View>
            </View>

            {!limits.pro && proSellable() ? (
                <View className="border-border mt-4 border-t">
                    <LinkRow
                        icon="Sparkles"
                        onPress={() => router.push(paywallHref("usage"))}
                        title={t("pro.entry.title")}
                        value={t("pro.entry.value")}
                    />
                </View>
            ) : null}

            <SettingsSection title={t("settings.usage.thisHour")}>
                {rows.map((row) => {
                    const projection = projectLimit(row.bucket, now);
                    return (
                        <LinkRow
                            detail={
                                projection.fullAt === null
                                    ? undefined
                                    : t("settings.usage.fullIn", { time: formatWait(projection.fullAt - now) })
                            }
                            icon={row.icon}
                            key={row.title}
                            title={t(row.title)}
                            value={`${projection.left} / ${projection.capacity}`}
                        />
                    );
                })}
            </SettingsSection>
        </SettingsScreen>
    );
}
