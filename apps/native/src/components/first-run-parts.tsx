import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, {
    Easing,
    useAnimatedReaction,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withTiming,
} from "react-native-reanimated";

import { LARGEST_STANDARD_FONT_SCALE } from "@/hooks/use-accessibility-text-size";

import { MonoLabel } from "./mono-label";
import { Text } from "./text";

const EASE = Easing.bezier(0.19, 1, 0.22, 1);
const FADE_MS = 200;

const RING_SIZES = [220, 340, 480, 640] as const;
const RING_OPACITY = [1, 0.72, 0.48, 0.28] as const;
const RING_STAGGER_MS = 70;

export const ENTRANCE = {
    cover: { dock: 400, object: 0, rings: 100, text: 220 },
    step: { dock: 160, object: 0, rings: 0, text: 60 },
} as const;

export function useRise(active: boolean, delayMs: number, distance = 6) {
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

function Ring({
    size,
    targetOpacity,
    delayMs,
    fitScale,
}: {
    size: number;
    targetOpacity: number;
    delayMs: number;
    fitScale: number;
}) {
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
        transform: [{ scale: (reduced ? 1 : 0.85 + progress.get() * 0.15) * fitScale }],
    }));

    return (
        <Animated.View
            className="border-fr-rule absolute rounded-full border"
            style={[{ borderRadius: size / 2, height: size, width: size }, style]}
        />
    );
}

export function Rings({ delayMs, maxSize }: { delayMs: number; maxSize?: number }) {
    const largest = RING_SIZES.at(-1) ?? 1;
    const fitScale = maxSize === undefined ? 1 : Math.min(1, maxSize / largest);
    return (
        <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
            {RING_SIZES.map((size, index) => (
                <Ring
                    delayMs={delayMs + index * RING_STAGGER_MS}
                    fitScale={fitScale}
                    key={size}
                    size={size}
                    targetOpacity={RING_OPACITY[index] ?? 1}
                />
            ))}
        </View>
    );
}

export function StageObject({ children, cover }: { children: ReactNode; cover: boolean }) {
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

export interface FirstRunAction {
    disabled?: boolean;
    label: string;
    onPress: () => void;
}

export interface FirstRunSkip {
    label: string;
    onPress: () => void;
}

export interface FirstRunProps {
    action?: FirstRunAction;
    body?: string;
    centered?: boolean;
    children?: ReactNode;
    /**
     * iPad plain steps: `child` bounds the step's own scroll view under a centered head, and `fill` gives a child
     * that grows (`flex-1`) the room instead. The default scrolls the whole column.
     */
    contentScroll?: "frame" | "child" | "fill";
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

/** 34/40 as the picked wide designs draw the head, in place of the phone's 28pt stage title. */
export const WIDE_TITLE_CLASS = "font-sans-semibold text-fr-ink text-[34px] leading-[40px] tracking-[-0.5px]";

/** The step head. `wide` ignores centering and keeps only the eyebrow's per-variant tone. */
export function PlainHead({
    body,
    centered,
    eyebrow,
    title,
    wide = false,
}: Pick<FirstRunProps, "body" | "eyebrow" | "title"> & { centered: boolean; wide?: boolean }) {
    if (centered && !wide) {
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
            {eyebrow ? (
                <MonoLabel className={wide && centered ? "text-fr-vermilion" : "text-fr-muted"}>{eyebrow}</MonoLabel>
            ) : null}
            <Text className={wide ? WIDE_TITLE_CLASS : "font-sans-semibold text-fr-ink text-title"}>{title}</Text>
            {body ? <Text className="text-fr-muted text-subtitle leading-snug">{body}</Text> : null}
        </View>
    );
}

export function ProgressBar({ value }: { value: number }) {
    const filled = Math.min(Math.max(value, 0), 1);
    return (
        <View accessibilityRole="progressbar" accessibilityValue={{ max: 1, min: 0, now: filled }} className="pb-4">
            <View className="bg-fr-rule h-1 overflow-hidden rounded-full">
                <View className="bg-fr-ink h-1 rounded-full" style={{ width: `${filled * 100}%` }} />
            </View>
        </View>
    );
}
