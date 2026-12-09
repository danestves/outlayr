import { View } from "react-native";

import { AccountPickMark } from "@/components/account-pick-mark";
import { Text } from "@/components/text";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";

import type { FeatureIconName } from "./paywall-icons";
import { FeatureIcon } from "./paywall-icons";
import { PAYWALL } from "./paywall-palette";

interface FeatureRowCopy {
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

const KEEP_MARK = 26;
const KEEP_MARK_OVERLAP = -8;

/** The first row on the onboarding offer: the accounts Pro would keep, drawn as their own marks. */
export function KeepRow({
    detail,
    domains,
    title,
}: {
    detail: string;
    domains: readonly (string | null)[];
    title: string;
}) {
    const [first, second] = domains;
    return (
        <View accessibilityLabel={`${title}. ${detail}`} accessible style={{ flexDirection: "row", gap: 14 }}>
            <View
                style={{
                    alignItems: "center",
                    flexDirection: "row",
                    height: 40,
                    justifyContent: "center",
                    width: 40,
                }}
            >
                {first === undefined ? null : <AccountPickMark domain={first} muted={PAYWALL.muted} size={KEEP_MARK} />}
                {second === undefined ? null : (
                    <View style={{ marginLeft: KEEP_MARK_OVERLAP }}>
                        <AccountPickMark domain={second} muted={PAYWALL.muted} size={KEEP_MARK} />
                    </View>
                )}
            </View>
            <View style={{ flex: 1, justifyContent: "center" }}>
                <Text className="font-sans-bold text-[15.5px] leading-[20px]" style={{ color: PAYWALL.ink }}>
                    {title}
                </Text>
                <Text className="text-[13px] leading-[18px]" style={{ color: PAYWALL.muted }}>
                    {detail}
                </Text>
            </View>
        </View>
    );
}
