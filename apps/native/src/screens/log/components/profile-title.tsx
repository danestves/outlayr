import { MenuView } from "@expo/ui/community/menu";
import ArrowDown01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowDown01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Stack } from "expo-router";
import { View } from "react-native";

import { AccountTile } from "@/components/account-tile";
import { Text } from "@/components/text";
import { LARGEST_STANDARD_FONT_SCALE } from "@/hooks/use-accessibility-text-size";
import { useTranslation } from "@/i18n/context";
import { useColors } from "@/theme/use-colors";
import { useTourTarget } from "@/tour/use-tour-target";

import { useProfileMenu } from "./use-profile-menu";

const TILE_SIZE = 24;

function ProfileChip() {
    const t = useTranslation();
    const colors = useColors();
    const chip = useTourTarget("log.profiles", "half");
    const { actions, name, onAction, tile } = useProfileMenu();

    return (
        <MenuView
            actions={actions}
            onPressAction={({ nativeEvent }) => onAction(nativeEvent.event)}
            shouldOpenOnLongPress={false}
        >
            <View
                accessibilityHint={t("profiles.a11y.switch")}
                accessibilityLabel={name}
                accessibilityRole="button"
                className="min-h-11 flex-row items-center px-2"
                ref={chip}
            >
                <AccountTile account={tile} size={TILE_SIZE} />
                <Text
                    className="text-foreground font-sans-semibold mr-1 ml-2 shrink text-[17px]"
                    maxFontSizeMultiplier={LARGEST_STANDARD_FONT_SCALE}
                    numberOfLines={1}
                >
                    {name}
                </Text>
                <HugeiconsIcon color={colors.muted} icon={ArrowDown01Icon} size={14} strokeWidth={2} />
            </View>
        </MenuView>
    );
}

const renderChip = () => <ProfileChip />;

export function ProfileTitle() {
    return <Stack.Screen options={{ headerTitle: renderChip }} />;
}
