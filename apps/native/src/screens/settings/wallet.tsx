import { useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { View } from "react-native";

import { LinkRow, SettingsSection } from "@/components/list/list-row";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { useDatabase } from "@/contexts/local-data-context";
import { onOffLabel } from "@/data/settings-core";
import { useWalletState } from "@/data/use-wallet-state";
import type { Database } from "@/db/client";
import { formatChargeDate, formatTime } from "@/domain/dates";
import type { LastWalletEntry } from "@/domain/meta-values";
import { useLanguage, useTranslation } from "@/i18n/context";

import { openShortcuts } from "./use-wallet-guide-launch";
import { HAS_SHARED_SHORTCUT, resolveWalletGuidePath } from "./wallet-guide";
import { CheckRow, LastEntry, ProofBlock } from "./wallet-parts";

export function Wallet() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { added, applePayOn: working, lastEntry, lastRunAt } = useWalletState(db);
    // `added` is only set by the shared link, so an older inline setup stays inline.
    const linked = HAS_SHARED_SHORTCUT && added;
    const guidePath = resolveWalletGuidePath(linked || (HAS_SHARED_SHORTCUT && !working));
    const openGuide = () => {
        router.push({ params: { path: guidePath }, pathname: "/settings/integrations/guide" });
    };

    const renderSetup = () => {
        if (working) {
            return (
                <>
                    <SettingsSection>
                        <CheckRow
                            detail={linked ? t("settings.wallet.shortcutName") : undefined}
                            title={t(onOffLabel(true))}
                        />
                    </SettingsSection>
                    <Proof db={db} lastEntry={lastEntry} lastRunAt={lastRunAt} />
                    <SettingsSection title={t("settings.wallet.setupSection")}>
                        <LinkRow
                            onPress={openGuide}
                            title={t(linked ? "settings.wallet.getAgain" : "settings.wallet.guide.row")}
                        />
                        <LinkRow onPress={openShortcuts} title={t("settings.wallet.open")} />
                    </SettingsSection>
                </>
            );
        }
        if (HAS_SHARED_SHORTCUT && !added) {
            return (
                <>
                    {lastEntry ? <LastEntry db={db} txId={lastEntry.txId} /> : null}
                    <View className="gap-5 pt-6">
                        <Text className="text-muted text-body leading-snug">{t("settings.wallet.lead")}</Text>
                        <Button className="rounded-full" fullWidth onPress={openGuide} size="md" variant="primary">
                            {t("settings.wallet.get")}
                        </Button>
                        <Text className="text-muted text-subtitle leading-snug">{t("settings.wallet.getDetail")}</Text>
                    </View>
                </>
            );
        }
        return (
            <>
                <Proof db={db} lastEntry={lastEntry} lastRunAt={lastRunAt} />
                <SettingsSection title={t("settings.wallet.stepsSection")}>
                    <LinkRow
                        detail={t(
                            linked ? "settings.wallet.automationDetail" : "settings.wallet.automationDetailInline"
                        )}
                        onPress={openGuide}
                        title={t(linked ? "settings.wallet.getAgain" : "settings.wallet.guide.row")}
                    />
                </SettingsSection>
                <View className="gap-2.5 pt-5">
                    <Button className="rounded-full" fullWidth onPress={openShortcuts} size="md" variant="primary">
                        {t("settings.wallet.open")}
                    </Button>
                </View>
                <ProofBlock detail={t("settings.wallet.tryIt")} title={t("settings.wallet.nothingYet")} />
            </>
        );
    };

    return <SettingsScreen>{renderSetup()}</SettingsScreen>;
}

function Proof({
    db,
    lastEntry,
    lastRunAt,
}: {
    db: Database;
    lastEntry: LastWalletEntry | null;
    lastRunAt: number | null;
}) {
    const t = useTranslation();
    if (lastEntry) {
        return <LastEntry db={db} txId={lastEntry.txId} />;
    }
    if (lastRunAt != null) {
        return <RanOnly at={lastRunAt} />;
    }
    return <Text className="text-muted text-body pt-6 leading-snug">{t("settings.wallet.lead")}</Text>;
}

function RanOnly({ at }: { at: number }) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { use24Hour } = useDisplaySettings().state;
    const when = `${formatChargeDate(new Date(at), undefined, language)} ${formatTime(new Date(at), use24Hour, language)}`;
    return <ProofBlock detail={t("settings.wallet.ranAt", { when })} title={t("settings.wallet.nothingLogged")} />;
}
