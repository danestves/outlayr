import { BottomSheetModal, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Button } from "panelui-native/components/button";
import { useState } from "react";
import type { Ref } from "react";
import { View } from "react-native";

import { SheetGestureRoot } from "@/components/sheet-gesture-root";
import { Text } from "@/components/text";
import { useSheetBottomPadding } from "@/components/use-sheet-insets";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { CardPaymentSuggestionView } from "@/domain/card-payments";
import { formatSentenceDate } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { useSheetSurface } from "@/hooks/use-sheet-surface";
import { useLanguage, useTranslation } from "@/i18n/context";

interface CardPaymentSheetProps {
    busy: boolean;
    changed: boolean;
    from: string;
    onClose: () => void;
    onConfirm: () => void;
    onDismiss: () => void;
    ref?: Ref<BottomSheetModal>;
    suggestion: CardPaymentSuggestionView | null;
    to: string;
}

export function CardPaymentSheet({
    busy,
    changed,
    from,
    onClose,
    onConfirm,
    onDismiss,
    ref,
    suggestion,
    to,
}: CardPaymentSheetProps) {
    const sheetSurface = useSheetSurface();
    const [presentation, setPresentation] = useState(0);
    const sheetBottom = useSheetBottomPadding(28);

    return (
        <BottomSheetModal
            backgroundStyle={{ backgroundColor: sheetSurface }}
            enableDynamicSizing
            enablePanDownToClose
            onDismiss={() => setPresentation((count) => count + 1)}
            ref={ref}
        >
            <SheetGestureRoot style={{}}>
                <BottomSheetView style={{ paddingBottom: sheetBottom }}>
                    {suggestion === null ? null : (
                        <CardPaymentBody
                            busy={busy}
                            changed={changed}
                            from={from}
                            key={presentation}
                            onClose={onClose}
                            onConfirm={onConfirm}
                            onDismiss={onDismiss}
                            suggestion={suggestion}
                            to={to}
                        />
                    )}
                </BottomSheetView>
            </SheetGestureRoot>
        </BottomSheetModal>
    );
}

interface CardPaymentBodyProps {
    busy: boolean;
    changed: boolean;
    from: string;
    onClose: () => void;
    onConfirm: () => void;
    onDismiss: () => void;
    suggestion: CardPaymentSuggestionView;
    to: string;
}

function CardPaymentBody({ busy, changed, from, onClose, onConfirm, onDismiss, suggestion, to }: CardPaymentBodyProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const amount = formatAmount(suggestion.inflow.amount, suggestion.currency, showCents, language);
    const date = formatSentenceDate(new Date(suggestion.outflow.date), language);

    return (
        <View>
            <View className="flex-row items-center px-5 py-2">
                <View className="absolute inset-0 items-center justify-center px-16" pointerEvents="none">
                    <Text
                        accessibilityRole="header"
                        className="text-foreground text-headline font-medium"
                        numberOfLines={1}
                    >
                        {amount}
                    </Text>
                </View>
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
            <View className="gap-4 px-5 pt-2">
                <Text className="text-muted text-body leading-snug">
                    {t("accounts.payment.body", { amount, date, from, to })}
                </Text>
                {changed ? (
                    <Text accessibilityRole="alert" className="text-warning-foreground text-body leading-snug">
                        {t("accounts.payment.changed")}
                    </Text>
                ) : null}
                <Button
                    className="rounded-full"
                    disabled={busy}
                    fullWidth
                    onPress={onConfirm}
                    size="lg"
                    variant="primary"
                >
                    {t("accounts.payment.action")}
                </Button>
                <Button
                    className="rounded-full"
                    disabled={busy}
                    fullWidth
                    onPress={onDismiss}
                    size="lg"
                    variant="secondary"
                >
                    {t("accounts.payment.dismiss")}
                </Button>
            </View>
        </View>
    );
}
