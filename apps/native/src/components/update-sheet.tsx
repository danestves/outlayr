import { useAtom, useAtomValue } from "@effect/atom-react/Hooks";
import * as Cause from "effect/Cause";
import * as Atom from "effect/reactivity/Atom";
import { useSegments } from "expo-router";
import { isEnabled, useUpdates } from "expo-updates";
import { BottomSheet } from "panelui-native/components/bottom-sheet";
import { Button } from "panelui-native/components/button";
import { cn } from "panelui-native/utils/cn";
import { useRef, useState } from "react";
import { AppState, Platform, useWindowDimensions, View } from "react-native";
import type { AppStateStatus } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { useAppLockOpen } from "@/components/app-lock-gate";
import { useAuthCovered } from "@/components/auth-cover";
import { MonoLabel } from "@/components/mono-label";
import { Text } from "@/components/text";
import { useSheetInsets } from "@/components/use-sheet-insets";
import { describeUpdate } from "@/domain/app-update";
import { formatChargeDate } from "@/domain/dates";
import { useLanguage, useTranslation } from "@/i18n/context";
import { subscribeAppState } from "@/lib/app-state";
import { APP_VERSION } from "@/lib/app-version";
import { useEventListener } from "@/lib/lifecycle";
import { appAtomRegistry } from "@/state/atom-registry";
import { AppUpdateError, applyUpdateCommand, checkForUpdateCommand } from "@/state/settings-flow-commands";
import { fireAtomCommand, useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

const CHECKS_UPDATES = isEnabled && !__DEV__;

const NOOP = () => undefined;

const NOTES_MAX_SCREEN_SHARE = 0.5;

type UpdateState = "idle" | "busy" | "failed";

const dismissedUpdateAtom = Atom.make<string | null>(null).pipe(
    Atom.keepAlive,
    Atom.withLabel("update-sheet:dismissed")
);

export function useUpdateWaiting(): boolean {
    const { language } = useLanguage();
    const update = describeUpdate(useUpdates().availableUpdate, language);
    const dismissedId = useAtomValue(dismissedUpdateAtom);
    return update !== null && update.id !== dismissedId;
}

function updateFailure(cause: Cause.Cause<AppUpdateError>) {
    const failure = Cause.squash(cause);
    return failure instanceof AppUpdateError ? failure.cause : failure;
}

// Waits for the tabs with no cover up: UIKit drops a sheet asked for over a modal route, and one over the lock screen
// blocks Unlock.
export function UpdateSheet() {
    const { language } = useLanguage();
    const { availableUpdate, downloadedUpdate } = useUpdates();
    const update = describeUpdate(availableUpdate, language);
    const onTabs = useSegments()[0] === "(tabs)";
    const lockOpen = useAppLockOpen();
    const covered = useAuthCovered();
    const [dismissedId, setDismissedId] = useAtom(dismissedUpdateAtom);
    const [state, setState] = useState<UpdateState>("idle");

    const applyUpdate = useAtomAction(applyUpdateCommand, {
        onFailure: (cause) => {
            console.warn("[outlayr] update failed", updateFailure(cause));
            setState("failed");
        },
    });
    const [shown, setShown] = useState(update);
    if (update && update.id !== shown?.id) {
        setShown(update);
    }

    const phase = useRef(AppState.currentState);
    useEventListener<[AppStateStatus], undefined>(
        (listener) => {
            if (!CHECKS_UPDATES) {
                return NOOP;
            }
            phase.current = AppState.currentState;
            return subscribeAppState(listener);
        },
        (next) => {
            const returned = phase.current === "background" && next === "active";
            phase.current = next;
            if (!returned) {
                return;
            }
            setDismissedId(null);
            setState((current) => (current === "failed" ? "idle" : current));
            fireAtomCommand(appAtomRegistry, checkForUpdateCommand, undefined, {
                onFailure: (cause) => console.warn("[outlayr] update check failed", updateFailure(cause)),
            });
        }
    );

    if (!shown) {
        return null;
    }

    const dismiss = () => {
        setDismissedId(shown.id);
        setState((current) => (current === "failed" ? "idle" : current));
    };

    const apply = () => {
        setState("busy");
        applyUpdate({ downloaded: downloadedUpdate?.updateId === shown.id });
    };

    const open = update !== null && update.id !== dismissedId && onTabs && lockOpen && !covered;

    return <UpdateSheetView onApply={apply} onDismiss={dismiss} open={open} state={state} update={shown} />;
}

export function UpdateSheetView({
    update,
    state,
    open,
    onApply,
    onDismiss,
}: {
    readonly update: { at: Date; notes: string[] };
    readonly state: UpdateState;
    readonly open: boolean;
    readonly onApply: () => void;
    readonly onDismiss: () => void;
}) {
    const t = useTranslation();
    const { language } = useLanguage();
    const colors = useColors();
    const sheetInsets = useSheetInsets();
    const { height: screenHeight } = useWindowDimensions();
    const busy = state === "busy";
    const notes = update.notes.map((note, index) => (
        <Text
            className={cn(
                "border-border text-body text-foreground border-t py-2.5 leading-snug",
                index === update.notes.length - 1 && "border-b"
            )}
            key={note}
        >
            {note}
        </Text>
    ));

    return (
        <BottomSheet
            native
            nativeBackground={colors.background}
            onOpenChange={(next) => {
                if (!next) {
                    onDismiss();
                }
            }}
            open={open}
        >
            <SafeAreaInsetsContext.Provider value={sheetInsets}>
                <BottomSheet.Content size="auto">
                    <View className="gap-1 pb-4">
                        <Text accessibilityRole="header" className="text-foreground font-sans-semibold text-title">
                            {t("update.title")}
                        </Text>
                        <MonoLabel>
                            {t("update.meta", {
                                date: formatChargeDate(update.at, undefined, language),
                                version: APP_VERSION,
                            })}
                        </MonoLabel>
                    </View>
                    {/* Only Android caps the native sheet, so only there do long notes scroll above the buttons. */}
                    {Platform.OS === "android" ? (
                        <BottomSheet.Body className="mb-5" style={{ maxHeight: screenHeight * NOTES_MAX_SCREEN_SHARE }}>
                            {notes}
                        </BottomSheet.Body>
                    ) : (
                        <View className="pb-5">{notes}</View>
                    )}
                    {state === "failed" ? (
                        <Text className="text-danger text-subtitle pb-3">{t("update.failed")}</Text>
                    ) : null}
                    <Button
                        className="rounded-full"
                        disabled={busy}
                        fullWidth
                        onPress={onApply}
                        size="md"
                        variant="primary"
                    >
                        {t(busy ? "update.updating" : "update.now")}
                    </Button>
                    {busy ? null : (
                        <Button className="mt-2.5 rounded-full" fullWidth onPress={onDismiss} size="md" variant="ghost">
                            {t("update.later")}
                        </Button>
                    )}
                </BottomSheet.Content>
            </SafeAreaInsetsContext.Provider>
        </BottomSheet>
    );
}
