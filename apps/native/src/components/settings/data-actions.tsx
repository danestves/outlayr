import { HugeiconsIcon } from "@hugeicons/react-native";
import { Pressable, View } from "react-native";

import type { SettingsIconName } from "@/components/settings/settings-icons";
import { settingsIcon } from "@/components/settings/settings-icons";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

export interface DataActionsProps {
    onExport: () => void;
    onImport: () => void;
    onRestore: () => void;
    /** The cell whose page is the one showing beside the list. */
    selected?: "export" | "restore";
}

export function DataActions({ onExport, onImport, onRestore, selected }: DataActionsProps) {
    const t = useTranslation();
    const colors = useColors();
    const cells = [
        { icon: "FileInput", label: t("settings.controls.import"), onPress: onImport, selected: false },
        {
            icon: "FileExport",
            label: t("settings.controls.export"),
            onPress: onExport,
            selected: selected === "export",
        },
        {
            icon: "ArchiveRestore",
            label: t("settings.controls.restore"),
            onPress: onRestore,
            selected: selected === "restore",
        },
    ] satisfies readonly { icon: SettingsIconName; label: string; onPress: () => void; selected: boolean }[];
    return (
        <View className="border-border flex-row border-b">
            {cells.map((cell, index) => (
                <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: cell.selected }}
                    className={cn(
                        "border-border min-h-24 flex-1 items-center gap-2 px-2 py-4 active:opacity-60",
                        index > 0 && "border-l",
                        cell.selected && "bg-surface-secondary"
                    )}
                    key={cell.icon}
                    onPress={cell.onPress}
                >
                    <HugeiconsIcon
                        color={colors.foreground}
                        icon={settingsIcon(cell.icon)}
                        size={22}
                        strokeWidth={1.9}
                    />
                    <Text className="text-subtitle font-sans-medium text-foreground text-center">{cell.label}</Text>
                </Pressable>
            ))}
        </View>
    );
}
