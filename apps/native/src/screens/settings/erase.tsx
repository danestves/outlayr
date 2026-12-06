import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { Alert, View } from "react-native";

import { LinkRow, SettingsSection } from "@/components/list/list-row";
import { MonoLabel } from "@/components/mono-label";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import type { EraseResidue, EraseScope } from "@/data/erase";
import { useTransactionCount } from "@/data/transactions";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { notifyFailure } from "@/lib/notify";
import { clearStoredPhotos } from "@/lib/photo-storage";
import { clearSpotlight } from "@/lib/spotlight";
import { useInDetailPane } from "@/navigation/list-detail";
import { SILENT } from "@/state/atom-command";
import { eraseDataCommand } from "@/state/lifecycle-commands";
import { useAtomAction } from "@/state/use-atom-action";

const RESIDUE: EraseResidue = { clearSpotlight, clearStoredPhotos };

export function EraseData() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const inDetailPane = useInDetailPane();
    const count = useTransactionCount(db);
    const eraseData = useAtomAction(
        eraseDataCommand,
        {
            onFailure: (cause) => {
                console.error("Erase failed", Cause.squash(cause));
                notifyFailure({
                    body: t("settings.erase.failedBody"),
                    title: t("settings.erase.failedTitle"),
                });
            },
            onSuccess: () => {
                // A detail pane has no screen to pop: it stays, with the counts it now shows.
                if (!inDetailPane) {
                    router.back();
                }
            },
        },
        SILENT
    );

    const confirm = (scope: EraseScope, title: TranslationKey, message: TranslationKey) => {
        Alert.alert(t(title), t(message), [
            { style: "cancel", text: t("common.cancel") },
            {
                onPress: () => eraseData({ db, residue: RESIDUE, scope }),
                style: "destructive",
                text: t("settings.erase.action"),
            },
        ]);
    };

    return (
        <SettingsScreen>
            <View className="gap-1 pt-6">
                <MonoLabel>{t("settings.erase.onThisDevice")}</MonoLabel>
                <Text className="font-sans-semibold text-foreground text-hero tabular-nums">{count}</Text>
                <Text className="text-muted text-subtitle">
                    {count === 1 ? t("settings.erase.transactionLogged") : t("settings.erase.transactionsLogged")}
                </Text>
            </View>

            <SettingsSection footer={t("settings.erase.footer")} title={t("settings.erase.section")}>
                <LinkRow
                    destructive
                    icon="Delete02"
                    onPress={() =>
                        confirm(
                            "transactions",
                            "settings.erase.confirmTransactionsTitle",
                            "settings.erase.confirmTransactionsBody"
                        )
                    }
                    title={t("settings.erase.transactionsOnly")}
                />
                <LinkRow
                    destructive
                    icon="Delete02"
                    onPress={() =>
                        confirm(
                            "everything",
                            "settings.erase.confirmEverythingTitle",
                            "settings.erase.confirmEverythingBody"
                        )
                    }
                    title={t("settings.erase.transactionsAndBudgets")}
                />
            </SettingsSection>
        </SettingsScreen>
    );
}
