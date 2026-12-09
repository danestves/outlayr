import { BottomSheet } from "panelui-native/components/bottom-sheet";
import { View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { EmailSignInButton } from "@/components/account/email-sign-in-button";
import { ProviderSignInButtons } from "@/components/account/provider-sign-in-buttons";
import { Text } from "@/components/text";
import { useSheetInsets } from "@/components/use-sheet-insets";
import { useAiGate } from "@/hooks/use-ai-gate";
import { useTranslation } from "@/i18n/context";
import { useProviderSignIn } from "@/lib/use-provider-sign-in";
import { useColors } from "@/theme/use-colors";

import { holdExistingForSignIn } from "./scan-sign-in";
import type { AuthClient } from "./scan-sign-in";

export function ExistingAccountSheet({
    client,
    onEmail,
    onOpenChange,
    open,
}: {
    client: AuthClient;
    onEmail: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
}) {
    const t = useTranslation();
    const colors = useColors();
    const sheetInsets = useSheetInsets();
    const restoring = useAiGate() === "restoring";
    // The hold outlives a dismissed sheet so a sign-in still in flight finishes onboarding; a failure drops it.
    const { busy, error, start } = useProviderSignIn(client, { onFailed: () => holdExistingForSignIn(false) });
    const begin: typeof start = (request) => {
        holdExistingForSignIn(true);
        start(request);
    };

    return (
        <BottomSheet native nativeBackground={colors.background} onOpenChange={onOpenChange} open={open}>
            <SafeAreaInsetsContext.Provider value={sheetInsets}>
                <BottomSheet.Content size="auto">
                    <View className="gap-1">
                        <Text accessibilityRole="header" className="text-foreground font-sans-semibold text-title">
                            {t("onboarding.existing.title")}
                        </Text>
                        <Text className="text-muted text-subtitle leading-snug">{t("onboarding.existing.body")}</Text>
                    </View>
                    <View className="gap-3 pt-5">
                        <ProviderSignInButtons busy={busy} disabled={restoring} start={begin} />
                        {/* The email flow lives behind onboarding, so it finishes first and signs in there. */}
                        <EmailSignInButton disabled={restoring || busy !== null} onPress={onEmail} />
                        {error === null ? null : (
                            <Text
                                accessibilityLiveRegion="polite"
                                className="text-danger text-subtitle leading-snug"
                                role="alert"
                            >
                                {error}
                            </Text>
                        )}
                    </View>
                </BottomSheet.Content>
            </SafeAreaInsetsContext.Provider>
        </BottomSheet>
    );
}
