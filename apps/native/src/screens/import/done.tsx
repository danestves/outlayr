import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import type { BalanceCheck } from "@outlayr/importer/types";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";

import { CategoryIconTile } from "@/components/category-icon-tile";
import { SettingsSection } from "@/components/list/list-row";
import { SettingsAction } from "@/components/settings/settings-action";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { tc } from "@/domain/app-import/count-labels";
import { flyleafDate } from "@/domain/flyleaf";
import { IMPORT_APP_EXPORTS_BALANCES, IMPORT_APP_NAMES } from "@/domain/import-apps";
import { useLanguage, useTranslation } from "@/i18n/context";
import { appImportSession, useAppImportSession } from "@/lib/app-import-session";
import { useOnUnmount } from "@/lib/lifecycle";
import { notifyFailure } from "@/lib/notify";
import { undoAppImportCommand } from "@/state/app-import-commands";
import { SILENT } from "@/state/atom-command";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

import { ImportRow } from "./components/import-row";
import { ImportHero } from "./components/parts";
import { money } from "./labels";
import { useImportPaths } from "./paths";
import { useHardwareBack } from "./use-hardware-back";

const CHECKS_SHOWN = 5;

/** Mismatches first: those are the rows the person has to look at. */
function ordered(checks: readonly BalanceCheck[]): BalanceCheck[] {
    return [...checks].sort(
        (a, b) => Number(a.matches) - Number(b.matches) || Math.abs(b.balance) - Math.abs(a.balance)
    );
}

export function AppImportDone() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const { language } = useLanguage();
    const { onboarding } = useImportPaths();
    const { result } = useAppImportSession();
    const [undoing, setUndoing] = useState(false);
    // Reset only once the screen is gone: a reset while it still shows leaves it blank if navigation stalls.
    useOnUnmount(appImportSession.reset);
    const leave = () => {
        router.dismissAll();
        router.navigate(onboarding ? "/onboarding/auto-log" : "/");
    };
    useHardwareBack(leave);
    const undo = useAtomAction(
        undoAppImportCommand,
        {
            onFailure: () => notifyFailure({ title: t("appImport.undo.failed") }),
            onSettled: () => setUndoing(false),
            onSuccess: () => router.dismissAll(),
        },
        SILENT
    );
    if (result === null) {
        return <SettingsScreen>{null}</SettingsScreen>;
    }
    const { checks, record } = result;
    const app = record.app ?? "moneyManager";
    const appName = IMPORT_APP_NAMES[app];
    const exportsBalances = IMPORT_APP_EXPORTS_BALANCES[app];
    const off = checks.filter((check) => !check.matches).length;
    const shown = ordered(checks).slice(0, CHECKS_SHOWN);
    const entries = record.transactionIds.length + record.transferIds.length;

    const confirmUndo = () => {
        Alert.alert(t("appImport.undo.title"), t("appImport.undo.body"), [
            { style: "cancel", text: t("common.cancel") },
            {
                onPress: () => {
                    setUndoing(true);
                    undo({ db });
                },
                style: "destructive",
                text: t("appImport.undo.confirm"),
            },
        ]);
    };

    return (
        <SettingsScreen>
            <Stack.Screen options={{ title: appName }} />
            <ImportHero
                caption={[
                    tc(t, "appImport.count.accounts", Object.keys(record.accountKeys).length),
                    tc(t, "appImport.count.categories", record.categoryIds.length),
                    tc(t, "appImport.count.budgets", record.budgetIds.length),
                ].join(", ")}
                eyebrow={t("appImport.done.eyebrow", { date: flyleafDate(new Date(record.importedAt), language) })}
                eyebrowTone="tint"
                value={tc(t, "appImport.count.entries", entries)}
            />
            {checks.length > 0 ? (
                <SettingsSection
                    title={
                        off === 0
                            ? tc(t, "appImport.done.allMatch", checks.length)
                            : t("appImport.done.someOff", { shown: String(off) })
                    }
                >
                    {shown.map((check) => (
                        <ImportRow
                            detail={checkDetail(check, t, appName, exportsBalances)}
                            key={check.accountId}
                            leading={
                                <CategoryIconTile
                                    color={check.color ?? colors.foreground}
                                    icon={check.icon}
                                    size={32}
                                />
                            }
                            title={check.name}
                            value={money(check.balance, check.currency)}
                        />
                    ))}
                    {checks.length > CHECKS_SHOWN ? (
                        <View className="border-border flex-row items-center gap-2 border-b py-3">
                            <HugeiconsIcon color={colors.income} icon={Tick02Icon} size={16} strokeWidth={2.4} />
                            <Text className="text-muted text-subtitle">
                                {tc(t, "appImport.done.more", checks.length - CHECKS_SHOWN)}
                            </Text>
                        </View>
                    ) : null}
                </SettingsSection>
            ) : null}
            <View className="gap-2 pt-10">
                <SettingsAction
                    busy={false}
                    busyLabel=""
                    disabled={undoing}
                    label={onboarding ? t("common.continue") : t("appImport.done.openLog")}
                    onPress={leave}
                />
                <Pressable
                    accessibilityRole="button"
                    className="h-12 items-center justify-center active:opacity-60"
                    disabled={undoing}
                    onPress={confirmUndo}
                    testID="mm-undo"
                >
                    <Text className="text-danger text-callout font-sans-semibold">{t("appImport.undo.action")}</Text>
                </Pressable>
            </View>
        </SettingsScreen>
    );
}

function checkDetail(
    check: BalanceCheck,
    t: ReturnType<typeof useTranslation>,
    app: string,
    exportsBalances: boolean
): string {
    if (!check.matches) {
        return t(exportsBalances ? "appImport.done.shows" : "appImport.done.statedShows", {
            amount: money(check.expected, check.currency),
            app,
        });
    }
    if (check.adjusted) {
        return t("appImport.done.adjusted");
    }
    return exportsBalances ? t("appImport.done.matches", { app }) : t("appImport.done.statedMatches");
}
