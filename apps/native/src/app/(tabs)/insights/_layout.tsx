import { Stack } from "expo-router";

import { useNow } from "@/data/use-now";
import { useTranslation } from "@/i18n/context";
import { isPad } from "@/lib/is-pad";
import { screenFrameLayout } from "@/navigation/screen-frame";
import { TabPauseProvider } from "@/navigation/tab-pause-provider";
import { usePadLayout } from "@/screens/insights/use-pad-layout";

export default function InsightsLayout() {
    const t = useTranslation();
    const year = new Date(useNow()).getFullYear();
    // A large title would not line up with the pad layout's centered content, so that draws its own.
    const pad = usePadLayout();
    return (
        <TabPauseProvider>
            <Stack screenLayout={screenFrameLayout}>
                <Stack.Screen name="index">
                    <Stack.Header transparent />
                    <Stack.Screen.Title large={!pad}>{pad ? "" : t("insights.title")}</Stack.Screen.Title>
                </Stack.Screen>
                <Stack.Screen name="breakdown">
                    <Stack.Header transparent />
                    <Stack.Screen.Title large={!isPad}>{t("insights.breakdown.title")}</Stack.Screen.Title>
                    <Stack.Screen.BackButton displayMode="minimal" />
                </Stack.Screen>
                <Stack.Screen name="cash-flow">
                    <Stack.Header transparent />
                    <Stack.Screen.BackButton displayMode="minimal" />
                </Stack.Screen>
                <Stack.Screen name="cash-flow-entries">
                    <Stack.Header transparent />
                    <Stack.Screen.BackButton displayMode="minimal" />
                </Stack.Screen>
                <Stack.Screen name="plan/index">
                    <Stack.Header transparent />
                    <Stack.Screen.Title large={!isPad}>{t("budgets.plan.action.plan", { year })}</Stack.Screen.Title>
                    <Stack.Screen.BackButton displayMode="minimal" />
                </Stack.Screen>
                <Stack.Screen name="plan/[month]">
                    <Stack.Header transparent />
                    <Stack.Screen.BackButton displayMode="minimal" />
                </Stack.Screen>
            </Stack>
        </TabPauseProvider>
    );
}
