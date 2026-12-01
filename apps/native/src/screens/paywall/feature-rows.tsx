import { View } from "react-native";

import { Text } from "@/components/text";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";

import type { FeatureIconName } from "./paywall-icons";
import { FeatureIcon } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";

export interface FeatureRowCopy {
    detail: TranslationKey;
    icon: FeatureIconName;
    title: TranslationKey;
}

export const PRO_ROWS = [
    { detail: "pro.v2.row.everyPhone.detail", icon: "sync", title: "pro.v2.row.everyPhone" },
    { detail: "pro.v2.row.autolog.detail", icon: "autolog", title: "pro.v2.row.autolog" },
    { detail: "pro.v2.row.captures.detail", icon: "captures", title: "pro.v2.row.captures" },
    { detail: "pro.v2.row.accounts.detail", icon: "currencies", title: "pro.v2.row.accounts" },
] as const satisfies readonly FeatureRowCopy[];

export const BANKING_ROWS = [
    { detail: "pro.v2.row.bank.detail", icon: "bank", title: "pro.v2.row.bank" },
    { detail: "pro.v2.row.everyPhone.detail", icon: "sync", title: "pro.v2.row.everyPhone" },
    { detail: "pro.v2.row.bankAll.detail", icon: "autolog", title: "pro.v2.row.bankAll" },
    { detail: "pro.v2.row.accounts.detail", icon: "currencies", title: "pro.v2.row.accounts" },
] as const satisfies readonly FeatureRowCopy[];

export const ADDON_ROWS = [
    { detail: "pro.v2.row.addonAccounts.detail", icon: "bank", title: "pro.v2.row.addonAccounts" },
    { detail: "pro.v2.row.addonKeeps.detail", icon: "keeps", title: "pro.v2.row.addonKeeps" },
    { detail: "pro.v2.row.addonStop.detail", icon: "stop", title: "pro.v2.row.addonStop" },
] as const satisfies readonly FeatureRowCopy[];

export function FeatureRow({ detail, dimmed = false, icon, title }: FeatureRowCopy & { dimmed?: boolean }) {
    const t = useTranslation();
    const heading = t(title);
    const line = t(detail);
    return (
        <View
            accessibilityLabel={`${heading}. ${line}`}
            accessible
            style={{ flexDirection: "row", gap: 14, opacity: dimmed ? 0.45 : 1 }}
        >
            <FeatureIcon name={icon} size={40} />
            <View style={{ flex: 1, justifyContent: "center" }}>
                <Text className="font-sans-bold text-[15.5px] leading-[20px]" style={{ color: PAYWALL.ink }}>
                    {heading}
                </Text>
                <Text className="text-[13px] leading-[18px]" style={{ color: PAYWALL.muted }}>
                    {line}
                </Text>
            </View>
        </View>
    );
}
