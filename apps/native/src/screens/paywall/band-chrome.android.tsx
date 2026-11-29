import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { PAYWALL } from "./paywall-palette";

export function BandChrome() {
    return (
        <>
            <Stack.Screen
                options={{
                    headerBackImageSource: { uri: "nano_close" },
                    headerShadowVisible: false,
                    headerStyle: { backgroundColor: PAYWALL.orange },
                    headerTintColor: PAYWALL.ink,
                    // The first-run step's header is transparent, and only iOS insets the scroll view under it.
                    headerTransparent: false,
                }}
            />
            <StatusBar style="dark" />
        </>
    );
}
