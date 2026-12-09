import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withSequence,
    withSpring,
    withTiming,
} from "react-native-reanimated";

import celebrating from "@/assets/images/ori/celebrating.webp";
import happy from "@/assets/images/ori/happy.webp";
import idea from "@/assets/images/ori/idea.webp";
import point from "@/assets/images/ori/point.webp";
import proud from "@/assets/images/ori/proud.webp";
import thinking from "@/assets/images/ori/thinking.webp";
import waveCover from "@/assets/images/ori/wave-cover.webp";
import { useOnChange, useOnMount } from "@/lib/lifecycle";

import { EASE_OUT, FADE_MS, HOP, ORI_IN } from "./first-run-motion";

const POSES = {
    celebrating,
    cover: waveCover,
    happy,
    idea,
    point,
    proud,
    thinking,
} as const;

// The bulb above her head would otherwise shrink her into the same box.
const POSE_SCALE: Partial<Record<keyof typeof POSES, number>> = { idea: 1.3 };
// A slot this many times `size` tall keeps what sits under Ori still when her pose changes.
export const ORI_HEADROOM = Math.max(1, ...Object.values(POSE_SCALE));

export type OriPose = keyof typeof POSES;

const POSE_FADE_MS = 160;
const DROP_DELAY_MS = 120;
const DROP_FROM = -60;
const RISE_FROM = 28;
const ENTER_SCALE = 0.94;
const WAVE_OUT_MS = 220;
const WAVE_ACROSS_MS = 340;

interface OriProps {
    /** Enters from above rather than rising into place, for a slot she drops onto. */
    drop?: boolean;
    /** A number that, when it changes after mount, plays one hop. */
    hop?: number;
    onPress?: () => void;
    pose: OriPose;
    size: number;
    /** One greeting wave after arrival, then still. */
    wave?: boolean;
}

function PoseImage({ pose, size }: { pose: OriPose; size: number }) {
    const drawn = size * (POSE_SCALE[pose] ?? 1);
    return (
        <Image
            contentFit="contain"
            contentPosition="bottom"
            source={POSES[pose]}
            style={{ bottom: 0, height: drawn, left: (size - drawn) / 2, position: "absolute", width: drawn }}
        />
    );
}

export function Ori({ drop = false, hop = 0, onPress, pose, size, wave = false }: OriProps) {
    const reduced = useReducedMotion();
    const enter = useSharedValue(reduced ? 1 : 0);
    const hopY = useSharedValue(0);
    const rotate = useSharedValue(0);
    const fade = useSharedValue(1);
    const [shown, setShown] = useState<{ current: OriPose; previous: OriPose | null }>({
        current: pose,
        previous: null,
    });

    useOnMount(() => {
        enter.set(
            reduced ? withTiming(1, { duration: FADE_MS }) : withDelay(drop ? DROP_DELAY_MS : 0, withSpring(1, ORI_IN))
        );
        if (wave && !reduced) {
            rotate.set(
                withDelay(
                    ORI_IN.duration + 40,
                    withSequence(
                        withTiming(-4, { duration: WAVE_OUT_MS, easing: EASE_OUT }),
                        withTiming(3, { duration: WAVE_ACROSS_MS, easing: EASE_OUT }),
                        withTiming(0, { duration: WAVE_ACROSS_MS, easing: EASE_OUT })
                    )
                )
            );
        }
    });

    useOnChange([pose], ([next], [previous]) => {
        setShown({ current: next, previous });
        fade.set(0);
        fade.set(withTiming(1, { duration: reduced ? FADE_MS : POSE_FADE_MS, easing: EASE_OUT }));
    });

    useOnChange([hop], () => {
        if (!reduced) {
            hopY.set(
                withSequence(withTiming(-HOP.upPx, { duration: HOP.upMs, easing: EASE_OUT }), withSpring(0, HOP.down))
            );
        }
    });

    const boxStyle = useAnimatedStyle(() => {
        const progress = enter.get();
        if (reduced) {
            return { opacity: progress };
        }
        return {
            opacity: progress,
            transform: [
                { translateY: (1 - progress) * (drop ? DROP_FROM : RISE_FROM) + hopY.get() },
                { scale: drop ? 1 : ENTER_SCALE + progress * (1 - ENTER_SCALE) },
                { rotate: `${rotate.get()}deg` },
            ],
        };
    });
    const currentStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));
    const previousStyle = useAnimatedStyle(() => ({ opacity: 1 - fade.get() }));

    return (
        <Pressable
            accessibilityElementsHidden
            accessible={false}
            disabled={onPress === undefined}
            importantForAccessibility="no-hide-descendants"
            onPress={onPress}
            style={{ paddingTop: size * ((POSE_SCALE[pose] ?? 1) - 1) }}
        >
            <Animated.View style={[{ height: size, transformOrigin: "bottom", width: size }, boxStyle]}>
                {shown.previous === null ? null : (
                    <Animated.View style={[StyleSheet.absoluteFill, previousStyle]}>
                        <PoseImage pose={shown.previous} size={size} />
                    </Animated.View>
                )}
                <Animated.View style={[StyleSheet.absoluteFill, currentStyle]}>
                    <PoseImage pose={shown.current} size={size} />
                </Animated.View>
            </Animated.View>
        </Pressable>
    );
}
