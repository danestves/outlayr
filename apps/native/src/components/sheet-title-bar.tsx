import ArrowLeft01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowLeft01Icon";
import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Button } from "panelui-native/components/button";
import { View } from "react-native";

import { Text } from "@/components/text";
import { useTranslation } from "@/i18n/context";

interface SheetTitleBarProps {
    onBack?: () => void;
    onClose: () => void;
    title: string;
}

export function SheetTitleBar({ onBack, onClose, title }: SheetTitleBarProps) {
    const t = useTranslation();

    return (
        <View className="flex-row items-center px-5 py-2">
            <View className="absolute inset-0 items-center justify-center px-16" pointerEvents="none">
                <Text
                    accessibilityRole="header"
                    className="text-foreground text-headline font-medium"
                    numberOfLines={1}
                >
                    {title}
                </Text>
            </View>
            {onBack ? (
                <Button
                    accessibilityLabel={t("common.back")}
                    className="rounded-full"
                    onPress={onBack}
                    size="icon"
                    variant="secondary"
                >
                    <HugeiconsIcon icon={ArrowLeft01Icon} size={22} />
                </Button>
            ) : null}
            <View className="ml-auto">
                <Button
                    accessibilityLabel={t("common.close")}
                    className="rounded-full"
                    onPress={onClose}
                    size="icon"
                    variant="secondary"
                >
                    <HugeiconsIcon icon={Cancel01Icon} size={22} />
                </Button>
            </View>
        </View>
    );
}
