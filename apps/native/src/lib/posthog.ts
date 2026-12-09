import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSegments } from "expo-router";
import PostHog, { PostHogPersistedProperty } from "posthog-react-native";
import type { PostHogCustomStorage } from "posthog-react-native";
import { Platform } from "react-native";

import { META } from "@/data/app-meta-registry";
import { groupStacklessExceptions } from "@/domain/exception-grouping";
import { scrubQueryParams } from "@/domain/exception-scrub";
import { dropLaunchUrl } from "@/domain/launch-url-scrub";
import { ENV } from "@/env";
import { useMirror } from "@/lib/lifecycle";
import { purchaseListener } from "@/lib/purchase-listener";

const CRASH_STORAGE_PREFIX = "outlayr.crash.";

const crashStorage: PostHogCustomStorage = {
    getItem: (key) => AsyncStorage.getItem(`${CRASH_STORAGE_PREFIX}${key}`),
    removeItem: (key) => AsyncStorage.removeItem(`${CRASH_STORAGE_PREFIX}${key}`),
    setItem: (key, value) => AsyncStorage.setItem(`${CRASH_STORAGE_PREFIX}${key}`, value),
};

export const posthog =
    !__DEV__ && ENV.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN
        ? new PostHog(ENV.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN, {
              before_send: [scrubQueryParams, groupStacklessExceptions, dropLaunchUrl],
              customAppProperties: (properties) => ({
                  ...properties,
                  $os_name: Platform.select({ android: "Android", ios: "iOS" }),
              }),
              defaultOptIn: META.shareAnalytics.default,
          })
        : null;

export const crashReporter =
    !__DEV__ && ENV.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN
        ? new PostHog(ENV.EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN, {
              before_send: [scrubQueryParams, groupStacklessExceptions, dropLaunchUrl],
              captureAppLifecycleEvents: false,
              customAppProperties: (properties) => ({
                  ...properties,
                  $os_name: Platform.select({ android: "Android", ios: "iOS" }),
              }),
              customStorage: crashStorage,
              defaultOptIn: META.shareCrashReports.default,
              disableGeoip: true,
              errorTracking: { autocapture: { uncaughtExceptions: true, unhandledRejections: true } },
              personProfiles: "never",
              setDefaultPersonProperties: false,
          })
        : null;

if (crashReporter) {
    void crashReporter.ready().then(() => {
        crashReporter.reset([PostHogPersistedProperty.OptedOut]);
    });
}

if (purchaseListener) {
    posthog?.setPersonProperties({ autolog_enabled: purchaseListener.apps().length > 0 });
}

// A bare reset() also clears the stored opt-out, so analytics would restart for someone who turned them off.
export function resetAnalyticsIdentity(): void {
    posthog?.reset([
        PostHogPersistedProperty.InstalledAppBuild,
        PostHogPersistedProperty.InstalledAppVersion,
        PostHogPersistedProperty.DeviceId,
        PostHogPersistedProperty.OptedOut,
    ]);
}

export function useScreenTracking() {
    const screen = useSegments().join("/");
    useMirror([screen], () => {
        if (screen) {
            posthog?.screen(screen);
        }
    });
}
