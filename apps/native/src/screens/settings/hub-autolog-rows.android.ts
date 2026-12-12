import { useRouter } from "expo-router";

import { onOffLabel } from "@/data/settings-core";
import { useBankEntry } from "@/hooks/use-bank-overview";
import { useTranslation } from "@/i18n/context";
import { usePurchaseListener } from "@/lib/use-purchase-listener";

import type { HubAutologRow, useHubAutologRows as useIosHubAutologRows } from "./hub-autolog-rows";

export const useHubAutologRows: typeof useIosHubAutologRows = () => {
    const router = useRouter();
    const t = useTranslation();
    const [listener] = usePurchaseListener();
    const banks = useBankEntry();
    const walletOn = listener.enabled && listener.allowed.size > 0;
    const rows: HubAutologRow[] = [
        {
            key: "wallet",
            on: walletOn,
            props: {
                icon: "Wallet01",
                onPress: () => router.push("/settings/integrations/wallet"),
                title: t("nav.settings.wallet"),
                value: t(onOffLabel(walletOn)),
                valueTone: walletOn ? "positive" : undefined,
            },
        },
    ];
    if (banks.shown) {
        rows.push({
            key: "banks",
            on: banks.accounts > 0,
            props: {
                icon: "Landmark",
                onPress: () => router.push("/settings/integrations/banks"),
                title: t("nav.settings.banks"),
                value: banks.accounts > 0 ? String(banks.accounts) : undefined,
                valueTone: banks.accounts > 0 ? "positive" : undefined,
            },
        });
    }
    return rows;
};
