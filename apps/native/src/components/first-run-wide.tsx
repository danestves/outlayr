import { useState } from "react";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { isPad } from "@/lib/is-pad";
import { ScreenPane } from "@/navigation/screen-frame";

import type { FirstRunAction, FirstRunProps, FirstRunSkip } from "./first-run-parts";
import { ENTRANCE, PlainHead, ProgressBar, Rings, StageObject, useRise, WIDE_TITLE_CLASS } from "./first-run-parts";
import { MonoLabel } from "./mono-label";
import { Text } from "./text";
import { cn } from "./tw";

const COLUMN_WIDTH = 340;
const PAD_COLUMN_WIDTH = 520;
const RIGHT_INSET = 56;
const LEFT_INSET = 72;
const PROGRESS_TOP = 28;
const PROGRESS_LEFT = 72;
const PROGRESS_RIGHT = 48;
// Centers the bar on the back button, which iPad draws under the status bar.
const PAD_PROGRESS_TOP = 20;
// A step with a keypad fills the column, but not a whole iPad's height.
const PAD_FILL_HEIGHT = 680;
// The bar ends at 48pt (28 top, 20 tall); the step keeps another 24pt clear under it.
const PLAIN_TOP = 72;
// Keeps the largest ring off the pane's edges, where `overflow: hidden` would cut a hard vertical line.
const RING_FIT = 0.9;

function ActionButton({ action }: { action: FirstRunAction }) {
    return (
        <Pressable
            accessibilityRole="button"
            className="bg-fr-ink items-center rounded-full px-7 py-3.5 active:opacity-80 disabled:opacity-50"
            disabled={action.disabled}
            onPress={action.onPress}
        >
            <Text className="font-sans-semibold text-body text-fr-ground">{action.label}</Text>
        </Pressable>
    );
}

function Footer({
    footerHidden,
    footnote,
    skip,
}: {
    footerHidden: boolean;
    footnote?: ReactNode;
    skip?: FirstRunSkip;
}) {
    return (
        <View
            accessibilityElementsHidden={footerHidden}
            className={footerHidden ? "opacity-0" : undefined}
            importantForAccessibility={footerHidden ? "no-hide-descendants" : "auto"}
            pointerEvents={footerHidden ? "none" : "auto"}
        >
            {skip ? (
                <Pressable accessibilityRole="button" onPress={skip.onPress}>
                    <Text className="font-sans-medium text-fr-muted text-subtitle pt-3 text-center">{skip.label}</Text>
                </Pressable>
            ) : null}
            {footnote ? <Text className="text-footnote text-fr-muted pt-3 text-left">{footnote}</Text> : null}
        </View>
    );
}

function ErrorLine({ error }: { error: string | null | undefined }) {
    if (error === undefined) {
        return null;
    }
    return (
        <View className="min-h-9 justify-start pt-2">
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
    );
}

/** iPad plain steps: one centered column, with the head over the step's own content. */
function PadHead({
    body,
    centered,
    eyebrow,
    note,
    title,
}: Pick<FirstRunProps, "body" | "eyebrow" | "note" | "title"> & { centered: boolean }) {
    return (
        <View className={centered ? "items-center" : undefined}>
            {eyebrow ? (
                <MonoLabel className={centered ? "text-fr-vermilion" : "text-fr-muted"}>{eyebrow}</MonoLabel>
            ) : null}
            <Text
                className={cn(
                    "font-sans-semibold text-fr-ink text-[44px] leading-[50px] tracking-[-0.5px]",
                    eyebrow && "pt-2",
                    centered && "text-center"
                )}
            >
                {title}
            </Text>
            {body ? (
                <Text className={cn("text-fr-muted pt-3 text-[17px] leading-[24px]", centered && "text-center")}>
                    {body}
                </Text>
            ) : null}
            {note ? (
                <Text className={cn("text-fr-ink pt-1.5 text-[17px] leading-[24px]", centered && "text-center")}>
                    {note}
                </Text>
            ) : null}
        </View>
    );
}

function StageRings({ delayMs }: { delayMs: number }) {
    const [side, setSide] = useState(0);
    return (
        <View
            className="absolute inset-0"
            onLayout={({ nativeEvent: { layout } }) => {
                const next = Math.min(layout.width, layout.height) * RING_FIT;
                setSide((prev) => (prev === next ? prev : next));
            }}
            pointerEvents="none"
        >
            {side > 0 ? <Rings delayMs={delayMs} maxSize={side} /> : null}
        </View>
    );
}

function PadPlain({
    action,
    body,
    centered = false,
    children,
    contentScroll = "frame",
    error,
    eyebrow,
    footerHidden = false,
    footnote,
    note,
    skip,
    title,
}: FirstRunProps) {
    const hasChildren = children !== undefined && children !== null && children !== false;
    const childrenBox = <View className={contentScroll === "fill" ? "flex-1 pt-8" : "shrink pt-8"}>{children}</View>;
    const content = (
        <>
            <PadHead body={body} centered={centered} eyebrow={eyebrow} note={note} title={title} />
            {hasChildren ? childrenBox : null}
            {action ? (
                <View className={hasChildren ? "pt-5" : "pt-8"}>
                    <ActionButton action={action} />
                </View>
            ) : null}
            <Footer footerHidden={footerHidden} footnote={footnote} skip={skip} />
            <ErrorLine error={error} />
        </>
    );
    if (contentScroll === "frame") {
        return (
            <ScrollView
                alwaysBounceVertical={false}
                className="flex-1"
                contentContainerClassName="grow justify-center px-6 pt-[72px]"
            >
                <ScreenPane style={styles.padColumn}>{content}</ScreenPane>
            </ScrollView>
        );
    }
    return (
        <View className="flex-1 justify-center px-6 pt-[72px]">
            <ScreenPane style={contentScroll === "fill" ? styles.padColumnFill : styles.padColumnBounded}>
                {content}
            </ScreenPane>
        </View>
    );
}

/** The open Duo's split: the stage beside the head and actions, or the head beside the step's own body. */
export function FirstRunWide({
    action,
    body,
    centered = false,
    children,
    contentScroll = "frame",
    cover = false,
    error,
    eyebrow,
    footerHidden = false,
    footnote,
    note,
    object,
    progress,
    skip,
    title,
}: FirstRunProps) {
    const insets = useSafeAreaInsets();
    const timing = cover ? ENTRANCE.cover : ENTRANCE.step;
    const textStyle = useRise(object !== undefined, timing.text);
    const dockStyle = useRise(object !== undefined, timing.dock, 0);
    const hasChildren = children !== undefined && children !== null && children !== false;
    const plain = isPad ? (
        <PadPlain
            action={action}
            body={body}
            centered={centered}
            contentScroll={contentScroll}
            error={error}
            eyebrow={eyebrow}
            footerHidden={footerHidden}
            footnote={footnote}
            note={note}
            skip={skip}
            title={title}
        >
            {children}
        </PadPlain>
    ) : (
        <View style={styles.pair}>
            <View style={styles.pairLeft}>
                <View style={styles.column}>
                    <PlainHead body={body} centered={centered} eyebrow={eyebrow} title={title} wide />
                </View>
            </View>
            <View style={styles.pairRight}>
                <ScreenPane style={styles.columnFill}>
                    <View className="flex-1 justify-center">{children}</View>
                    {action ? (
                        <View className={hasChildren ? "pt-5" : "pt-6"}>
                            <ActionButton action={action} />
                        </View>
                    ) : null}
                    <Footer footerHidden={footerHidden} footnote={footnote} skip={skip} />
                    <ErrorLine error={error} />
                </ScreenPane>
            </View>
        </View>
    );

    return (
        <View className="bg-fr-ground flex-1 pb-6">
            <View className="flex-1 flex-row">
                {object === undefined ? (
                    plain
                ) : (
                    <>
                        <ScreenPane style={styles.stagePane}>
                            <StageRings delayMs={timing.rings} />
                            <StageObject cover={cover}>{object}</StageObject>
                        </ScreenPane>
                        <View style={styles.stageText}>
                            <ScrollView
                                alwaysBounceVertical={false}
                                className="flex-1"
                                contentContainerClassName="grow justify-center"
                            >
                                <ScreenPane style={styles.column}>
                                    <Animated.View style={textStyle}>
                                        {eyebrow ? (
                                            <MonoLabel className="text-fr-vermilion">{eyebrow}</MonoLabel>
                                        ) : null}
                                        <Text className={`${WIDE_TITLE_CLASS} pt-2`}>{title}</Text>
                                        {body ? (
                                            <Text className="text-fr-muted text-subtitle pt-3 leading-snug">
                                                {body}
                                            </Text>
                                        ) : null}
                                        {note ? (
                                            <Text className="text-fr-ink text-subtitle pt-1.5 leading-snug">
                                                {note}
                                            </Text>
                                        ) : null}
                                    </Animated.View>
                                    {hasChildren || action ? (
                                        <Animated.View className="pt-6" style={dockStyle}>
                                            {children}
                                            {action ? (
                                                <View className={hasChildren ? "pt-5" : undefined}>
                                                    <ActionButton action={action} />
                                                </View>
                                            ) : null}
                                        </Animated.View>
                                    ) : null}
                                    <Footer footerHidden={footerHidden} footnote={footnote} skip={skip} />
                                    <ErrorLine error={error} />
                                </ScreenPane>
                            </ScrollView>
                        </View>
                    </>
                )}
            </View>
            {/* Last so the bar crosses the rings, and inset from the back chevron the transparent header draws. */}
            {progress === undefined ? null : (
                <View style={isPad ? [styles.padProgress, { top: insets.top + PAD_PROGRESS_TOP }] : styles.progress}>
                    <ProgressBar value={progress} />
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    column: { maxWidth: "100%", width: COLUMN_WIDTH },
    columnFill: { flex: 1, maxWidth: "100%", width: COLUMN_WIDTH },
    padColumn: { alignSelf: "center", maxWidth: "100%", width: PAD_COLUMN_WIDTH },
    padColumnBounded: { alignSelf: "center", maxHeight: "100%", maxWidth: "100%", width: PAD_COLUMN_WIDTH },
    padColumnFill: {
        alignSelf: "center",
        flex: 1,
        maxHeight: PAD_FILL_HEIGHT,
        maxWidth: "100%",
        width: PAD_COLUMN_WIDTH,
    },
    padProgress: { alignSelf: "center", position: "absolute", width: PAD_COLUMN_WIDTH },
    pair: { flex: 1, flexDirection: "row", maxHeight: "100%", paddingTop: PLAIN_TOP },
    pairLeft: { alignSelf: "flex-start", flex: 1, paddingLeft: LEFT_INSET },
    pairRight: { flex: 1, paddingLeft: RIGHT_INSET },
    progress: { left: PROGRESS_LEFT, position: "absolute", right: PROGRESS_RIGHT, top: PROGRESS_TOP },
    stagePane: { alignItems: "center", flex: 1, justifyContent: "center", overflow: "hidden" },
    stageText: { flex: 1, justifyContent: "center", paddingLeft: RIGHT_INSET },
});
