import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, {
    Easing,
    useAnimatedReaction,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withTiming,
} from "react-native-reanimated";

import { LARGEST_STANDARD_FONT_SCALE, useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";

import { MonoLabel } from "./mono-label";
import { Text } from "./text";

const EASE = Easing.bezier(0.19, 1, 0.22, 1);
const FADE_MS = 200;

// On short Android phones the three-button bar leaves no room for the keypad,
// so the step's spacing tightens.
export const SHORT_SCREEN_HEIGHT = 700;

const RING_SIZES = [220, 340, 480, 640] as const;
const RING_OPACITY = [1, 0.72, 0.48, 0.28] as const;
const RING_STAGGER_MS = 70;

const ENTRANCE = {
    cover: { dock: 400, object: 0, rings: 100, text: 220 },
    step: { dock: 160, object: 0, rings: 0, text: 60 },
} as const;

function useRise(active: boolean, delayMs: number, distance = 6) {
    const reduced = useReducedMotion();
    const progress = useSharedValue(active ? 0 : 1);

    useAnimatedReaction(
        () => active,
        (rising) => {
            if (rising) {
                progress.set(
                    withDelay(reduced ? 0 : delayMs, withTiming(1, { duration: reduced ? FADE_MS : 480, easing: EASE }))
                );
            }
        }
    );

    return useAnimatedStyle(() => ({
        opacity: progress.get(),
        transform: [{ translateY: reduced ? 0 : (1 - progress.get()) * distance }],
    }));
}

function Ring({ size, targetOpacity, delayMs }: { size: number; targetOpacity: number; delayMs: number }) {
    const reduced = useReducedMotion();
    const progress = useSharedValue(0);

    useAnimatedReaction(
        () => delayMs,
        (delay) => {
            progress.set(
                withDelay(reduced ? 0 : delay, withTiming(1, { duration: reduced ? FADE_MS : 600, easing: EASE }))
            );
        }
    );

    const style = useAnimatedStyle(() => ({
        opacity: progress.get() * targetOpacity,
        transform: [{ scale: reduced ? 1 : 0.85 + progress.get() * 0.15 }],
    }));

    return (
        <Animated.View
            className="border-fr-rule absolute rounded-full border"
            style={[{ borderRadius: size / 2, height: size, width: size }, style]}
        />
    );
}

function Rings({ delayMs }: { delayMs: number }) {
    return (
        <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
            {RING_SIZES.map((size, index) => (
                <Ring
                    delayMs={delayMs + index * RING_STAGGER_MS}
                    key={size}
                    size={size}
                    targetOpacity={RING_OPACITY[index] ?? 1}
                />
            ))}
        </View>
    );
}

function StageObject({ children, cover }: { children: ReactNode; cover: boolean }) {
    const reduced = useReducedMotion();
    const progress = useSharedValue(0);

    useAnimatedReaction(
        () => cover,
        (covering) => {
            const arrivalMs = covering ? 480 : 380;
            progress.set(
                withTiming(1, {
                    duration: reduced ? FADE_MS : arrivalMs,
                    easing: EASE,
                })
            );
        }
    );

    const style = useAnimatedStyle(() => {
        if (reduced) {
            return { opacity: progress.get() };
        }
        const scale = cover ? 0.92 + progress.get() * 0.08 : 1.05 - progress.get() * 0.05;
        return {
            opacity: progress.get(),
            transform: [{ scale }, { translateY: cover ? (1 - progress.get()) * 6 : 0 }],
        };
    });

    return <Animated.View style={style}>{children}</Animated.View>;
}

const FRAME = "bg-fr-ground pt-safe-offset-14 android:pt-safe-offset-19 px-6";

function Frame({ children, compact, scrolls }: { children: ReactNode; compact: boolean; scrolls: boolean }) {
    const frame = `${FRAME} ${compact ? "pb-safe-offset-3" : "pb-safe-offset-5"}`;
    return scrolls ? (
        <ScrollView className="bg-fr-ground flex-1" contentContainerClassName={`${frame} grow`}>
            {children}
        </ScrollView>
    ) : (
        <View className={`${frame} flex-1`}>{children}</View>
    );
}

interface FirstRunAction {
    disabled?: boolean;
    label: string;
    onPress: () => void;
}

interface FirstRunSkip {
    label: string;
    onPress: () => void;
}

interface FirstRunProps {
    action?: FirstRunAction;
    body?: string;
    centered?: boolean;
    children?: ReactNode;
    cover?: boolean;
    /** Rendered in reserved space, so an appearing error never shifts the buttons under the thumb. Short Android
     * phones skip the reserve. */
    error?: string | null;
    eyebrow?: string;
    footerHidden?: boolean;
    footnote?: ReactNode;
    note?: string;
    /** Without one, the head sits at the top and `children` fill the space. */
    object?: ReactNode;
    progress?: number;
    skip?: FirstRunSkip;
    title: string;
}

function PlainHead({
    body,
    centered,
    eyebrow,
    title,
}: Pick<FirstRunProps, "body" | "eyebrow" | "title"> & { centered: boolean }) {
    if (centered) {
        return (
            <View className="items-center gap-2">
                {eyebrow ? <MonoLabel className="text-fr-vermilion text-center">{eyebrow}</MonoLabel> : null}
                <Text
                    className="font-sans-semibold text-fr-ink text-center text-[28px] leading-[33px] tracking-[-0.5px]"
                    maxFontSizeMultiplier={LARGEST_STANDARD_FONT_SCALE}
                >
                    {title}
                </Text>
            </View>
        );
    }
    return (
        <View className="gap-2">
            {eyebrow ? <MonoLabel className="text-fr-muted">{eyebrow}</MonoLabel> : null}
            <Text className="font-sans-semibold text-fr-ink text-title">{title}</Text>
            {body ? <Text className="text-fr-muted text-subtitle leading-snug">{body}</Text> : null}
        </View>
    );
}

function ProgressBar({ value }: { value: number }) {
    const filled = Math.min(Math.max(value, 0), 1);
    return (
        <View accessibilityRole="progressbar" accessibilityValue={{ max: 1, min: 0, now: filled }} className="pb-4">
            <View className="bg-fr-rule h-1 overflow-hidden rounded-full">
                <View className="bg-fr-ink h-1 rounded-full" style={{ width: `${filled * 100}%` }} />
            </View>
        </View>
    );
}

export function FirstRun({
    object,
    centered = false,
    cover = false,
    eyebrow,
    title,
    body,
    children,
    action,
    skip,
    footerHidden = false,
    footnote,
    note,
    error,
    progress,
}: FirstRunProps) {
    const timing = cover ? ENTRANCE.cover : ENTRANCE.step;
    const textStyle = useRise(object !== undefined, timing.text);
    const dockStyle = useRise(object !== undefined, timing.dock, 0);
    const largeText = useAccessibilityTextSize();
    const { height } = useWindowDimensions();
    const compact = Platform.OS === "android" && height < SHORT_SCREEN_HEIGHT;

    return (
        // One top offset for every screen: the steps carry a transparent OS header (44pt, 64dp on Android), and the
        // cover and the gate match it so the stage does not jump between them.
        <Frame compact={compact} scrolls={largeText}>
            {progress === undefined ? null : <ProgressBar value={progress} />}
            {object === undefined ? (
                <>
                    <PlainHead body={body} centered={centered} eyebrow={eyebrow} title={title} />
                    <View className={centered ? "flex-1 pt-6" : "flex-1 justify-center"}>{children}</View>
                </>
            ) : (
                <>
                    <View className="flex-1 items-center justify-center">
                        <Rings delayMs={timing.rings} />
                        <StageObject cover={cover}>{object}</StageObject>
                    </View>
                    <Animated.View className="items-center gap-2.5" style={textStyle}>
                        {eyebrow ? <MonoLabel className="text-fr-vermilion text-center">{eyebrow}</MonoLabel> : null}
                        <Text
                            className="font-sans-semibold text-fr-ink text-center text-[28px] leading-[33px] tracking-[-0.5px]"
                            maxFontSizeMultiplier={LARGEST_STANDARD_FONT_SCALE}
                        >
                            {title}
                        </Text>
                        {body ? (
                            <View className="max-w-72 gap-1.5">
                                <Text className="text-fr-muted text-subtitle text-center leading-snug">{body}</Text>
                                {note ? (
                                    <Text className="text-fr-ink text-subtitle text-center leading-snug">{note}</Text>
                                ) : null}
                            </View>
                        ) : null}
                    </Animated.View>
                    {children ? (
                        <Animated.View className="pt-5" style={dockStyle}>
                            {children}
                        </Animated.View>
                    ) : null}
                </>
            )}

            {action ? (
                <Animated.View className={compact ? "pt-3" : "pt-5"} style={object === undefined ? null : dockStyle}>
                    <Pressable
                        accessibilityRole="button"
                        className="bg-fr-ink items-center rounded-full px-7 py-3.5 active:opacity-80 disabled:opacity-50"
                        disabled={action.disabled}
                        onPress={action.onPress}
                    >
                        <Text className="font-sans-semibold text-body text-fr-ground">{action.label}</Text>
                    </Pressable>
                </Animated.View>
            ) : null}

            <View
                accessibilityElementsHidden={footerHidden}
                className={footerHidden ? "opacity-0" : undefined}
                importantForAccessibility={footerHidden ? "no-hide-descendants" : "auto"}
                pointerEvents={footerHidden ? "none" : "auto"}
            >
                {skip ? (
                    <Pressable accessibilityRole="button" onPress={skip.onPress}>
                        <Text
                            className={`font-sans-medium text-fr-muted text-subtitle ${compact ? "pt-2" : "pt-3"} text-center`}
                        >
                            {skip.label}
                        </Text>
                    </Pressable>
                ) : null}

                {footnote ? <Text className="text-footnote text-fr-muted pt-3 text-center">{footnote}</Text> : null}
            </View>

            {/* Short Android phones can't spare the reserve, so there the error takes room only when it shows. */}
            {error === undefined || (compact && !error) ? null : (
                <View className={`justify-start ${compact ? "pt-1" : "min-h-9 pt-2"}`}>
                    {error ? (
                        <Text
                            accessibilityLiveRegion="polite"
                            className="text-danger text-subtitle text-center leading-snug"
                            role="alert"
                        >
                            {error}
                        </Text>
                    ) : null}
                </View>
            )}
        </Frame>
    );
}
