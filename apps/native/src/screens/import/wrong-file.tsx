import File01Icon from "@hugeicons-pro/core-stroke-rounded/File01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { MonoLabel } from "@/components/mono-label";
import { SettingsAction } from "@/components/settings/settings-action";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { IMPORT_APP_NAMES } from "@/domain/import-apps";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import type { MoneyManagerReadError } from "@/lib/money-manager-file";
import { useMoneyManagerSession } from "@/lib/money-manager-session";
import { notifyFailure } from "@/lib/notify";
import { emailSupport } from "@/lib/support-link";
import { SILENT } from "@/state/atom-command";
import { loadMoneyManagerBackupCommand } from "@/state/money-manager-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

import { useImportPaths } from "./paths";

const COPY = {
    damaged: ["mmImport.wrongFile.damaged", "mmImport.wrongFile.damagedBody"],
    newer: ["mmImport.wrongFile.newer", "mmImport.wrongFile.newerBody"],
    notBackup: ["mmImport.wrongFile.notBackup", "mmImport.wrongFile.notBackupBody"],
    notExport: ["mmImport.wrongFile.notExport", "mmImport.wrongFile.notExportBody"],
    realbyte: ["mmImport.wrongFile.realbyte", "mmImport.wrongFile.realbyteBody"],
} as const satisfies Record<MoneyManagerReadError["kind"], readonly [TranslationKey, TranslationKey]>;

export function MoneyManagerWrongFile() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const { paths } = useImportPaths();
    const { app, failure } = useMoneyManagerSession();
    const [busy, setBusy] = useState(false);
    const load = useAtomAction(
        loadMoneyManagerBackupCommand,
        {
            onFailure: () =>
                notifyFailure({ body: t("alerts.transfer.unreadableFile"), title: t("mmImport.wrongFile.eyebrow") }),
            onSettled: () => setBusy(false),
            onSuccess: (outcome) => {
                if (outcome.kind === "ready") {
                    router.replace(paths.overview);
                }
            },
        },
        SILENT
    );
    const kind = failure?.error.kind ?? "notBackup";
    const [titleKey, bodyKey] = COPY[kind];
    const appName = IMPORT_APP_NAMES[app];

    return (
        <SettingsScreen>
            <Stack.Screen options={{ title: appName }} />
            <View className="gap-2 pt-8">
                <MonoLabel className="text-tint">{t("mmImport.wrongFile.eyebrow")}</MonoLabel>
                <Text className="font-sans-bold text-foreground text-title leading-tight tracking-tight">
                    {t(titleKey, { app: appName })}
                </Text>
                <Text className="text-muted text-body pt-1 leading-snug">{t(bodyKey, { app: appName })}</Text>
            </View>
            {failure ? (
                <View className="border-border mt-6 flex-row items-center gap-2.5 border-y py-3.5">
                    <HugeiconsIcon color={colors.muted} icon={File01Icon} size={18} strokeWidth={1.9} />
                    <Text className="text-footnote text-foreground flex-1 font-mono" numberOfLines={1}>
                        {failure.fileName}
                    </Text>
                </View>
            ) : null}
            <View className="gap-1 pt-10">
                <SettingsAction
                    busy={busy}
                    busyLabel={t("mmImport.intro.reading")}
                    disabled={busy}
                    label={t("import.chooseDifferentFile")}
                    onPress={() => {
                        setBusy(true);
                        load({ db, source: null });
                    }}
                />
                {kind === "realbyte" ? (
                    <Pressable
                        accessibilityRole="link"
                        className="h-12 items-center justify-center active:opacity-60"
                        onPress={() => emailSupport(t("mmImport.sources.requestSubject"))}
                    >
                        <Text className="text-foreground text-callout font-sans-semibold">
                            {t("mmImport.wrongFile.tellUs")}
                        </Text>
                    </Pressable>
                ) : null}
            </View>
        </SettingsScreen>
    );
}
