import type { ImportApp } from "@outlayr/money/money-manager/import-app";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { SettingsAction } from "@/components/settings/settings-action";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { IMPORT_APP_NAMES } from "@/domain/import-apps";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { useMoneyManagerSession } from "@/lib/money-manager-session";
import { notifyFailure } from "@/lib/notify";
import { SILENT } from "@/state/atom-command";
import { loadMoneyManagerBackupCommand } from "@/state/money-manager-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { SourceLogo } from "./components/parts";
import { useImportPaths } from "./paths";

const STEPS: Record<ImportApp, readonly (readonly [string, TranslationKey])[]> = {
    moneyManager: [
        ["01", "mmImport.intro.step1"],
        ["02", "mmImport.intro.step2"],
        ["03", "mmImport.intro.step3"],
    ],
    rial: [
        ["01", "mmImport.intro.rial.step1"],
        ["02", "mmImport.intro.rial.step2"],
        ["03", "mmImport.intro.rial.step3"],
    ],
    tuCaja: [
        ["01", "mmImport.intro.tuCaja.step1"],
        ["02", "mmImport.intro.tuCaja.step2"],
        ["03", "mmImport.intro.tuCaja.step3"],
    ],
};

const HEADING: Record<
    ImportApp,
    { choose: TranslationKey; detail: TranslationKey; fileHint: TranslationKey; title: TranslationKey }
> = {
    moneyManager: {
        choose: "mmImport.intro.choose",
        detail: "mmImport.intro.detail",
        fileHint: "mmImport.intro.fileHint",
        title: "mmImport.intro.title",
    },
    rial: {
        choose: "mmImport.intro.rial.choose",
        detail: "mmImport.intro.rial.detail",
        fileHint: "mmImport.intro.rial.fileHint",
        title: "mmImport.intro.rial.title",
    },
    tuCaja: {
        choose: "mmImport.intro.chooseFile",
        detail: "mmImport.intro.tuCaja.detail",
        fileHint: "mmImport.intro.tuCaja.fileHint",
        title: "mmImport.intro.tuCaja.title",
    },
};

export function MoneyManagerIntro() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { app } = useMoneyManagerSession();
    const { paths } = useImportPaths();
    const [busy, setBusy] = useState(false);
    const heading = HEADING[app];
    const load = useAtomAction(
        loadMoneyManagerBackupCommand,
        {
            onFailure: () =>
                notifyFailure({ body: t("alerts.transfer.unreadableFile"), title: t("mmImport.wrongFile.eyebrow") }),
            onSettled: () => setBusy(false),
            onSuccess: (outcome) => {
                if (outcome.kind === "ready") {
                    router.push(paths.overview);
                } else if (outcome.kind === "failed") {
                    router.push(paths.wrongFile);
                }
            },
        },
        SILENT
    );

    const choose = () => {
        setBusy(true);
        load({ db, source: null });
    };

    return (
        <SettingsScreen>
            <Stack.Screen options={{ title: IMPORT_APP_NAMES[app] }} />
            <View className="flex-row items-center gap-3.5 pt-6">
                <SourceLogo size={56} source={app} />
                <View className="flex-1 gap-0.5">
                    <Text className="font-sans-bold text-foreground text-title tracking-tight">{t(heading.title)}</Text>
                    <Text className="text-muted text-subtitle">{t(heading.detail)}</Text>
                </View>
            </View>
            <View className="border-border mt-6 border-b">
                {STEPS[app].map(([number, key]) => (
                    <View className="border-border flex-row items-start gap-4 border-t py-4" key={number}>
                        <Text className="text-tint text-subtitle pt-0.5 font-mono tracking-wide">{number}</Text>
                        <Text className="text-body font-sans-medium text-foreground flex-1 leading-snug">{t(key)}</Text>
                    </View>
                ))}
            </View>
            <Text className="text-muted text-footnote pt-3 font-mono">{t(heading.fileHint)}</Text>
            <View className="pt-10">
                <SettingsAction
                    busy={busy}
                    busyLabel={t("mmImport.intro.reading")}
                    disabled={busy}
                    label={t(heading.choose)}
                    onPress={choose}
                />
            </View>
        </SettingsScreen>
    );
}
