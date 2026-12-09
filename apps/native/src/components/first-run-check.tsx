import Tick02Icon from "@hugeicons-pro/core-stroke-rounded/Tick02Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { useCSSVariable } from "uniwind";

import { useOnChange, useOnMount } from "@/lib/lifecycle";

import { cn } from "./tw";

const CHECK_MS = 260;

/** The goal's radio and the money step's checkbox share one mark, so selection reads the same on both. */
export function FirstRunCheck({ checked, variant }: { checked: boolean; variant: "radio" | "checkbox" }) {
    const reduced = useReducedMotion();
    const scale = useSharedValue(checked && !reduced ? 0.6 : 1);
    // SAFETY: declared in global.css for both schemes, so it always resolves.
    const [ground] = useCSSVariable(["--color-fr-ground"]) as [string];

    useOnMount(() => {
        if (checked && !reduced) {
            scale.set(withSpring(1, { dampingRatio: 0.7, duration: CHECK_MS }));
        }
    });
    useOnChange([checked, reduced], ([on, still]) => {
        if (!on) {
            scale.set(0.6);
            return;
        }
        scale.set(still ? 1 : withSpring(1, { dampingRatio: 0.7, duration: CHECK_MS }));
    });

    const checkStyle = useAnimatedStyle(() => ({ transform: reduced ? [] : [{ scale: scale.get() }] }));

    return (
        <View
            className={cn(
                "items-center justify-center border",
                variant === "radio" ? "rounded-full" : "rounded-[6px]",
                checked ? "bg-fr-ink border-fr-ink" : "border-fr-rule"
            )}
            style={{ borderWidth: 1, height: 24, width: 24 }}
        >
            {checked ? (
                <Animated.View style={checkStyle}>
                    <HugeiconsIcon color={ground} icon={Tick02Icon} size={14} strokeWidth={3} />
                </Animated.View>
            ) : null}
        </View>
    );
}
