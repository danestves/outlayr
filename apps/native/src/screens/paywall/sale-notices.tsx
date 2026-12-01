import { View } from "react-native";

import { Text } from "@/components/text";
import { useTranslation } from "@/i18n/context";

/** A build with no backend cannot deliver Pro, so nothing is for sale. */
export function NoCloudNotice() {
    const t = useTranslation();
    return (
        <View className="items-center px-5 pt-5">
            <Text className="text-muted text-subtitle text-center" testID="paywall-no-cloud">
                {t("pro.needsCloud")}
            </Text>
        </View>
    );
}

export function PurchaseFailure({ message }: { message: string }) {
    return (
        <View className="px-5 pt-3">
            <Text className="text-danger text-footnote text-center" testID="paywall-failure">
                {message}
            </Text>
        </View>
    );
}
