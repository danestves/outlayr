import { useTranslation } from "@/i18n/context";
import { usePurchaseListener } from "@/lib/use-purchase-listener";

import type { useAutoLogSources as useIosAutoLogSources } from "./use-auto-log-sources";

export const useAutoLogSources: typeof useIosAutoLogSources = (_db, openGuide) => {
    const t = useTranslation();
    const [listener] = usePurchaseListener();

    return [
        {
            detail: t("onboarding.autoLog.bank.detail"),
            icon: "Wallet01",
            id: "purchaseListener",
            on: listener.enabled && listener.allowed.size > 0,
            onSetUp: () => openGuide("android"),
            title: t("nav.settings.wallet"),
            trigger: "notification_access",
        },
    ];
};
