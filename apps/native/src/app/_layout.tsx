import "../../global.css";
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react";
import { RegistryContext } from "@effect/atom-react/RegistryContext";
import { GeistMono_400Regular } from "@expo-google-fonts/geist-mono/400Regular";
import { GeistMono_500Medium } from "@expo-google-fonts/geist-mono/500Medium";
import { InstrumentSerif_400Regular } from "@expo-google-fonts/instrument-serif/400Regular";
import { useConvexAuth } from "convex/react";
import { DrizzleQueryError } from "drizzle-orm";
import { useFonts } from "expo-font";
import { setNotificationHandler } from "expo-notifications";
import type { ErrorBoundaryProps, NativeStackNavigationOptions } from "expo-router";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { PanelUIProvider } from "panelui-native/provider";
import { useTheme } from "panelui-native/theme";
import { useState } from "react";
import type { ReactNode } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { SafeAreaListener, SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { Uniwind, useCSSVariable } from "uniwind";

import { AppLockGate, useAppLockOpen } from "@/components/app-lock-gate";
import { AuthCover, useAuthCovered } from "@/components/auth-cover";
import { CelebrationConfetti } from "@/components/confetti";
import { FreeSyncSheet } from "@/components/free-sync-sheet";
import { HeardFromOpener } from "@/components/heard-from-opener";
import { LocalDataError } from "@/components/local-data-error";
import { PaymentAlertsSheet } from "@/components/payment-alerts-sheet";
import { PendingInviteLink } from "@/components/pending-invite-link";
import { PendingProfileJoin } from "@/components/pending-profile-join";
import { PolicyNoticeSheet } from "@/components/policy-notice-sheet";
import { RecapOfferOpener } from "@/components/recap-offer-opener";
import { Text } from "@/components/text";
import { UpdateSheet } from "@/components/update-sheet";
import { YearSheetOpener } from "@/components/year-sheet-opener";
import { useDatabase, useLocalData } from "@/contexts/local-data-context";
import { RevenueCatSession } from "@/contexts/revenuecat-context";
import { BackgroundWork } from "@/data/background-work";
import { useAccountDeferred, useAccountOfferHeld, useOnboardingSettled } from "@/data/onboarding";
import { useSeededClockPreference } from "@/data/settings";
import { DeferredDeleteProvider } from "@/data/use-deferred-delete";
import type { Database } from "@/db/client";
import { rootStackGroup } from "@/domain/auth-gate";
import { localShellReady, routeSettled } from "@/domain/splash-gate";
import { LanguageProvider, useTranslation } from "@/i18n/context";
import { translateNow } from "@/i18n/runtime";
import { AuthSessionProvider, useAuthSession } from "@/lib/auth-session";
import { cloudRuntime } from "@/lib/cloud-runtime";
import { setCloudSession } from "@/lib/convex";
import { LedgerAdoptionProvider, useLedgerAdoption } from "@/lib/ledger-adoption";
import { useMirror, useWhen } from "@/lib/lifecycle";
import { isBudgetPush } from "@/lib/notification-taps";
import { useScreenTracking } from "@/lib/posthog";
import { useAnalyticsConsent } from "@/lib/posthog-consent";
import { usePostHogIdentity } from "@/lib/posthog-identity";
import { GROUP_ENTRY, ROOT_STACK, SUGGEST_SCREEN } from "@/lib/root-stack";
import type { RootScreen } from "@/lib/root-stack";
import { heightDetent, identityPickerDetent, LARGE_ONLY } from "@/lib/sheet-detents";
import { useAccountOffer } from "@/lib/use-account-offer";
import { useSubscriptionReminderTaps } from "@/lib/use-subscription-reminder-taps";
import { useWalletPushTaps } from "@/lib/use-wallet-push-taps";
import { screenFrameLayout } from "@/navigation/screen-frame";
import { useStackChrome } from "@/navigation/stack-chrome";
import { appAtomRegistry } from "@/state/atom-registry";
import { BODY_FONTS } from "@/theme/body-fonts";
import { useAccent } from "@/theme/use-accent";
import { useApplyThemePreference } from "@/theme/use-theme-preference";

preventAutoHideAsync();

// A budget alert is marked sent server side, so dropping it while the app is open would lose it.
setNotificationHandler({
    handleNotification: async (notification) => {
        const show = isBudgetPush(notification);
        return { shouldPlaySound: show, shouldSetBadge: false, shouldShowBanner: show, shouldShowList: show };
    },
});

export const unstable_settings = {
    anchor: "(tabs)",
};

// Drizzle's message is only the SQL; the SQLite reason lives on `cause`, and support needs it from a screenshot.
function boundaryMessage(error: Error): string {
    if (error instanceof DrizzleQueryError && error.cause instanceof Error) {
        return `${error.cause.message}\n\n${error.message}`;
    }
    return error.message;
}

// Renders in place of the provider tree, so it reads the language off the runtime rather than `useTranslation`.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
    return (
        <View className="bg-background flex-1 items-center justify-center px-8">
            <Text className="font-sans-semibold text-foreground text-title pb-2">
                {translateNow("error.boundary.title")}
            </Text>
            <Text className="text-muted text-subtitle pb-4 text-center">{translateNow("error.boundary.body")}</Text>
            <Text className="text-label text-muted pb-6 text-center" selectable>
                {boundaryMessage(error)}
            </Text>
            <Pressable
                accessibilityRole="button"
                className="bg-accent rounded-full px-6 py-3"
                onPress={() => {
                    retry();
                }}
            >
                <Text className="font-sans-semibold text-accent-foreground text-subtitle">
                    {translateNow("common.retry")}
                </Text>
            </Pressable>
        </View>
    );
}

function CloudRuntimeProvider({ children }: { children: ReactNode }) {
    return (
        <AuthSessionProvider>
            <RevenueCatSession />
            <ActivatedCloudRuntime>{children}</ActivatedCloudRuntime>
        </AuthSessionProvider>
    );
}

function ScreenView() {
    useScreenTracking();
    return null;
}

function Analytics() {
    useAnalyticsConsent();
    return <ScreenView key={usePathname()} />;
}

function ActivatedCloudRuntime({ children }: { children: ReactNode }) {
    const { accountId, billingId } = useAuthSession();
    usePostHogIdentity();
    if (cloudRuntime === null) {
        return children;
    }
    let session: "account" | "guest" | null = null;
    if (billingId !== null) {
        session = accountId === null ? "guest" : "account";
    }
    // Signing in or out remounts the app on the new account; a guest appearing mid-checkout keeps the screen it is on.
    return (
        <ConvexBetterAuthProvider
            authClient={cloudRuntime.authClient}
            client={cloudRuntime.convex}
            key={accountId ?? SIGNED_OUT}
        >
            <CloudAuthMirror session={session} />
            {children}
        </ConvexBetterAuthProvider>
    );
}

const SIGNED_OUT = "signed-out";

function CloudAuthMirror({ session }: { session: "account" | "guest" | null }) {
    const { isAuthenticated } = useConvexAuth();
    const current = isAuthenticated ? session : null;
    useMirror([current], () => {
        setCloudSession(current);
        return () => {
            setCloudSession(null);
        };
    });
    return null;
}

function RootNavigator({ fontsLoaded }: { fontsLoaded: boolean }) {
    const { status } = useLocalData();
    // Above the splash gate: the accent must be written into both themes before the first screen paints.
    useAccent();
    useApplyThemePreference();
    const { theme } = useTheme();
    const isDark = theme === "dark";
    const [splashHidden, setSplashHidden] = useState(false);
    const [background, card, text, border, primary] = useCSSVariable([
        "--background",
        "--color-card",
        "--foreground",
        "--border",
        "--color-tint",
    ]);

    const hideSplash = () => {
        hideAsync();
        setSplashHidden(true);
    };

    // An error surface beats an indefinite splash, but it is in the owner's language, so it waits on the catalog.
    const failed = fontsLoaded && status === "error";
    if (failed && !splashHidden) {
        setSplashHidden(true);
    }

    useWhen(failed, () => {
        void hideAsync();
    });

    const base = isDark ? DarkTheme : DefaultTheme;

    if (localShellReady({ data: status, fontsLoaded })) {
        return (
            <LedgerAdoptionProvider>
                <RouteGate hideSplash={hideSplash} splashHidden={splashHidden}>
                    <BackgroundWork />
                    <StatusBar style={isDark ? "light" : "dark"} />

                    <ThemeProvider
                        value={{
                            ...base,
                            // `primary` too, or React Navigation keeps its own iOS blue on native toolbar buttons.
                            colors: {
                                ...base.colors,
                                background: background ?? base.colors.background,
                                border: border ?? base.colors.border,
                                card: card ?? base.colors.card,
                                primary: primary ?? base.colors.primary,
                                text: text ?? base.colors.text,
                            },
                            dark: isDark,
                        }}
                    >
                        <AuthCover>
                            <AppLockGate>
                                <RootStack />
                                <Analytics />
                                <UpdateSheet />
                                <PolicyNoticeSheet />
                                <FreeSyncSheet />
                                <PaymentAlertsSheet />
                                <CelebrationConfetti />
                            </AppLockGate>
                        </AuthCover>
                    </ThemeProvider>
                </RouteGate>
            </LedgerAdoptionProvider>
        );
    }

    // Latched on the splash because `retry()` walks the status back to `opening`: blanking then would empty the
    // screen for the attempt, and permanently if the migration never answers on a locked or corrupt file.
    if (!splashHidden) {
        return null;
    }

    return <LocalDataError />;
}

// Holds the splash until `rootStackGroup` can name a destination. `AuthCover` stays: a sign-in re-enters
// `resolving` long after launch, where a splash is not the right cover.
function RouteGate({
    children,
    hideSplash,
    splashHidden,
}: {
    children: ReactNode;
    hideSplash: () => void;
    splashHidden: boolean;
}) {
    const { gate } = useAuthSession();
    const { status } = useLedgerAdoption();
    const settled = routeSettled({ adoption: status, gate });

    useWhen(settled, () => {
        hideSplash();
    });

    if (!(settled || splashHidden)) {
        return null;
    }

    return children;
}

function AccountOffer({ db, ready }: { db: Database; ready: boolean }) {
    useAccountOffer(db, ready);
    return null;
}

// Split out so `useDatabase` is only called below the splash gate, where the database is guaranteed open.
function RootStack() {
    const db = useDatabase();
    const t = useTranslation();
    const onboarded = useOnboardingSettled(db);
    const deferred = useAccountDeferred(db);
    const held = useAccountOfferHeld(db);
    const { gate } = useAuthSession();
    const { status: adoption } = useLedgerAdoption();
    const { height: windowHeight } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const pickerDetent = identityPickerDetent(windowHeight, insets);
    // Header chrome comes from `useStackChrome`, which has an Android sibling.
    const chrome = useStackChrome();
    const chromeOptions = (screen: RootScreen): NativeStackNavigationOptions => {
        switch (screen.chrome) {
            case "titled":
            case "fitSheet":
            case "modal":
            case "search": {
                return chrome[screen.chrome](t(screen.titleKey));
            }
            case "sheet": {
                // Leave room for the native header and both action rows on short phones.
                const detent =
                    screen.detent === "guide" ? Math.min(0.94, heightDetent(632, windowHeight, insets)) : screen.detent;
                return chrome.sheet({ detent, title: t(screen.titleKey) });
            }
            case "pickerSheet":
            case "identityPicker": {
                return chrome[screen.chrome](pickerDetent);
            }
            default: {
                return chrome[screen.chrome];
            }
        }
    };
    const screenOptions = (screen: RootScreen): NativeStackNavigationOptions =>
        screen.locked
            ? { ...chromeOptions(screen), gestureEnabled: false, headerBackVisible: false }
            : chromeOptions(screen);
    const lockOpen = useAppLockOpen();
    const covered = useAuthCovered();
    useSeededClockPreference(db);

    const group = rootStackGroup({
        deferred,
        gate,
        held,
        onboarded,
        reconciled: adoption === "settled",
    });
    // A sheet opened over the lock or restoring cover shows the entry on top of it. The tap stays the last response
    // until a handler clears it, so holding the hooks back delays it rather than dropping it.
    const tapsReady = group === "ledger" && lockOpen && !covered;
    useWalletPushTaps(db, tapsReady, group === "ledger");
    useSubscriptionReminderTaps(db, tapsReady);

    return (
        <>
            <AccountOffer db={db} ready={tapsReady} />
            <RecapOfferOpener db={db} ready={tapsReady} />
            <YearSheetOpener db={db} ready={tapsReady} />
            <HeardFromOpener db={db} ready={tapsReady} />
            <PendingProfileJoin ready={tapsReady} />
            <PendingInviteLink ready={tapsReady} />
            <Stack screenLayout={screenFrameLayout}>
                {ROOT_STACK.map(({ group: name, screens }) => (
                    <Stack.Protected guard={group === name} key={name} redirectTo={GROUP_ENTRY[group]}>
                        {screens.map((screen) => (
                            <Stack.Screen key={screen.name} name={screen.name} options={screenOptions(screen)} />
                        ))}
                    </Stack.Protected>
                ))}
                <Stack.Protected guard={group === "ledger"} redirectTo={GROUP_ENTRY[group]}>
                    <Stack.Screen
                        name={SUGGEST_SCREEN}
                        options={{ ...chrome.pickerSheet(1), sheetAllowedDetents: LARGE_ONLY }}
                    />
                </Stack.Protected>
            </Stack>
        </>
    );
}

export default function RootLayout() {
    const [fontsLoaded] = useFonts({
        ...BODY_FONTS,
        GeistMono_400Regular,
        GeistMono_500Medium,
        InstrumentSerif_400Regular,
    });

    return (
        <RegistryContext value={appAtomRegistry}>
            <SafeAreaProvider>
                <SafeAreaListener
                    onChange={({ insets }) => {
                        Uniwind.updateInsets(insets);
                    }}
                >
                    <PanelUIProvider>
                        <LanguageProvider>
                            <CloudRuntimeProvider>
                                <DeferredDeleteProvider>
                                    <RootNavigator fontsLoaded={fontsLoaded} />
                                </DeferredDeleteProvider>
                            </CloudRuntimeProvider>
                        </LanguageProvider>
                    </PanelUIProvider>
                </SafeAreaListener>
            </SafeAreaProvider>
        </RegistryContext>
    );
}
