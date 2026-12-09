import { Stack } from "expo-router";

import { useTranslation } from "@/i18n/context";
import { isPad } from "@/lib/is-pad";
import { screenFrameLayout } from "@/navigation/screen-frame";
import { TabPauseProvider } from "@/navigation/tab-pause-provider";
import { useWideSplit } from "@/navigation/wide-split";

export default function SettingsTabLayout() {
    const t = useTranslation();
    // A split's bar follows the detail pane, so a large title would never collapse as the list scrolls under it.
    const wideSplit = useWideSplit();
    const split = isPad && wideSplit;
    return (
        <TabPauseProvider>
            <Stack screenLayout={screenFrameLayout}>
                <Stack.Screen name="index">
                    <Stack.Header transparent />
                    <Stack.Screen.Title large={!split}>{t("settings.screenTitle")}</Stack.Screen.Title>
                </Stack.Screen>
            </Stack>
        </TabPauseProvider>
    );
}
