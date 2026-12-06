import { Stack } from "expo-router";

import { useNow } from "@/data/use-now";
import { useTranslation } from "@/i18n/context";
import { screenFrameLayout } from "@/navigation/screen-frame";
import { TabPauseProvider } from "@/navigation/tab-pause-provider";

export default function InsightsLayout() {
    const t = useTranslation();
    const year = new Date(useNow()).getFullYear();
    return (
        <TabPauseProvider>
            <Stack screenLayout={screenFrameLayout}>
                <Stack.Screen name="index">
                    <Stack.Header transparent />
                    <Stack.Screen.Title large>{t("insights.title")}</Stack.Screen.Title>
                </Stack.Screen>
                <Stack.Screen name="breakdown">
                    <Stack.Header transparent />
                    <Stack.Screen.Title large>{t("insights.breakdown.title")}</Stack.Screen.Title>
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
                    <Stack.Screen.Title large>{t("budgets.plan.action.plan", { year })}</Stack.Screen.Title>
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
