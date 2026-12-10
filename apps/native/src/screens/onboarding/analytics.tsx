import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";

import { FirstRun } from "@/components/first-run";
import { ToggleRow } from "@/components/list/list-row";
import { Text } from "@/components/text";
import { useDatabase } from "@/contexts/local-data-context";
import { useMeta } from "@/data/app-meta";
import { numpadToNumber } from "@/domain/numpad";
import { useLanguage, useTranslation } from "@/i18n/context";
import { openInAppBrowser } from "@/lib/app-handoff";
import { legalUrl } from "@/lib/legal-url";
import { notifyFailure } from "@/lib/notify";
import { setBoolSettingCommand } from "@/state/settings-commands";
import { useAtomCommand } from "@/state/use-atom-command";

import { LiveReceipt } from "./live-receipt";
import { STEP_PROGRESS } from "./progress";

export function OnboardingAnalytics() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const { language } = useLanguage();
    const { amount } = useLocalSearchParams<{ amount?: string }>();
    const answering = useRef(false);
    const saveChoice = useAtomCommand(setBoolSettingCommand);
    const storedUsage = useMeta(db, "shareAnalytics");
    const storedCrashReports = useMeta(db, "shareCrashReports");
    const [usage, setUsage] = useState(storedUsage);
    const [crashReports, setCrashReports] = useState(storedCrashReports);

    const answer = async () => {
        if (answering.current) {
            return;
        }
        answering.current = true;
        const analyticsSaved = await saveChoice({ db, key: "shareAnalytics", value: usage });
        const crashSaved = await saveChoice({ db, key: "shareCrashReports", value: crashReports });
        answering.current = false;
        if (AsyncResult.isSuccess(analyticsSaved) && AsyncResult.isSuccess(crashSaved)) {
            router.push({ params: amount === undefined ? {} : { amount }, pathname: "/onboarding/plan" });
        } else {
            notifyFailure({ title: t("onboarding.currency.saveFailed.title") });
        }
    };

    return (
        <FirstRun
            action={{ label: t("common.continue"), onPress: answer }}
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
            <View className="border-fr-rule border-t">
                <ToggleRow
                    detail={t("onboarding.analytics.crashReportsDetail")}
                    icon="Bug01"
                    onValueChange={setCrashReports}
                    title={t("onboarding.analytics.crashReports")}
                    value={crashReports}
                />
                <ToggleRow
                    detail={t("onboarding.analytics.usageDetail")}
                    icon="ChartBarIncreasing"
                    onValueChange={setUsage}
                    title={t("onboarding.analytics.usage")}
                    value={usage}
                />
            </View>
        </FirstRun>
    );
}
