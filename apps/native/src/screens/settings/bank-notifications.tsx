import { useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";

import { LinkRow, SettingsSection } from "@/components/list/list-row";
import { SettingsScreen } from "@/components/settings/settings-screen";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { onOffLabel } from "@/data/settings-core";
import { useWalletState } from "@/data/use-wallet-state";
import { useTranslation } from "@/i18n/context";

import { openShortcuts } from "./use-wallet-guide-launch";
import { CheckRow, ProofBlock } from "./wallet-parts";

const LINE_BREAKS = /\s*\n\s*/g;

export function BankNotifications() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { lastNotification } = useWalletState(db);
    const openGuide = () => {
        router.push({ params: { path: "bank" }, pathname: "/settings/integrations/guide" });
    };

    const body = lastNotification ? (
        <>
            <SettingsSection>
                <CheckRow detail={t("settings.wallet.bankShortcutName")} title={t(onOffLabel(true))} />
            </SettingsSection>
            <ProofBlock
                detail={lastNotification.text.replaceAll(LINE_BREAKS, " · ")}
                label={t("settings.wallet.lastNotification")}
                title={lastNotification.amountText ?? t("settings.wallet.notificationUnread")}
            />
            <SettingsSection footer={t("settings.wallet.bankFooter")} title={t("settings.wallet.setupSection")}>
                <LinkRow onPress={openShortcuts} title={t("settings.wallet.open")} />
                <LinkRow onPress={openGuide} title={t("settings.wallet.bankGet")} />
            </SettingsSection>
        </>
    ) : (
        <>
            <Text className="text-muted text-body pt-6 leading-snug">{t("settings.wallet.bankLead")}</Text>
            <Button className="mt-5 rounded-full" fullWidth onPress={openGuide} size="md" variant="primary">
                {t("settings.wallet.bankGet")}
            </Button>
            <Text className="text-muted text-subtitle pt-2 leading-snug">{t("settings.wallet.bankFooter")}</Text>
        </>
    );

    return <SettingsScreen>{body}</SettingsScreen>;
}
