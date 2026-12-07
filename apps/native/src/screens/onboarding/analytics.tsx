import Coffee01Icon from "@hugeicons-pro/core-stroke-rounded/Coffee01Icon";
import ReceiptTextIcon from "@hugeicons-pro/core-stroke-rounded/ReceiptTextIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useRouter } from "expo-router";
import { useRef } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { FirstRun, SHORT_SCREEN_HEIGHT } from "@/components/first-run";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { formatAmount } from "@/domain/money";
import { useLanguage, useTranslation } from "@/i18n/context";
import { openInAppBrowser } from "@/lib/app-handoff";
import { legalUrl } from "@/lib/legal-url";
import { notifyFailure } from "@/lib/notify";
import { setBoolSettingCommand } from "@/state/settings-commands";
import { useAtomCommand } from "@/state/use-atom-command";

import { STEP_PROGRESS } from "./progress";

const SAMPLE_AMOUNT = 3.2;
const CARD = "border-fr-rule bg-fr-card flex-row items-center gap-2.5 rounded-2xl border px-3.5 py-3";

/** An invisible copy of the text sizes the bar, so both cards keep the same height at any text size. */
function Bar({ children }: { children: string }) {
    return (
        <View className="justify-center self-start">
            <Text className="text-body opacity-0" numberOfLines={1}>
                {children}
            </Text>
            <View className="bg-fr-ink absolute inset-x-0 h-3 rounded-sm" />
        </View>
    );
}

function Card({
    amount,
    category,
    merchant,
    shared,
}: {
    amount: string;
    category: string;
    merchant: string;
    shared?: boolean;
}) {
    // SAFETY: declared in global.css for both schemes, so it always resolves.
    const [muted] = useCSSVariable(["--color-fr-muted"]) as [string];
    return (
        <View className={`${CARD} w-[270px]`}>
            <View className="w-5 items-center">
                <HugeiconsIcon color={muted} icon={shared ? ReceiptTextIcon : Coffee01Icon} size={20} />
            </View>
            <View className="flex-1 gap-0.5">
                {shared ? (
                    <Bar>{merchant}</Bar>
                ) : (
                    <Text className="text-body text-fr-ink" numberOfLines={1}>
                        {merchant}
                    </Text>
                )}
                <Text className="text-footnote text-fr-muted" numberOfLines={1}>
                    {category}
                </Text>
            </View>
            {shared ? (
                <View className="self-center">
                    <Bar>{amount}</Bar>
                </View>
            ) : (
                <Text className="text-body text-fr-ink" numberOfLines={1}>
                    {amount}
                </Text>
            )}
        </View>
    );
}

export function OnboardingAnalytics() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const currency = useGlobalCurrency(db);
    const { height } = useWindowDimensions();
    const answering = useRef(false);
    const saveChoice = useAtomCommand(setBoolSettingCommand);

    const answer = async (value: boolean) => {
        if (answering.current) {
            return;
        }
        answering.current = true;
        const saved = await saveChoice({ db, key: "shareAnalytics", value });
        answering.current = false;
        if (AsyncResult.isSuccess(saved)) {
            router.push(value ? "/onboarding/heard-from" : "/onboarding/spend");
        } else {
            notifyFailure({ title: t("onboarding.currency.saveFailed.title") });
        }
    };

    const amount = formatAmount(SAMPLE_AMOUNT, currency, true, language);

    return (
        <FirstRun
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
            object={
                <View accessibilityElementsHidden className="gap-5" importantForAccessibility="no-hide-descendants">
                    {height < SHORT_SCREEN_HEIGHT ? null : (
                        <View className="gap-2">
                            <MonoLabel className="text-fr-muted">{t("onboarding.analytics.yours")}</MonoLabel>
                            <Card amount={amount} category={t("categories.preset.coffee")} merchant="Café Central" />
                        </View>
                    )}
                    <View className="gap-2">
                        <MonoLabel className="text-fr-muted">{t("onboarding.analytics.shared")}</MonoLabel>
                        <Card
                            amount={amount}
                            category={t("onboarding.analytics.event")}
                            merchant="Café Central"
                            shared
                        />
                    </View>
                </View>
            }
            progress={STEP_PROGRESS.analytics}
            title={t("onboarding.analytics.title")}
        >
            <View className="flex-row gap-3">
                <Pressable
                    accessibilityRole="button"
                    className="border-fr-ink flex-1 items-center justify-center rounded-full border px-4 py-3.5 active:opacity-80"
                    onPress={() => answer(false)}
                >
                    <Text className="font-sans-semibold text-body text-fr-ink text-center">
                        {t("onboarding.analytics.decline")}
                    </Text>
                </Pressable>
                <Pressable
                    accessibilityRole="button"
                    className="bg-fr-ink border-fr-ink flex-1 items-center justify-center rounded-full border px-4 py-3.5 active:opacity-80"
                    onPress={() => answer(true)}
                >
                    <Text className="font-sans-semibold text-body text-fr-ground text-center">
                        {t("onboarding.analytics.share")}
                    </Text>
                </Pressable>
            </View>
        </FirstRun>
    );
}
