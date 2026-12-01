import { BottomSheetModal, BottomSheetView } from "@expo/ui/community/bottom-sheet";
import Cancel01Icon from "@hugeicons-pro/core-stroke-rounded/Cancel01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { useRef, useState } from "react";
import type { Ref } from "react";
import { View } from "react-native";

import { SheetGestureRoot } from "@/components/sheet-gesture-root";
import { Text } from "@/components/text";
import { useSheetBottomPadding } from "@/components/use-sheet-insets";
import { BANK_LINK_ROUTE } from "@/domain/linked-banks";
import type { LinkedBankAccount } from "@/domain/linked-banks";
import { useSheetSurface } from "@/hooks/use-sheet-surface";
import { useTranslation } from "@/i18n/context";

interface BankBalanceSheetProps {
    account: LinkedBankAccount | null;
    onClose: () => void;
    ref?: Ref<BottomSheetModal>;
}

export function BankBalanceSheet({ account, onClose, ref }: BankBalanceSheetProps) {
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
                    {account === null ? null : <BalanceBody account={account} key={presentation} onClose={onClose} />}
                </BottomSheetView>
            </SheetGestureRoot>
        </BottomSheetModal>
    );
}

function BalanceBody({ account, onClose }: { account: LinkedBankAccount; onClose: () => void }) {
    const t = useTranslation();
    const router = useRouter();
    const pushed = useRef(false);

    const signIn = () => {
        if (pushed.current) {
            return;
        }
        // The sheet takes a beat to close; a second tap in that window would push the link screen again.
        pushed.current = true;
        onClose();
        router.push({ pathname: BANK_LINK_ROUTE, params: { q: account.institution, repair: account.id } });
    };

    return (
        <View>
            <SheetBar onClose={onClose} title={t("accounts.bank.balanceTitle", { bank: account.institution })} />
            <View className="gap-4 px-5 pt-2">
                <Text className="text-muted text-body leading-snug">
                    {t("accounts.bank.balanceBody", { bank: account.institution })}
                </Text>
                <Button className="rounded-full" fullWidth onPress={signIn} size="lg" variant="primary">
                    {t("accounts.bank.signInTo", { bank: account.institution })}
                </Button>
            </View>
        </View>
    );
}

function SheetBar({ onClose, title }: { onClose: () => void; title: string }) {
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
