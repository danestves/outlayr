import { BottomSheetModal, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { Button } from "panelui-native/components/button";
import { useRef, useState } from "react";
import type { Ref } from "react";
import { View } from "react-native";

import { SheetGestureRoot } from "@/components/sheet-gesture-root";
import { Text } from "@/components/text";
import { useDisplaySettings } from "@/contexts/display-settings-context";
import type { CardPaymentSuggestionView } from "@/domain/card-payments";
import { formatSentenceDate } from "@/domain/dates";
import { formatAmount } from "@/domain/money";
import { useSheetSurface } from "@/hooks/use-sheet-surface";
import { useLanguage, useTranslation } from "@/i18n/context";
import { notifyFailure } from "@/lib/notify";
import { useHaptics } from "@/lib/use-haptics";
import { confirmCardPaymentCommand, dismissCardPaymentCommand } from "@/state/banking-commands";
import { useAtomAction } from "@/state/use-atom-action";

interface CardPaymentSheetProps {
    from: string;
    onClose: () => void;
    ref?: Ref<BottomSheetModal>;
    suggestion: CardPaymentSuggestionView | null;
    to: string;
}

export function CardPaymentSheet({ from, onClose, ref, suggestion, to }: CardPaymentSheetProps) {
    const sheetSurface = useSheetSurface();
    const [presentation, setPresentation] = useState(0);

    return (
        <BottomSheetModal
            backgroundStyle={{ backgroundColor: sheetSurface }}
            enableDynamicSizing
            enablePanDownToClose
            onDismiss={() => setPresentation((count) => count + 1)}
            ref={ref}
        >
            <SheetGestureRoot style={{}}>
                <BottomSheetView style={{ paddingBottom: 28 }}>
                    {suggestion === null ? null : (
                        <CardPaymentBody
                            from={from}
                            key={presentation}
                            onClose={onClose}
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
    from: string;
    onClose: () => void;
    suggestion: CardPaymentSuggestionView;
    to: string;
}

function CardPaymentBody({ from, onClose, suggestion, to }: CardPaymentBodyProps) {
    const t = useTranslation();
    const { language } = useLanguage();
    const { showCents } = useDisplaySettings().state;
    const haptics = useHaptics();
    const inFlight = useRef(false);
    const [busy, setBusy] = useState(false);
    const amount = formatAmount(suggestion.inflow.amount, suggestion.currency, showCents, language);
    const date = formatSentenceDate(new Date(suggestion.outflow.date), language);

    const failed = (cause: Cause.Cause<unknown>) => {
        console.error("Failed to convert the card payment", Cause.squash(cause));
        haptics("error");
        notifyFailure({ title: t("accounts.error.saveFailed") });
    };

    const confirm = useAtomAction(confirmCardPaymentCommand, {
        onFailure: failed,
        onSettled: () => {
            inFlight.current = false;
            setBusy(false);
        },
        onSuccess: (result) => {
            if (result.kind === "done") {
                haptics("success");
                onClose();
                return;
            }
            haptics("error");
            notifyFailure({ title: t("accounts.error.saveFailed") });
        },
    });

    const dismiss = useAtomAction(dismissCardPaymentCommand, {
        onFailure: failed,
        onSettled: () => {
            inFlight.current = false;
            setBusy(false);
        },
        onSuccess: (saved) => {
            if (saved) {
                haptics("success");
                onClose();
                return;
            }
            haptics("error");
            notifyFailure({ title: t("accounts.error.saveFailed") });
        },
    });

    const run = (command: "confirm" | "dismiss") => {
        if (inFlight.current) {
            return;
        }
        inFlight.current = true;
        setBusy(true);
        const ids = { inflowId: suggestion.inflow.localId, outflowId: suggestion.outflow.localId };
        if (command === "confirm") {
            confirm(ids);
            return;
        }
        dismiss(ids);
    };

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
                <Button
                    className="rounded-full"
                    disabled={busy}
                    fullWidth
                    onPress={() => run("confirm")}
                    size="lg"
                    variant="primary"
                >
                    {t("accounts.payment.action")}
                </Button>
                <Button
                    className="rounded-full"
                    disabled={busy}
                    fullWidth
                    onPress={() => run("dismiss")}
                    size="lg"
                    variant="secondary"
                >
                    {t("accounts.payment.dismiss")}
                </Button>
            </View>
        </View>
    );
}
