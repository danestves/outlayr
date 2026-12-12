import { Stack } from "expo-router";

import { useTranslation } from "@/i18n/context";
import { isPad } from "@/lib/is-pad";
import { screenFrameLayout } from "@/navigation/screen-frame";
import { TabPauseProvider } from "@/navigation/tab-pause-provider";
import { useWideSplit } from "@/navigation/wide-split";

export const unstable_settings = { anchor: "explore" };

export default function ExploreTabLayout() {
    const t = useTranslation();
    // A split's bar follows the detail pane, so a large title would never collapse as the list scrolls under it.
    const wideSplit = useWideSplit();
    const split = isPad && wideSplit;
    return (
        <TabPauseProvider>
            <Stack screenLayout={screenFrameLayout}>
                <Stack.Screen name="explore" options={{ headerShown: false, title: t("nav.tab.explore") }} />
                <Stack.Screen name="goals" options={{ title: t("explore.goals") }} />
                <Stack.Screen name="goals/[id]">
                    <Stack.Header transparent />
                    <Stack.Screen.BackButton displayMode="minimal" />
                </Stack.Screen>
                <Stack.Screen name="debts" options={{ title: t("debts.title") }} />
                <Stack.Screen name="installments" options={{ title: t("accounts.installments.title") }} />
                <Stack.Screen name="settings">
                    <Stack.Header transparent />
                    <Stack.Screen.Title large={!split}>{t("settings.screenTitle")}</Stack.Screen.Title>
                </Stack.Screen>
            </Stack>
        </TabPauseProvider>
    );
}
