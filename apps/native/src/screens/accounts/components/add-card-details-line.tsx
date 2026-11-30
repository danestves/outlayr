import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Pressable } from "react-native";

import { Text } from "@/components/text";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

export function AddCardDetailsLine({ onPress }: { onPress: () => void }) {
    const t = useTranslation();
    const colors = useColors();
    const label = t("accounts.card.addDetails");

    return (
        <Pressable
            accessibilityLabel={label}
            accessibilityRole="button"
            className="flex-row items-center gap-1 active:opacity-60"
            hitSlop={8}
            onPress={onPress}
        >
            <Text className="font-sans-medium text-subtitle text-tint">{label}</Text>
            <HugeiconsIcon color={colors.tint} icon={ArrowRight01Icon} size={14} strokeWidth={2.2} />
        </Pressable>
    );
}
