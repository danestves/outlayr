import type { ImportApp } from "@outlayr/importer/import-app";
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
import { useAppImportSession } from "@/lib/app-import-session";
import { notifyFailure } from "@/lib/notify";
import { loadAppImportBackupCommand } from "@/state/app-import-commands";
import { SILENT } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";

import { SourceLogo } from "./components/parts";
import { useImportPaths } from "./paths";

const STEPS: Record<ImportApp, readonly (readonly [string, TranslationKey])[]> = {
    moneyManager: [
        ["01", "appImport.intro.step1"],
        ["02", "appImport.intro.step2"],
        ["03", "appImport.intro.step3"],
    ],
    rial: [
        ["01", "appImport.intro.rial.step1"],
        ["02", "appImport.intro.rial.step2"],
        ["03", "appImport.intro.rial.step3"],
    ],
    tuCaja: [
        ["01", "appImport.intro.tuCaja.step1"],
        ["02", "appImport.intro.tuCaja.step2"],
        ["03", "appImport.intro.tuCaja.step3"],
    ],
    bluecoins: [
        ["01", "appImport.intro.bluecoins.step1"],
        ["02", "appImport.intro.bluecoins.step2"],
        ["03", "appImport.intro.bluecoins.step3"],
    ],
    moneyPro: [
        ["01", "appImport.intro.moneyPro.step1"],
        ["02", "appImport.intro.moneyPro.step2"],
        ["03", "appImport.intro.moneyPro.step3"],
    ],
};

const HEADING: Record<
    ImportApp,
    { choose: TranslationKey; detail: TranslationKey; fileHint: TranslationKey; title: TranslationKey }
> = {
    moneyManager: {
        choose: "appImport.intro.choose",
        detail: "appImport.intro.detail",
        fileHint: "appImport.intro.fileHint",
        title: "appImport.intro.title",
    },
    rial: {
        choose: "appImport.intro.rial.choose",
        detail: "appImport.intro.rial.detail",
        fileHint: "appImport.intro.rial.fileHint",
        title: "appImport.intro.rial.title",
    },
    tuCaja: {
        choose: "appImport.intro.chooseFile",
        detail: "appImport.intro.tuCaja.detail",
        fileHint: "appImport.intro.tuCaja.fileHint",
        title: "appImport.intro.tuCaja.title",
    },
    bluecoins: {
        choose: "appImport.intro.chooseFile",
        detail: "appImport.intro.bluecoins.detail",
        fileHint: "appImport.intro.bluecoins.fileHint",
        title: "appImport.intro.bluecoins.title",
    },
    moneyPro: {
        choose: "appImport.intro.chooseFile",
        detail: "appImport.intro.moneyPro.detail",
        fileHint: "appImport.intro.moneyPro.fileHint",
        title: "appImport.intro.moneyPro.title",
    },
};

export function AppImportIntro() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { app } = useAppImportSession();
    const { paths } = useImportPaths();
    const [busy, setBusy] = useState(false);
    const heading = HEADING[app];
    const load = useAtomAction(
        loadAppImportBackupCommand,
        {
            onFailure: () =>
                notifyFailure({ body: t("alerts.transfer.unreadableFile"), title: t("appImport.wrongFile.eyebrow") }),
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
                    busyLabel={t("appImport.intro.reading")}
                    disabled={busy}
                    label={t(heading.choose)}
                    onPress={choose}
                />
            </View>
        </SettingsScreen>
    );
}
