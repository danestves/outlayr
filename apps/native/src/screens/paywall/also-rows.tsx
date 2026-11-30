import { View } from "react-native";

import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { FREE_ACCOUNTS, FREE_CURRENCIES, FREE_FILLED_PER_MONTH, FREE_INSTALLMENT_APPS } from "@/domain/pro-limits";
import { useTranslation } from "@/i18n/context";

export type TopBlock =
    | "accounts"
    | "autolog"
    | "currencies"
    | "first_entry"
    | "generic"
    | "installment_apps"
    | "onboarding"
    | "sync";

export type AlsoRow = "accounts" | "autolog" | "currencies" | "installments" | "sync";

export function alsoHeadingFor(block: TopBlock): "pro.also.all" | "pro.also.gives" {
    return block === "first_entry" || block === "generic" || block === "sync" ? "pro.also.gives" : "pro.also.all";
}

const FREE_COUNT = {
    accounts: FREE_ACCOUNTS,
    autolog: FREE_FILLED_PER_MONTH,
    currencies: FREE_CURRENCIES,
    installments: FREE_INSTALLMENT_APPS,
    sync: 0,
} as const satisfies Record<AlsoRow, number>;

const UNLIMITED = "\u221E";

export function AlsoRows({ block, rows }: { block: TopBlock; rows: readonly AlsoRow[] }) {
    const t = useTranslation();
    return (
        <View className="pt-5">
            <MonoLabel>{t(alsoHeadingFor(block))}</MonoLabel>
            <View className="border-foreground mt-2 border-t">
                {rows.map((row) => {
                    const title = t(`pro.also.${row}`);
                    const detail = t(`pro.also.${row}.detail`, { count: FREE_COUNT[row] });
                    return (
                        <View
                            accessibilityLabel={`${title}. ${detail}`}
                            accessible
                            className="border-border flex-row items-center gap-3 border-b py-2.5"
                            key={row}
                        >
                            <View className="flex-1">
                                <Text className="text-foreground text-subtitle">{title}</Text>
                                <Text className="text-muted text-footnote">{detail}</Text>
                            </View>
                            <Text className="text-income text-footnote font-mono">{UNLIMITED}</Text>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}
