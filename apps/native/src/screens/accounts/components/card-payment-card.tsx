import ArrowDataTransferHorizontalIcon from "@hugeicons-pro/core-stroke-rounded/ArrowDataTransferHorizontalIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Pressable, View } from "react-native";

import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import { formatSentenceDate } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import { TILE_WASH_OPACITY, withAlpha } from "@/theme/shade";
import { useColors } from "@/theme/use-colors";

const TILE_SIZE = 32;

interface CardPaymentCardProps {
    amount: number;
    currency: string;
    date: number;
    from: string;
    onPress: () => void;
}

export function CardPaymentCard({ amount, currency, date, from, onPress }: CardPaymentCardProps) {
    const t = useTranslation();
    const colors = useColors();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const figure = formatAmount(amount, currency, showCents, language);
    const when = formatSentenceDate(new Date(date), language);

    return (
        <Pressable
            accessibilityRole="button"
            className="bg-surface w-full flex-row items-center gap-3 rounded-2xl p-3.5 active:opacity-60"
            onPress={onPress}
        >
            <View
                className="items-center justify-center rounded-lg"
                style={{
                    backgroundColor: withAlpha(colors.tint, TILE_WASH_OPACITY),
                    height: TILE_SIZE,
                    width: TILE_SIZE,
                }}
            >
                <HugeiconsIcon color={colors.tint} icon={ArrowDataTransferHorizontalIcon} size={18} />
            </View>
            <View className="flex-1">
                <Text className="text-body text-foreground" numberOfLines={1}>
                    {t("accounts.payment.hint", { account: from })}
                </Text>
                <Text className="text-footnote text-muted" numberOfLines={1}>
                    {figure} · {when}
                </Text>
            </View>
            <Text className="font-sans-semibold text-body text-tint">{t("accounts.payment.action")}</Text>
        </Pressable>
    );
}
