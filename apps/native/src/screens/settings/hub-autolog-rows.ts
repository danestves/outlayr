import { useRouter } from "expo-router";
import type { ComponentProps } from "react";

import type { LinkRow } from "@/components/list/list-row";
import { onOffLabel } from "@/data/settings-core";
import { useWalletState } from "@/data/use-wallet-state";
import type { Database } from "@/db/client";
import { formatSentenceDate } from "@/domain/dates";
import { useBankEntry } from "@/hooks/use-bank-overview";
import { useLanguage, useTranslation } from "@/i18n/context";
import { TRIGGERS_IN_SHORTCUTS } from "@/lib/wallet-shortcut";

export interface HubAutologRow {
    readonly key: string;
    readonly on: boolean;
    readonly props: ComponentProps<typeof LinkRow>;
}

export function useHubAutologRows(db: Database): readonly HubAutologRow[] {
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const { applePayOn, lastEntry, lastNotification, lastRunAt } = useWalletState(db);
    const banks = useBankEntry();
    const lastUsed = (at: number | undefined) =>
        at === undefined
            ? undefined
            : t("settings.wallet.lastTap", { when: formatSentenceDate(new Date(at), language) });
    const rows: HubAutologRow[] = [
        {
            key: "wallet",
            on: applePayOn,
            props: {
                detail: applePayOn ? lastUsed(lastRunAt ?? lastEntry?.at) : undefined,
                icon: "Wallet01",
                onPress: () => router.push("/settings/integrations/wallet"),
                title: t("nav.settings.wallet"),
                value: t(onOffLabel(applePayOn)),
                valueTone: applePayOn ? "positive" : undefined,
            },
        },
    ];
    if (TRIGGERS_IN_SHORTCUTS) {
        rows.push({
            key: "bank",
            on: lastNotification != null,
            props: {
                detail: lastUsed(lastNotification?.at),
                icon: "Bank",
                onPress: () => router.push("/settings/integrations/bank"),
                title: t("settings.wallet.bankSection"),
                value: t(onOffLabel(lastNotification != null)),
                valueTone: lastNotification == null ? undefined : "positive",
            },
        });
    }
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
}
