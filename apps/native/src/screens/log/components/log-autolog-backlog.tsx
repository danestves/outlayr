import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import Wallet01Icon from "@hugeicons-pro/core-stroke-rounded/Wallet01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Alert } from "panelui-native/components/alert";
import { Pressable, View } from "react-native";

import { Text } from "@/components/text";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";

export function LogAutologBacklog({ onPress, waiting }: { onPress: () => void; waiting: number }) {
    const t = useTranslation();
    const colors = useColors();
    const title = t("log.autolog.notAdded", { count: waiting });
    return (
        <Pressable
            accessibilityLabel={title}
            accessibilityRole="button"
            className="my-2 active:opacity-60"
            onPress={onPress}
        >
            <Alert className="items-center" variant="warning">
                <HugeiconsIcon color={colors.warningForeground} icon={Wallet01Icon} size={18} strokeWidth={2} />
                <Alert.Content>
                    <Alert.Title>{title}</Alert.Title>
                </Alert.Content>
                <View className="flex-row items-center gap-1">
                    <Text className="text-warning-foreground text-subtitle font-sans-semibold">
                        {t("log.autolog.choose")}
                    </Text>
                    <HugeiconsIcon
                        color={colors.warningForeground}
                        icon={ArrowRight01Icon}
                        size={16}
                        strokeWidth={2.2}
                    />
                </View>
            </Alert>
        </Pressable>
    );
}
