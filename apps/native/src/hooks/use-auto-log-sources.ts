import type { SettingsIconName } from "@/components/settings/settings-icons";
import { useWalletState } from "@/data/use-wallet-state";
import type { Database } from "@/db/client";
import { useTranslation } from "@/i18n/context";
import type { AutologTrigger } from "@/lib/autolog-events";
import { TRIGGERS_IN_SHORTCUTS } from "@/lib/wallet-shortcut";

export interface AutoLogSource {
    detail: string;
    icon: SettingsIconName;
    id: string;
    on: boolean;
    onSetUp?: () => void;
    title: string;
    trigger?: AutologTrigger;
}

type AutoLogGuide = "wallet" | "bank" | "android";

const SIRI_PHRASE = "“Log an expense in Outlayr”";

export function useAutoLogSources(db: Database, openGuide: (guide: AutoLogGuide) => void): AutoLogSource[] {
    const t = useTranslation();
    const { applePayOn, lastNotification } = useWalletState(db);

    const siri: AutoLogSource = { detail: SIRI_PHRASE, icon: "Mic01", id: "siri", on: true, title: "Siri" };
    const sources: AutoLogSource[] = [
        {
            detail: t("onboarding.autoLog.applePay.detail"),
            icon: "Wallet01",
            id: "applePay",
            on: applePayOn,
            onSetUp: () => openGuide("wallet"),
            title: t("nav.settings.wallet"),
            trigger: "wallet_shortcut",
        },
    ];
    if (TRIGGERS_IN_SHORTCUTS) {
        sources.push({
            detail: t("onboarding.autoLog.bank.detail"),
            icon: "Bank",
            id: "bank",
            on: lastNotification != null,
            onSetUp: () => openGuide("bank"),
            title: t("settings.wallet.bankSection"),
            trigger: "bank_shortcut",
        });
    }
    return [...sources, siri];
}
