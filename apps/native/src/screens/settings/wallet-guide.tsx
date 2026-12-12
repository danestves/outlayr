import ArrowDown01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowDown01Icon";
import ArrowLeft01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons-pro/core-stroke-rounded/ArrowRight01Icon";
import PlusSignIcon from "@hugeicons-pro/core-stroke-rounded/PlusSignIcon";
import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import Wallet01Icon from "@hugeicons-pro/core-stroke-rounded/Wallet01Icon";
import WalletCardsIcon from "@hugeicons-pro/core-stroke-rounded/WalletCardsIcon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { HeaderHeightContext } from "expo-router/react-navigation";
import { Button } from "panelui-native/components/button";
import { use, useRef, useState } from "react";
import type { ComponentType } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { ImageRequireSource, ScrollViewInstance } from "react-native";
import Animated, {
    cubicBezier,
    Easing,
    FadeIn,
    FadeOut,
    LinearTransition,
    ReduceMotion,
    useReducedMotion,
    ZoomIn,
    ZoomOut,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import bankApp from "@/assets/images/recipe/bank-app.jpg";
import bankEnable from "@/assets/images/recipe/bank-enable.jpg";
import bankInstall from "@/assets/images/recipe/bank-install.jpg";
import boundFrame from "@/assets/images/recipe/bound.jpg";
import pickerFrame from "@/assets/images/recipe/picker.jpg";
import triggersFrame from "@/assets/images/recipe/triggers.jpg";
import { CloseToolbar } from "@/components/close-toolbar";
import { SheetHeader } from "@/components/sheet-header";
import { Text } from "@/components/text";
import { cn } from "@/components/tw";
import { useBankTexts } from "@/hooks/use-bank-texts";
import type { TranslationKey } from "@/i18n/catalog";
import { useTranslation } from "@/i18n/context";
import { useAppForeground } from "@/lib/app-state";
import type { AutologSurface } from "@/lib/autolog-events";
import { useOnChange } from "@/lib/lifecycle";
import { openListenerAccess, usePurchaseListener } from "@/lib/use-purchase-listener";
import { TRIGGERS_IN_SHORTCUTS, WALLET_SHORTCUT_URL } from "@/lib/wallet-shortcut";
import { useScreenSize } from "@/navigation/screen-frame";
import { useColors } from "@/theme/use-colors";

import { notificationChapters, textChapters } from "./notification-chapters";
import { openShortcuts, useWalletGuideLaunch } from "./use-wallet-guide-launch";

const CURVE = [0.23, 1, 0.32, 1] as const;
const SLIDE_EASING = cubicBezier(...CURVE);
const ACTION_EASING = Easing.bezier(...CURVE).factory();
const ACTION_LAYOUT = LinearTransition.duration(280).easing(ACTION_EASING).reduceMotion(ReduceMotion.System);
const BACK_IN = ZoomIn.duration(240).easing(ACTION_EASING).reduceMotion(ReduceMotion.System);
const BACK_OUT = ZoomOut.duration(150).easing(ACTION_EASING).reduceMotion(ReduceMotion.System);
const SHORTCUTS_IN = FadeIn.delay(80).duration(200).reduceMotion(ReduceMotion.System);
const SHORTCUTS_OUT = FadeOut.duration(120).reduceMotion(ReduceMotion.System);

export interface GuideFrame {
    source: ImageRequireSource;
    tapX?: number;
    top: number;
    height: number;
}

export interface GuideChapter {
    visual: GuideFrame | ComponentType;
    direction: TranslationKey;
    label: TranslationKey;
    title: TranslationKey;
}

interface GuidePathConfig {
    readonly chapters: readonly [GuideChapter, GuideChapter, GuideChapter];
    readonly title: TranslationKey;
}

// The highlighted rows are measured in the original 332 × 720 captures.
const WALLET_TRIGGER = { source: triggersFrame, top: 156, height: 46 };
const OUTLAYR_ACTION = { source: pickerFrame, top: 360, height: 42 };
const WALLET_FIELDS = { source: boundFrame, top: 337, height: 101 };

const CHAPTERS = {
    linked: {
        chapters: [
            {
                visual: AddControl,
                direction: "settings.wallet.guide.linkedAddDirection",
                label: "settings.wallet.guide.shortcut",
                title: "settings.wallet.guide.linkedAddTitle",
            },
            {
                visual: ToggleControl,
                direction: "settings.wallet.guide.linkedEnableDirection",
                label: "settings.wallet.guide.enable",
                title: "settings.wallet.guide.linkedEnableTitle",
            },
            {
                visual: CheckControl,
                direction: "settings.wallet.guide.linkedCheckDirection",
                label: "settings.wallet.guide.try",
                title: "settings.wallet.guide.linkedCheckTitle",
            },
        ],
        title: "settings.wallet.guide.title",
    },
    bank: {
        chapters: [
            {
                visual: { source: bankInstall, top: 655, height: 45 },
                direction: "settings.wallet.guide.bankAddDirection",
                label: "settings.wallet.guide.shortcut",
                title: "settings.wallet.guide.linkedAddTitle",
            },
            {
                visual: { source: bankApp, top: 134, height: 60, tapX: 100 },
                direction: "settings.wallet.guide.bankPickDirection",
                label: "settings.wallet.guide.apps",
                title: "settings.wallet.guide.bankPickTitle",
            },
            {
                visual: { source: bankEnable, top: 159, height: 110, tapX: 232 },
                direction: "settings.wallet.guide.bankEnableDirection",
                label: "settings.wallet.guide.enable",
                title: "settings.wallet.guide.bankEnableTitle",
            },
        ],
        title: "settings.wallet.guide.bankTitle",
    },
    manual27: {
        chapters: [
            {
                direction: "settings.wallet.guide.v27WalletDirection",
                visual: WALLET_TRIGGER,
                label: "settings.wallet.guide.wallet",
                title: "settings.wallet.guide.v27WalletTitle",
            },
            {
                direction: "settings.wallet.guide.v27ActionDirection",
                visual: OUTLAYR_ACTION,
                label: "settings.wallet.guide.action",
                title: "settings.wallet.guide.v27ActionTitle",
            },
            {
                direction: "settings.wallet.guide.v27FieldsDirection",
                visual: WALLET_FIELDS,
                label: "settings.wallet.guide.fields",
                title: "settings.wallet.guide.fieldsTitle",
            },
        ],
        title: "settings.wallet.guide.title",
    },
    manualLegacy: {
        chapters: [
            {
                visual: LegacyControl,
                direction: "settings.wallet.guide.legacyWalletDirection",
                label: "settings.wallet.guide.wallet",
                title: "settings.wallet.guide.legacyWalletTitle",
            },
            {
                direction: "settings.wallet.guide.legacyActionDirection",
                visual: OUTLAYR_ACTION,
                label: "settings.wallet.guide.action",
                title: "settings.wallet.guide.legacyActionTitle",
            },
            {
                direction: "settings.wallet.guide.legacyFieldsDirection",
                visual: WALLET_FIELDS,
                label: "settings.wallet.guide.fields",
                title: "settings.wallet.guide.fieldsTitle",
            },
        ],
        title: "settings.wallet.guide.title",
    },
    android: {
        chapters: notificationChapters,
        title: "settings.wallet.guide.androidTitle",
    },
    texts: {
        chapters: textChapters,
        title: "settings.wallet.guide.textsTitle",
    },
} satisfies Record<string, GuidePathConfig>;

export type WalletGuidePath = keyof typeof CHAPTERS;

export const HAS_SHARED_SHORTCUT = WALLET_SHORTCUT_URL != null && TRIGGERS_IN_SHORTCUTS;

/** iOS 27 installs the shared link's automation whole; older versions build it inside Shortcuts. */
export function resolveWalletGuidePath(shared: boolean): WalletGuidePath {
    if (shared) {
        return "linked";
    }
    if (TRIGGERS_IN_SHORTCUTS) {
        return "manual27";
    }
    return "manualLegacy";
}

function guidePath(requested: string | undefined, canUseTexts: boolean): WalletGuidePath {
    if (Platform.OS === "android") {
        return requested === "texts" && canUseTexts ? "texts" : "android";
    }
    if (requested === "bank" && TRIGGERS_IN_SHORTCUTS) {
        return "bank";
    }
    return resolveWalletGuidePath(HAS_SHARED_SHORTCUT && requested !== "manual27");
}

export function WalletGuide({ surface }: { surface: AutologSurface }) {
    const router = useRouter();
    const params = useLocalSearchParams<{ path?: string }>();
    const t = useTranslation();
    const colors = useColors();
    const insets = useSafeAreaInsets();
    const headerHeight = use(HeaderHeightContext) ?? 0;
    const scroll = useRef<ScrollViewInstance>(null);
    const bankTexts = useBankTexts();
    const path = guidePath(params.path, bankTexts !== null);
    const { getShortcut, getBankShortcut, openBankStep } = useWalletGuideLaunch(surface);
    const onGetShortcut = path === "bank" ? getBankShortcut : getShortcut;
    const onOpenShortcuts = path === "bank" ? openBankStep : openShortcuts;
    const [index, setIndex] = useState(0);
    const awaitingReturn = useRef(false);
    const awaitingGrant = useRef(false);
    const [listener] = usePurchaseListener();
    const foreground = useAppForeground();
    const { height, width } = useScreenSize();
    const { chapters, title } = CHAPTERS[path];
    const chapter = chapters[index] ?? chapters[0];
    const visualHeight = Math.round(Math.min(width * 0.56, Math.max(160, height * 0.32), 228));
    const android = path === "android" || path === "texts";
    // In Settings, only the individual sender switches should enable logging from Messages.
    const enableTexts = path === "texts" && surface === "onboarding";
    const granted = enableTexts ? bankTexts?.done === true : listener.enabled;

    useOnChange([index], () => {
        scroll.current?.scrollTo({ animated: false, y: 0 });
    });
    const installing = (path === "linked" || path === "bank") && index === 0;
    const last = index === chapters.length - 1;

    // Shortcuts reports a successful handoff even if the user cancels installation.
    useOnChange([foreground], ([next], [previous]) => {
        if (next && !previous && awaitingReturn.current) {
            awaitingReturn.current = false;
            setIndex((current) => (current === 0 ? 1 : current));
        }
    });

    // Android returns from Settings with either grant or denial; only the grant moves the guide on.
    useOnChange([granted], ([next]) => {
        if (android && next && awaitingGrant.current) {
            awaitingGrant.current = false;
            setIndex((current) => (current === 0 ? 1 : current));
        }
    });

    let actionLabel: TranslationKey = "common.next";
    if (installing) {
        actionLabel = "settings.wallet.guide.addShortcut";
    } else if (android && index === 0 && !granted) {
        actionLabel = enableTexts && listener.enabled ? "onboarding.bankTexts.action" : "settings.wallet.allowAccess";
    } else if (last) {
        actionLabel = "common.done";
    }

    const advance = () => {
        if (android && index === 0) {
            if (granted) {
                setIndex(1);
                return;
            }
            awaitingGrant.current = true;
            if (enableTexts) {
                bankTexts?.onSetUp();
            } else {
                openListenerAccess({ surface, trigger: "notification_access" });
            }
            return;
        }
        if (installing) {
            onGetShortcut(() => {
                awaitingReturn.current = true;
            });
        } else if (last) {
            router.back();
        } else {
            setIndex(index + 1);
        }
    };

    const goTo = (position: number) => {
        awaitingReturn.current = false;
        awaitingGrant.current = false;
        setIndex(position);
    };

    return (
        <View
            className="ios:bg-background flex-1"
            style={{ paddingBottom: insets.bottom + 16, paddingTop: android ? 0 : headerHeight }}
        >
            {android ? (
                <SheetHeader title={t(title)} />
            ) : (
                <>
                    <Stack.Screen.Title>{t(title)}</Stack.Screen.Title>
                    <CloseToolbar placement="right" />
                </>
            )}
            <View className="flex-row gap-1 px-5 pt-1">
                {chapters.map((item, position) => (
                    <Segment
                        current={position === index}
                        key={item.title}
                        label={t(item.label)}
                        onPress={() => goTo(position)}
                        reached={position <= index}
                    />
                ))}
            </View>

            <ScrollView
                ref={scroll}
                contentInsetAdjustmentBehavior="never"
                contentContainerStyle={{
                    flexGrow: 1,
                    paddingBottom: 8,
                    paddingHorizontal: 20,
                    paddingTop: 12,
                }}
                showsVerticalScrollIndicator={false}
                style={{ flex: 1 }}
            >
                <GuideVisual chapters={chapters} height={visualHeight} index={index} />
                <Animated.View className="grow items-center justify-center gap-1.5 pt-4" layout={ACTION_LAYOUT}>
                    <Text className="text-foreground text-title font-sans-semibold text-center leading-tight">
                        {t(chapter.title)}
                    </Text>
                    <Text className="text-muted text-body text-center leading-snug">{t(chapter.direction)}</Text>
                </Animated.View>
            </ScrollView>

            <Animated.View className="flex-row items-center gap-2.5 px-5 pt-3" layout={ACTION_LAYOUT}>
                {index > 0 ? (
                    <Animated.View entering={BACK_IN} exiting={BACK_OUT}>
                        <Pressable
                            accessibilityLabel={t("common.back")}
                            accessibilityRole="button"
                            className="bg-surface-secondary h-12 w-12 items-center justify-center rounded-full active:opacity-60"
                            onPress={() => goTo(index - 1)}
                        >
                            <HugeiconsIcon
                                color={colors.foreground}
                                icon={ArrowLeft01Icon}
                                size={20}
                                strokeWidth={2.2}
                            />
                        </Pressable>
                    </Animated.View>
                ) : null}
                <Animated.View layout={ACTION_LAYOUT} style={{ flex: 1 }}>
                    <Button className="rounded-full" fullWidth onPress={advance} size="lg" variant="primary">
                        {t(actionLabel)}
                    </Button>
                </Animated.View>
            </Animated.View>

            {android || installing ? null : (
                <Animated.View className="px-5 pt-2" entering={SHORTCUTS_IN} exiting={SHORTCUTS_OUT}>
                    <Button
                        className="rounded-full"
                        fullWidth
                        onPress={() => onOpenShortcuts(index)}
                        size="md"
                        variant="ghost"
                    >
                        {t("settings.wallet.open")}
                    </Button>
                </Animated.View>
            )}
        </View>
    );
}

function Segment({
    label,
    current,
    reached,
    onPress,
}: {
    label: string;
    current: boolean;
    reached: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: current }}
            className="min-h-11 flex-1 justify-start pt-2 active:opacity-60"
            onPress={onPress}
        >
            <View className={cn("h-[3px] rounded-full", reached ? "bg-tint" : "bg-border")} />
            <Text
                className={cn(
                    "text-subtitle pt-1.5 text-center",
                    current ? "text-tint font-sans-semibold" : "text-muted"
                )}
                numberOfLines={1}
            >
                {label}
            </Text>
        </Pressable>
    );
}

function GuideVisual({
    chapters,
    height,
    index,
}: {
    chapters: readonly GuideChapter[];
    height: number;
    index: number;
}) {
    const reduced = useReducedMotion();
    const [width, setWidth] = useState(0);
    const colors = useColors();

    // Keep earlier frames underneath so Back uncovers them and rapid taps can reverse a slide in place.
    return (
        <View
            accessibilityElementsHidden
            className="overflow-hidden rounded-2xl"
            importantForAccessibility="no-hide-descendants"
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            pointerEvents="none"
            style={{ alignSelf: "center", height, maxWidth: 440, width: "100%" }}
        >
            {chapters.map(({ title, visual: Visual }, position) => (
                <Animated.View
                    key={title}
                    style={[
                        StyleSheet.absoluteFill,
                        {
                            backgroundColor: colors.surfaceSecondary,
                            transform: [{ translateX: position > index ? "100%" : "0%" }],
                            transitionDuration: reduced ? 0 : 350,
                            transitionProperty: "transform",
                            transitionTimingFunction: SLIDE_EASING,
                        },
                    ]}
                >
                    {"source" in Visual ? <FrameShot frame={Visual} height={height} width={width} /> : <Visual />}
                </Animated.View>
            ))}
        </View>
    );
}

function FrameShot({ frame, height, width }: { frame: GuideFrame; height: number; width: number }) {
    const colors = useColors();
    const scale = width / 332;
    const ringHeight = frame.height * scale;
    // Keep the bottom edge of Shortcuts visible when Add Shortcut sits below the centre of the crop.
    const imageHeight = 720 * scale;
    const top = Math.max(height - imageHeight, (height - ringHeight) / 2 - frame.top * scale);
    const ringTop = top + frame.top * scale;
    return (
        <>
            <Image
                source={frame.source}
                style={{ height: imageHeight, position: "absolute", top, width }}
                transition={0}
            />
            <View
                className="absolute justify-center rounded-2xl border-2"
                style={{
                    borderColor: colors.tint,
                    height: ringHeight,
                    left: 12 * scale,
                    right: 12 * scale,
                    top: ringTop,
                }}
            >
                <View
                    className="bg-tint absolute h-6 w-6 items-center justify-center rounded-full"
                    style={{ left: ((frame.tapX ?? 264) - 12) * scale - 12 }}
                >
                    <View className="h-2.5 w-2.5 rounded-full bg-white" />
                </View>
            </View>
        </>
    );
}

function AddControl() {
    const t = useTranslation();
    const colors = useColors();
    return (
        <View className="flex-1 justify-center px-5">
            <View className="bg-surface w-full gap-3 rounded-2xl p-4">
                <View className="flex-row items-center gap-3">
                    <View className="bg-accent h-9 w-9 items-center justify-center rounded-[10px]">
                        <HugeiconsIcon color={colors.accentForeground} icon={WalletCardsIcon} size={18} />
                    </View>
                    <Text className="text-body text-foreground font-sans-semibold flex-1" numberOfLines={1}>
                        {t("settings.wallet.shortcutName")}
                    </Text>
                </View>
                <View className="bg-accent min-h-9 items-center justify-center rounded-full">
                    <Text className="text-accent-foreground text-body font-sans-semibold">
                        {t("settings.wallet.guide.addShortcut")}
                    </Text>
                </View>
            </View>
        </View>
    );
}

function ToggleControl() {
    const t = useTranslation();
    const colors = useColors();
    return (
        <View className="flex-1 justify-center px-5">
            <View className="bg-surface rounded-2xl px-4">
                <View className="flex-row items-center gap-3 py-3.5">
                    <HugeiconsIcon color={colors.muted} icon={Wallet01Icon} size={20} strokeWidth={1.9} />
                    <View className="flex-1">
                        <Text className="text-body text-foreground font-sans-semibold" numberOfLines={1}>
                            {t("settings.wallet.shortcutName")}
                        </Text>
                        <Text className="text-muted text-subtitle">{t("common.on")}</Text>
                    </View>
                    <View className="bg-tint h-[31px] w-[51px] justify-center rounded-full px-[2px]">
                        <View className="bg-background ml-auto h-[27px] w-[27px] rounded-full" />
                    </View>
                </View>
            </View>
        </View>
    );
}

function CheckControl() {
    const t = useTranslation();
    const colors = useColors();
    return (
        <View className="flex-1 justify-center gap-2 px-5">
            <View className="bg-surface flex-row items-center gap-3 rounded-2xl px-4 py-3">
                <View className="bg-accent h-8 w-8 items-center justify-center rounded-[9px]">
                    <HugeiconsIcon color={colors.accentForeground} icon={WalletCardsIcon} size={16} />
                </View>
                <Text className="text-body text-foreground font-sans-semibold flex-1" numberOfLines={1}>
                    {t("settings.wallet.shortcutName")}
                </Text>
            </View>
            <View className="items-center">
                <HugeiconsIcon color={colors.subtle} icon={ArrowDown01Icon} size={16} strokeWidth={2.2} />
            </View>
            <View className="bg-surface flex-row items-center gap-3 rounded-2xl px-4 py-3">
                <View className="bg-income h-8 w-8 items-center justify-center rounded-full">
                    <HugeiconsIcon color={colors.background} icon={Tick02Icon} size={16} strokeWidth={2.6} />
                </View>
                <Text className="text-body text-foreground font-sans-semibold flex-1">
                    {t("settings.wallet.lastSection")}
                </Text>
            </View>
        </View>
    );
}

function LegacyControl() {
    const t = useTranslation();
    const colors = useColors();
    return (
        <View className="flex-1 justify-center px-5">
            <View className="bg-surface rounded-2xl px-4">
                <View className="flex-row items-center gap-3 py-3">
                    <Text className="text-body text-foreground font-sans-semibold flex-1">
                        {t("settings.wallet.guide.automationTab")}
                    </Text>
                    <View className="bg-accent h-8 w-8 items-center justify-center rounded-full">
                        <HugeiconsIcon
                            color={colors.accentForeground}
                            icon={PlusSignIcon}
                            size={16}
                            strokeWidth={2.4}
                        />
                    </View>
                </View>
                <View className="border-border flex-row items-center gap-3 border-t py-3">
                    <HugeiconsIcon color={colors.muted} icon={Wallet01Icon} size={20} strokeWidth={1.9} />
                    <Text className="text-body text-foreground font-sans-semibold flex-1">
                        {t("settings.wallet.guide.wallet")}
                    </Text>
                    <HugeiconsIcon color={colors.subtle} icon={ArrowRight01Icon} size={16} strokeWidth={2.2} />
                </View>
            </View>
        </View>
    );
}
