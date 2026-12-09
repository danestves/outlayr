import { Button } from "panelui-native/components/button";
import { View } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";

import { AiConsentAlsoOn, AiConsentDetailsDisclosure } from "@/components/ai-consent";
import { Ori } from "@/components/ori";
import { Text } from "@/components/text";
import { useTranslation } from "@/i18n/context";

const ORI_SIZE = 28;

/**
 * Asks for the AI consent inside the list, under the entry it would suggest a category for. No card, so it reads as
 * the row's continuation.
 */
export function LogSuggestPrompt({ onAnswer }: { onAnswer: (allowed: boolean) => void }) {
    const t = useTranslation();
    return (
        <Animated.View className="gap-1 pb-2 pl-11" exiting={FadeOut.duration(160)}>
            <View className="flex-row items-start gap-2">
                <Ori pose="happy" size={ORI_SIZE} />
                <Text className="text-footnote text-muted flex-1 pt-1 leading-snug">
                    {t("aiConsent.suggest.prompt")}
                </Text>
            </View>
            <AiConsentAlsoOn />
            <AiConsentDetailsDisclosure />
            <View className="flex-row gap-2">
                <View className="flex-1">
                    <Button
                        className="rounded-full"
                        fullWidth
                        onPress={() => onAnswer(false)}
                        size="sm"
                        variant="secondary"
                    >
                        {t("aiConsent.notNow")}
                    </Button>
                </View>
                <View className="flex-1">
                    <Button
                        className="rounded-full"
                        fullWidth
                        onPress={() => onAnswer(true)}
                        size="sm"
                        variant="primary"
                    >
                        {t("aiConsent.suggest.allow")}
                    </Button>
                </View>
            </View>
        </Animated.View>
    );
}
