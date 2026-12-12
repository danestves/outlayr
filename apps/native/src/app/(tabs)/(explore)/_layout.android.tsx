import { Stack } from "expo-router";

import { useTranslation } from "@/i18n/context";
import { useAppBarOptions } from "@/navigation/material-chrome";
import { TabPauseProvider } from "@/navigation/tab-pause-provider";

export const unstable_settings = { anchor: "explore" };

export default function ExploreTabLayout() {
    const t = useTranslation();
    const appBar = useAppBarOptions();
    return (
        <TabPauseProvider>
            <Stack screenOptions={appBar}>
                <Stack.Screen name="explore" options={{ headerShown: false, title: t("nav.tab.explore") }} />
                <Stack.Screen name="goals" options={{ title: t("explore.goals") }} />
                <Stack.Screen name="debts" options={{ title: t("debts.title") }} />
                <Stack.Screen name="installments" options={{ title: t("accounts.installments.title") }} />
                <Stack.Screen name="settings" options={{ title: t("settings.screenTitle") }} />
            </Stack>
        </TabPauseProvider>
    );
}
