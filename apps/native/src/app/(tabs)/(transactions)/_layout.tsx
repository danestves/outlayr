import { Stack } from "expo-router";

import { useTranslation } from "@/i18n/context";
import { screenFrameLayout } from "@/navigation/screen-frame";
import { TabPauseProvider } from "@/navigation/tab-pause-provider";

export default function LogLayout() {
    const t = useTranslation();
    return (
        <TabPauseProvider>
            <Stack screenLayout={screenFrameLayout}>
                <Stack.Screen name="index" options={{ headerBackTitle: t("log.title"), title: "" }}>
                    <Stack.Header transparent />
                </Stack.Screen>
            </Stack>
        </TabPauseProvider>
    );
}
