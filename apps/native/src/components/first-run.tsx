import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";

import { LARGEST_STANDARD_FONT_SCALE, useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useWideScreen } from "@/navigation/screen-frame";

import type { FirstRunProps } from "./first-run-parts";
import { ENTRANCE, PlainHead, ProgressBar, Rings, StageObject, useRise } from "./first-run-parts";
import { FirstRunWide } from "./first-run-wide";
import { MonoLabel } from "./mono-label";
import { Text } from "./text";

// On short Android phones the three-button bar leaves no room for the keypad,
// so the step's spacing tightens.
export const SHORT_SCREEN_HEIGHT = 700;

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

export function FirstRun(props: FirstRunProps) {
    const largeText = useAccessibilityTextSize();
    const wide = useWideScreen();
    // Large text keeps the phone layout: its rows and type need the full width.
    if (wide && !largeText) {
        return <FirstRunWide {...props} />;
    }
    return <FirstRunPhone {...props} largeText={largeText} />;
}

function FirstRunPhone({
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
    largeText,
}: FirstRunProps & { largeText: boolean }) {
    const timing = cover ? ENTRANCE.cover : ENTRANCE.step;
    const textStyle = useRise(object !== undefined, timing.text);
    const dockStyle = useRise(object !== undefined, timing.dock, 0);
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
