import Invoice01Icon from "@hugeicons-pro/core-stroke-rounded/Invoice01Icon";
import Mic01Icon from "@hugeicons-pro/core-stroke-rounded/Mic01Icon";
import Notification01Icon from "@hugeicons-pro/core-stroke-rounded/Notification01Icon";
import Store01Icon from "@hugeicons-pro/core-stroke-rounded/Store01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import type { IconSvgElement } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useCSSVariable } from "uniwind";

import { AiConsentDetailsSheet } from "@/components/ai-consent";
import { FirstRun } from "@/components/first-run";
import { riseEntering } from "@/components/first-run-motion";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { META } from "@/data/app-meta-registry";
import { numpadToNumber } from "@/domain/numpad";
import { nextAfterSpend } from "@/domain/onboarding-steps";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { SILENT } from "@/state/atom-command";
import { saveAiConsentCommand } from "@/state/settings-commands";
import { useAtomAction } from "@/state/use-atom-action";

import { LiveReceipt } from "./live-receipt";
import { STEP_PROGRESS } from "./progress";

const SMART_ROWS = [
    { icon: Mic01Icon, label: "onboarding.smart.voice" },
    { icon: Invoice01Icon, label: "onboarding.smart.files" },
    { icon: Store01Icon, label: "onboarding.smart.names" },
    { icon: Notification01Icon, label: "onboarding.smart.notifications" },
] as const satisfies readonly { icon: IconSvgElement; label: TranslationKey }[];

/** Asked before an account exists, so the answer is in place before any feature could send. */
export function OnboardingSmartFeatures() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const reduced = useReducedMotion();
    const { amount } = useLocalSearchParams<{ amount?: string }>();
    const [detailsOpen, setDetailsOpen] = useState(false);
    // SAFETY: declared in global.css for both schemes, so it always resolves.
    const [ink] = useCSSVariable(["--color-fr-ink"]) as [string];
    const saveAiConsent = useAtomAction(
        saveAiConsentCommand,
        {
            onFailure: (cause) => console.error("Saving the AI consent failed", Cause.squash(cause)),
            onSettled: () =>
                router.push(
                    nextAfterSpend({
                        aiConsentAnswered: true,
                        amount: numpadToNumber(amount ?? ""),
                        europe: META.shareAnalytics.default === false,
                    })
                ),
        },
        SILENT
    );

    const answered = useRef(false);
    useFocusEffect(() => {
        answered.current = false;
    });
    const answer = (allowed: boolean) => {
        if (answered.current) {
            return;
        }
        answered.current = true;
        saveAiConsent({ allowed, db });
    };

    return (
        <FirstRun
            action={{ label: t("aiConsent.allow"), onPress: () => answer(true) }}
            aside={<LiveReceipt month={numpadToNumber(amount ?? "")} ori={{ pose: "idea" }} through="done" />}
            body={t("onboarding.smart.body")}
            layout="stage"
            ori={{ pose: "idea" }}
            progress={STEP_PROGRESS["smart-features"]}
            skip={{ label: t("aiConsent.notNow"), onPress: () => answer(false) }}
            staggered
            title={t("onboarding.smart.title")}
        >
            {/* Sized to the rows and scrolling only when large text outgrows the stage. */}
            <ScrollView className="shrink grow-0">
                <View className="border-fr-rule border-t">
                    {SMART_ROWS.map((row, index) => (
                        <Animated.View
                            className="border-fr-rule border-b"
                            entering={riseEntering(2 + index, reduced)}
                            key={row.label}
                        >
                            <View className="flex-row items-center gap-3 py-3.5">
                                <View className="w-6 items-center">
                                    <HugeiconsIcon color={ink} icon={row.icon} size={22} />
                                </View>
                                <Text className="text-body text-fr-ink">{t(row.label)}</Text>
                            </View>
                        </Animated.View>
                    ))}
                </View>
                <View className="pt-3">
                    <Text className="text-footnote text-fr-muted text-center leading-snug">
                        {t("onboarding.smart.never")}{" "}
                        <Text
                            accessibilityRole="link"
                            className="text-fr-ink underline"
                            onPress={() => setDetailsOpen(true)}
                        >
                            {t("onboarding.smart.all")}
                        </Text>
                    </Text>
                </View>
            </ScrollView>
            <AiConsentDetailsSheet onOpenChange={setDetailsOpen} open={detailsOpen} />
        </FirstRun>
    );
}
