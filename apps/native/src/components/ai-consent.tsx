import CheckmarkCircle02Icon from "@hugeicons-pro/core-solid-rounded/CheckmarkCircle02Icon";
import ChevronDownIcon from "@hugeicons-pro/core-stroke-rounded/ChevronDownIcon";
import Image01Icon from "@hugeicons-pro/core-stroke-rounded/Image01Icon";
import Mic01Icon from "@hugeicons-pro/core-stroke-rounded/Mic01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as Cause from "effect/Cause";
import { useRouter } from "expo-router";
import { BottomSheet } from "panelui-native/components/bottom-sheet";
import { Button } from "panelui-native/components/button";
import { cn } from "panelui-native/utils/cn";
import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppLockOpen } from "@/components/app-lock-gate";
import { useAuthCovered } from "@/components/auth-cover";
import { Ori } from "@/components/ori";
import { Text } from "@/components/text";
import { useSheetInsets } from "@/components/use-sheet-insets";
import { useDatabase } from "@/contexts/local-data-context";
import { useAiConsent } from "@/data/settings";
import type { Database } from "@/db/client";
import type { TranslationKey } from "@/i18n/catalog";
import { useLanguage, useTranslation } from "@/i18n/context";
import { openInAppBrowser } from "@/lib/app-handoff";
import { legalUrl } from "@/lib/legal-url";
import { SILENT } from "@/state/atom-command";
import { saveAiConsentCommand } from "@/state/settings-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

const FEATURES = [
    { sends: "aiConsent.voiceSends", title: "aiConsent.voice" },
    { sends: "aiConsent.scanSends", title: "aiConsent.scan" },
    { sends: "aiConsent.planScanSends", title: "aiConsent.planScan" },
    { sends: "aiConsent.statementSends", title: "aiConsent.statement" },
    { sends: "aiConsent.suggestionsSends", title: "aiConsent.suggestions" },
    { sends: "aiConsent.notificationsSends", title: "aiConsent.notifications" },
    { sends: "aiConsent.lookupSends", title: "aiConsent.lookup" },
] as const satisfies readonly { sends: TranslationKey; title: TranslationKey }[];

const ASK_COPY = {
    general: { accept: "aiConsent.allow", lead: "aiConsent.lead", title: "aiConsent.title" },
    plan: { accept: "aiConsent.plan.allow", lead: "aiConsent.plan.lead", title: "aiConsent.plan.title" },
    receipt: {
        accept: "aiConsent.receipt.allow",
        lead: "aiConsent.receipt.lead",
        title: "aiConsent.receipt.title",
    },
    voice: { accept: "aiConsent.voice.allow", lead: "aiConsent.voice.lead", title: "aiConsent.voice.title" },
} as const satisfies Record<string, { accept: TranslationKey; lead: TranslationKey; title: TranslationKey }>;

export type AiConsentAsk = keyof typeof ASK_COPY;

// A voice, receipt or plan answer also turns on the rest of the AI features; say so where nobody expects it.
const ALSO_ON: ReadonlySet<AiConsentAsk> = new Set(["plan", "receipt", "voice"]);

const ORI_SIZE = 44;
const BACKDROP_CIRCLE = 176;
const BACKDROP_ICON = 64;

// Leaves the sheet room for the buttons: the details list outgrows a phone screen at the default text size.
const INTRO_MAX_SCREEN_SHARE = 0.6;

// panelui sizes a native sheet to the window, but the open iPhone Duo draws it as a 653pt card.
const CARD_WIDTH = 653;
const SHEET_FIT = "max-w-[653px]";

// The folded Duo centers the sheet's content in the safe area, which pushes a window-wide sheet off its left edge.
function useSheetShift() {
    const { left, right } = useSafeAreaInsets();
    const { width } = useWindowDimensions();
    return width > CARD_WIDTH ? 0 : Math.max((right - left) / 2, 0);
}

export function useRecordAiConsent() {
    const saveAiConsent = useAtomAction(
        saveAiConsentCommand,
        { onFailure: (cause) => console.error("Saving the AI consent failed", Cause.squash(cause)) },
        SILENT
    );
    return (db: Database, allowed: boolean): void => saveAiConsent({ allowed, db });
}

export function AiConsentDetails() {
    const t = useTranslation();
    const { language } = useLanguage();
    return (
        <View>
            {FEATURES.map((feature, index) => (
                <View
                    className={cn("border-border border-t py-2.5", index === FEATURES.length - 1 && "border-b")}
                    key={feature.title}
                >
                    <Text className="text-body text-foreground">{t(feature.title)}</Text>
                    <Text className="text-footnote text-muted pt-0.5 leading-snug">{t(feature.sends)}</Text>
                </View>
            ))}
            <View className="pt-3">
                <Text className="text-footnote text-muted leading-snug">
                    {t("aiConsent.fine")}{" "}
                    <Text
                        accessibilityRole="link"
                        className="text-tint"
                        onPress={() => openInAppBrowser(legalUrl("privacy", language, "ai"))}
                    >
                        {t("aiConsent.privacy")}
                    </Text>
                </Text>
            </View>
        </View>
    );
}

/** The whole feature list, folded away until asked for, so the ask stays one small block. */
export function AiConsentDetailsDisclosure({ className }: { className?: string }) {
    const t = useTranslation();
    const colors = useColors();
    const [open, setOpen] = useState(false);
    return (
        <View className={className}>
            <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                className="flex-row items-center gap-1 py-3"
                onPress={() => setOpen((current) => !current)}
            >
                <Text className="text-body text-foreground">{t("aiConsent.details")}</Text>
                <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
                    <HugeiconsIcon color={colors.muted} icon={ChevronDownIcon} size={16} />
                </View>
            </Pressable>
            {open ? <AiConsentDetails /> : null}
        </View>
    );
}

export function AiConsentAlsoOn() {
    const t = useTranslation();
    const colors = useColors();
    return (
        <View className="flex-row items-center gap-1.5 pt-3">
            <HugeiconsIcon color={colors.income} icon={CheckmarkCircle02Icon} size={15} />
            <Text className="text-footnote text-muted flex-1 leading-snug">{t("aiConsent.alsoOn")}</Text>
        </View>
    );
}

function AiConsentPromptBody({ ask }: { ask: AiConsentAsk }) {
    const t = useTranslation();
    const copy = ASK_COPY[ask];
    return (
        <View>
            <View className="flex-row items-center gap-2">
                <Ori pose="happy" size={ORI_SIZE} />
                <Text accessibilityRole="header" className="text-foreground font-sans-semibold text-title flex-1">
                    {t(copy.title)}
                </Text>
            </View>
            <Text className="text-muted text-subtitle pt-1 leading-snug">{t(copy.lead)}</Text>
            {ALSO_ON.has(ask) ? <AiConsentAlsoOn /> : null}
            <AiConsentDetailsDisclosure className="pt-1" />
        </View>
    );
}

function AiConsentActions({ ask, onAnswer }: { ask: AiConsentAsk; onAnswer: (allowed: boolean) => void }) {
    const t = useTranslation();
    return (
        <View className="flex-row gap-2.5">
            <View className="flex-1">
                <Button
                    className="rounded-full"
                    fullWidth
                    onPress={() => onAnswer(false)}
                    size="md"
                    variant="secondary"
                >
                    {t("aiConsent.notNow")}
                </Button>
            </View>
            <View className="flex-1">
                <Button className="rounded-full" fullWidth onPress={() => onAnswer(true)} size="md" variant="primary">
                    {t(ASK_COPY[ask].accept)}
                </Button>
            </View>
        </View>
    );
}

const GATE_ICON = { plan: Image01Icon, voice: Mic01Icon } as const;

type GateAsk = keyof typeof GATE_ICON;

/** Nothing behind the ask records or reads: the backdrop is a still, muted icon. */
function AiConsentBackdrop({ ask }: { ask: GateAsk }) {
    const colors = useColors();
    return (
        <View className="bg-background flex-1 items-center justify-center" pointerEvents="none">
            <View
                className="items-center justify-center rounded-full"
                style={{ backgroundColor: colors.surfaceSecondary, height: BACKDROP_CIRCLE, width: BACKDROP_CIRCLE }}
            >
                <HugeiconsIcon color={colors.muted} icon={GATE_ICON[ask]} size={BACKDROP_ICON} strokeWidth={1.4} />
            </View>
        </View>
    );
}

// Asked on the screen that needs consent, before it mounts the recorder or sends a photo.
export function AiConsentGate({ ask }: { ask: GateAsk }) {
    const db = useDatabase();
    const router = useRouter();
    const consent = useAiConsent(db);
    const recordAiConsent = useRecordAiConsent();
    const answer = (allowed: boolean) => {
        if (allowed || consent !== "allowed") {
            recordAiConsent(db, allowed);
        }
        if (!allowed) {
            router.back();
        }
    };
    return (
        <View className="bg-background android:pt-safe flex-1">
            <AiConsentBackdrop ask={ask} />
            <AiConsentPromptSheet ask={ask} onAnswer={answer} open />
        </View>
    );
}

export function AiConsentPromptSheet({
    ask = "general",
    onAnswer,
    open,
}: {
    ask?: AiConsentAsk;
    onAnswer: (allowed: boolean) => void;
    open: boolean;
}) {
    const colors = useColors();
    const sheetInsets = useSheetInsets();
    const { height: screenHeight } = useWindowDimensions();
    const paddingLeft = useSheetShift();
    // A native sheet draws above the app lock, so it would stay answerable while locked.
    const lockOpen = useAppLockOpen();
    const covered = useAuthCovered();
    const shown = open && lockOpen && !covered;
    return (
        <BottomSheet
            native
            nativeBackground={colors.background}
            onOpenChange={(next) => {
                // Only a swipe the person made is a Not now, not a close this render asked for (an answer, a lock).
                if (!next && shown) {
                    onAnswer(false);
                }
            }}
            open={shown}
        >
            <SafeAreaInsetsContext.Provider value={sheetInsets}>
                <BottomSheet.Content className={SHEET_FIT} size="auto">
                    <BottomSheet.Body style={{ maxHeight: screenHeight * INTRO_MAX_SCREEN_SHARE }}>
                        <View style={{ paddingLeft }}>
                            <AiConsentPromptBody ask={ask} />
                        </View>
                    </BottomSheet.Body>
                    <View className="pt-5" style={{ paddingLeft }}>
                        <AiConsentActions ask={ask} onAnswer={onAnswer} />
                    </View>
                </BottomSheet.Content>
            </SafeAreaInsetsContext.Provider>
        </BottomSheet>
    );
}
