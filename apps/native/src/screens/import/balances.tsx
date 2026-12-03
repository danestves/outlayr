import { writtenBalanceGaps } from "@outlayr/importer/plan";
import { View } from "react-native";

import { SettingsSection } from "@/components/list/list-row";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { IMPORT_APP_NAMES } from "@/domain/import-apps";
import { useTranslation } from "@/i18n/context";
import { appImportSession, useAppImportSession } from "@/lib/app-import-session";

import { ImportRow } from "./components/import-row";
import { accountTitle, money } from "./labels";

export function AppImportBalances() {
    const { draft } = useAppImportSession();
    const t = useTranslation();
    if (draft === null) {
        return <SettingsScreen>{null}</SettingsScreen>;
    }
    const appName = IMPORT_APP_NAMES[draft.source.app];

    return (
        <SettingsScreen>
            {writtenBalanceGaps(draft.snapshot, draft.analysis, draft.choices, draft.ledger).map((gap) => {
                const matched = draft.choices.matchBalances[gap.accountUid] !== false;
                return (
                    <SettingsSection key={gap.accountUid} title={accountTitle(draft, gap.accountUid)}>
                        <View className="border-border flex-row gap-4 border-b py-3.5">
                            <View className="flex-1 gap-1">
                                <Text className="text-muted text-subtitle">
                                    {t("appImport.balances.shows", { app: appName })}
                                </Text>
                                <Text className="font-sans-semibold text-foreground text-title tabular-nums">
                                    {money(gap.stored, gap.currency)}
                                </Text>
                            </View>
                            <View className="flex-1 gap-1">
                                <Text className="text-muted text-subtitle">{t("appImport.balances.sum")}</Text>
                                <Text className="font-sans-semibold text-foreground text-title tabular-nums">
                                    {money(gap.computed, gap.currency)}
                                </Text>
                            </View>
                        </View>
                        <ImportRow
                            detail={
                                matched
                                    ? t("appImport.balances.matchOn", {
                                          opening: money(gap.stored - gap.computed, gap.currency),
                                          stored: money(gap.stored, gap.currency),
                                      })
                                    : t("appImport.balances.matchOff", { computed: money(gap.computed, gap.currency) })
                            }
                            testID={`mm-balance-${gap.accountUid}`}
                            title={t("appImport.balances.match", { app: appName })}
                            toggle={{
                                onValueChange: (value) =>
                                    appImportSession.updateChoices((choices) => ({
                                        ...choices,
                                        matchBalances: { ...choices.matchBalances, [gap.accountUid]: value },
                                    })),
                                value: matched,
                            }}
                        />
                    </SettingsSection>
                );
            })}
        </SettingsScreen>
    );
}
