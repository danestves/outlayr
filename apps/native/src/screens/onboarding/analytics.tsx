import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "panelui-native/components/button";
import { useRef } from "react";
import { View } from "react-native";

import { FirstRun } from "@/components/first-run";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { formatAmount } from "@/domain/money";
import { numpadToNumber } from "@/domain/numpad";
import { useLanguage, useTranslation } from "@/i18n/context";
import { openInAppBrowser } from "@/lib/app-handoff";
import { legalUrl } from "@/lib/legal-url";
import { notifyFailure } from "@/lib/notify";
import { useWideScreen } from "@/navigation/screen-frame";
import { setBoolSettingCommand } from "@/state/settings-commands";
import { useAtomCommand } from "@/state/use-atom-command";

import { LiveReceipt } from "./live-receipt";
import { STEP_PROGRESS } from "./progress";

const SAMPLE_AMOUNT = 3.2;

function ProofRow({ label, value }: { label: string; value: string }) {
    return (
        <View className="min-h-[44px] flex-row items-center justify-between gap-4 py-3">
            <Text className="text-body text-fr-ink">{label}</Text>
            <Text className="text-body text-fr-muted" numberOfLines={1}>
                {value}
            </Text>
        </View>
    );
}

export function OnboardingAnalytics() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const currency = useGlobalCurrency(db);
    const { amount } = useLocalSearchParams<{ amount?: string }>();
    const answering = useRef(false);
    const wide = useWideScreen();
    const saveChoice = useAtomCommand(setBoolSettingCommand);

    const answer = async (value: boolean) => {
        if (answering.current) {
            return;
        }
        answering.current = true;
        const saved = await saveChoice({ db, key: "shareAnalytics", value });
        answering.current = false;
        if (AsyncResult.isSuccess(saved)) {
            router.push({ params: amount === undefined ? {} : { amount }, pathname: "/onboarding/plan" });
        } else {
            notifyFailure({ title: t("onboarding.currency.saveFailed.title") });
        }
    };

    return (
        <FirstRun
            aside={<LiveReceipt month={numpadToNumber(amount ?? "")} ori={{ pose: "happy" }} through="done" />}
            body={t("onboarding.analytics.body")}
            footnote={
                <>
                    {t("onboarding.analytics.footnote")}{" "}
                    <Text
                        accessibilityRole="link"
                        className="text-fr-ink underline"
                        onPress={() => openInAppBrowser(legalUrl("privacy", language))}
                    >
                        {t("aiConsent.privacy")}
                    </Text>
                </>
            }
            layout="stage"
            ori={{ pose: "happy" }}
            progress={STEP_PROGRESS.analytics}
            title={t("onboarding.analytics.title")}
        >
            <View className={cn("border-fr-rule border-t", wide && "my-auto")}>
                <View className="border-fr-rule border-b">
                    <ProofRow
                        label={t("onboarding.analytics.yours")}
                        value={formatAmount(SAMPLE_AMOUNT, currency, true, language)}
                    />
                </View>
                <View className="border-fr-rule border-b">
                    <ProofRow label={t("onboarding.analytics.shared")} value={t("onboarding.analytics.event")} />
                </View>
            </View>
            <View className={cn("flex-row gap-3 pt-5", !wide && "mt-auto")}>
                <Button
                    className="border-fr-ink flex-1 rounded-full bg-transparent shadow-none"
                    onPress={() => answer(false)}
                    size="lg"
                    variant="outline"
                >
                    <Text className="font-sans-semibold text-body text-fr-ink text-center">
                        {t("onboarding.analytics.decline")}
                    </Text>
                </Button>
                <Button
                    className="bg-fr-ink border-fr-ink flex-1 rounded-full shadow-none"
                    onPress={() => answer(true)}
                    size="lg"
                >
                    <Text className="font-sans-semibold text-body text-fr-ground text-center">
                        {t("onboarding.analytics.share")}
                    </Text>
                </Button>
            </View>
        </FirstRun>
    );
}
