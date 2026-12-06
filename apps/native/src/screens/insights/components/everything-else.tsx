import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Pressable, View } from "react-native";

import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { WidgetCard } from "@/components/widget-card";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

export interface EverythingRow {
    id: string;
    label: string;
    onPress: () => void;
    tone?: "danger" | "income";
    value?: string;
}

function Row({ last, row, wide }: { last: boolean; row: EverythingRow; wide: boolean }) {
    const colors = useColors();
    const stacked = useAccessibilityTextSize();
    return (
        <Pressable
            accessibilityRole="button"
            className={cn(
                "border-border flex-row items-center gap-3 active:opacity-60",
                wide ? "min-h-10 py-2" : "py-3.5",
                !last && "border-b"
            )}
            onPress={row.onPress}
        >
            <View className={cn("flex-1", stacked ? "gap-0.5" : "flex-row items-center justify-between gap-3")}>
                <Text
                    className={cn(
                        "shrink",
                        wide ? "text-subtitle text-foreground" : "font-sans-medium text-body text-foreground"
                    )}
                    numberOfLines={stacked ? 2 : 1}
                >
                    {row.label}
                </Text>
                {row.value ? (
                    <Text
                        className={cn(
                            "tabular-nums",
                            wide ? "text-body text-foreground" : "text-caption text-muted",
                            wide && row.tone === "income" && "text-income",
                            wide && row.tone === "danger" && "text-danger"
                        )}
                        numberOfLines={1}
                    >
                        {row.value}
                    </Text>
                ) : null}
            </View>
            <HugeiconsIcon color={colors.muted} icon={ArrowRight01Icon} size={16} strokeWidth={2.2} />
        </Pressable>
    );
}

export function EverythingElse({ rows, wide = false }: { rows: readonly EverythingRow[]; wide?: boolean }) {
    const t = useTranslation();
    if (wide) {
        return (
            <View>
                <Text accessibilityRole="header" className="text-caption text-muted pb-1">
                    {t("insights.answers.everything")}
                </Text>
                {rows.map((row, index) => (
                    <Row key={row.id} last={index === rows.length - 1} row={row} wide />
                ))}
            </View>
        );
    }
    return (
        <View className="pt-7">
            <MonoLabel accessibilityRole="header">{t("insights.answers.everything")}</MonoLabel>
            <WidgetCard className="mt-2 px-4 py-0">
                {rows.map((row, index) => (
                    <Row key={row.id} last={index === rows.length - 1} row={row} wide={false} />
                ))}
            </WidgetCard>
        </View>
    );
}
