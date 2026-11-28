import { isPerson } from "@outlayr/money/account-kind";
import { isInstallmentAppAccount } from "@outlayr/money/institution-map";
import { View } from "react-native";

import { AccountTile } from "@/components/account-tile";
import { MonoLabel } from "@/components/mono-label";
import { SegmentMeter } from "@/components/segment-meter";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useAccounts } from "@/data/accounts";
import type { Account } from "@/data/accounts-core";
import type { PaywallTrigger } from "@/domain/paywall-trigger";
import { FREE_ACCOUNTS, FREE_CURRENCIES, FREE_INSTALLMENT_APPS } from "@/domain/pro-limits";
import { useTranslation } from "@/i18n/context";

const SHOWN_ACCOUNTS = 4;

export type AccountTrigger = Extract<typeof PaywallTrigger.Type, "accounts" | "currencies" | "installment_apps">;

/** The accounts the limit counts, and the line that says how close to it the user is. */
export function useAccountLimit(trigger: AccountTrigger) {
    const t = useTranslation();
    const all = useAccounts(useDatabase());
    const rows = all.filter((account) => !isPerson(account));
    const installmentApps = trigger === "installment_apps";
    const listed =
        trigger === "accounts"
            ? all.filter((account) => !isInstallmentAppAccount(account))
            : rows.filter((account) => isInstallmentAppAccount(account) === installmentApps);
    const title =
        trigger === "currencies"
            ? t("pro.top.currencies.title")
            : t(installmentApps ? "pro.top.installments" : "pro.top.accounts", {
                  count: listed.length,
                  limit: installmentApps ? FREE_INSTALLMENT_APPS : FREE_ACCOUNTS,
              });
    return { listed, title };
}

export function AccountLimitList({ listed, trigger }: { listed: readonly Account[]; trigger: AccountTrigger }) {
    const t = useTranslation();
    return (
        <>
            {trigger === "accounts" ? (
                <View className="pt-4">
                    <SegmentMeter filled={Math.min(FREE_ACCOUNTS, listed.length)} segments={FREE_ACCOUNTS} />
                </View>
            ) : null}
            <View className="border-border mt-4 border-t">
                {listed.slice(0, SHOWN_ACCOUNTS).map((account) => (
                    <View className="border-border flex-row items-center gap-3 border-b py-2.5" key={account.id}>
                        <AccountTile account={account} size={32} />
                        <Text className="text-foreground text-subtitle flex-1" numberOfLines={1}>
                            {account.name}
                        </Text>
                        <Text className="text-muted text-footnote font-mono">
                            {isPerson(account) ? t("pro.account.person") : account.currency}
                        </Text>
                    </View>
                ))}
            </View>
            {trigger === "currencies" ? (
                <Text className="text-muted text-footnote pt-3">
                    {t("pro.top.currencies.note", { count: FREE_CURRENCIES })}
                </Text>
            ) : null}
        </>
    );
}

export function AccountTop({ trigger }: { trigger: AccountTrigger }) {
    const t = useTranslation();
    const { listed, title } = useAccountLimit(trigger);
    return (
        <View className="pt-2">
            <MonoLabel>{t("pro.eyebrow")}</MonoLabel>
            <Text className="text-foreground text-title font-sans-semibold pt-2 tracking-tight">{title}</Text>
            <AccountLimitList listed={listed} trigger={trigger} />
        </View>
    );
}
