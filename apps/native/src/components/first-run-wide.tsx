import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { ScreenPane } from "@/navigation/screen-frame";

import { dockEntering, riseEntering } from "./first-run-motion";
import {
    AsideShownContext,
    ErrorLine,
    FirstRunGlow,
    Footer,
    InkButton,
    ProgressHeader,
    Title,
    WIDE_TITLE_CLASS,
} from "./first-run-parts";
import type { FirstRunProps } from "./first-run-parts";
import { Ori } from "./ori";
import { Text } from "./text";
import { cn } from "./tw";

const COLUMN_MAX_WIDTH = 460;
const RECEIPT_MAX_WIDTH = 440;
const STACK_WIDTH = 560;
// Past these the layout stops growing, so the button stays near the step on a tall iPad.
const SPLIT_MAX_HEIGHT = 620;
const STACK_MAX_HEIGHT = 840;
const ROOMY_HEIGHT = 800;
const COVER_ORI = 320;
const STACK_COVER_ORI = 360;
const STEP_ORI = 180;
const ROOMY_STEP_ORI = 220;
const STACK_TITLE_CLASS = "font-sans-semibold text-fr-ink text-center text-[40px] leading-[46px] tracking-[-0.5px]";

type Parts = Omit<FirstRunProps, "action" | "error" | "footerHidden" | "footnote" | "links" | "skip"> & {
    dock: ReactNode;
    oriSize: number;
    reduced: boolean;
    step: ReactNode;
};

/** Wide screens: the open Duo and landscape iPad split Ori and the head from the step; portrait iPad stacks them. */
export function FirstRunWide({
    action,
    error,
    footerHidden = false,
    footnote,
    links,
    skip,
    staggered = false,
    ...rest
}: FirstRunProps) {
    const reduced = useReducedMotion();
    const { height, width } = useWindowDimensions();
    // Halving a portrait iPad leaves two phone-narrow columns under a tall empty band, so it gets one column.
    const split = width > height;
    const roomy = height >= ROOMY_HEIGHT;
    const cover = rest.layout === "cover";

    const dock = (
        <Animated.View entering={dockEntering(reduced, cover)}>
            {action ? <InkButton action={action} /> : null}
            <Footer footerHidden={footerHidden} footnote={footnote} links={links} skip={skip} />
        </Animated.View>
    );
    const step = (
        <>
            <Animated.View
                className="flex-1 justify-center"
                entering={staggered ? undefined : riseEntering(2, reduced)}
            >
                {rest.children}
            </Animated.View>
            <ErrorLine compact error={error} />
            <View className="pt-4">{dock}</View>
        </>
    );

    if (split) {
        const stepOri = roomy ? ROOMY_STEP_ORI : STEP_ORI;
        const oriSize = cover ? COVER_ORI : stepOri;
        return <Split {...rest} dock={dock} oriSize={oriSize} reduced={reduced} roomy={roomy} step={step} />;
    }
    const oriSize = cover ? STACK_COVER_ORI : ROOMY_STEP_ORI;
    return <Stack {...rest} dock={dock} oriSize={oriSize} reduced={reduced} step={step} />;
}

function Split({
    aside,
    body,
    children,
    coverLine,
    dock,
    layout,
    ori,
    oriSize,
    progress,
    reduced,
    roomy,
    step,
    title,
}: Parts & { roomy: boolean }) {
    const cover = layout === "cover";
    const head =
        title === undefined ? null : (
            <Animated.View className="gap-2" entering={riseEntering(ori === undefined ? 0 : 1, reduced)}>
                <Title className={WIDE_TITLE_CLASS} title={title} />
                {body === undefined ? null : <Text className="text-fr-muted text-subtitle leading-snug">{body}</Text>}
            </Animated.View>
        );
    const asideShown = aside !== undefined && roomy && !cover;

    let pane: ReactNode = step;
    if (cover) {
        pane = (
            <View className="flex-1 justify-center gap-6">
                {head}
                {children}
                {dock}
            </View>
        );
    } else if (asideShown) {
        pane = (
            <AsideShownContext value>
                {head}
                <View className="flex-1 pt-6">{step}</View>
            </AsideShownContext>
        );
    }

    return (
        <View
            className={cn(
                "bg-fr-ground pt-safe-offset-14 android:pt-safe-offset-19 flex-1 justify-center",
                roomy ? "pb-safe-offset-4" : "pb-6"
            )}
        >
            {progress === undefined ? null : <ProgressHeader value={progress} />}
            <FirstRunGlow />
            {title === undefined ? (
                <ScreenPane style={styles.receipt}>{step}</ScreenPane>
            ) : (
                <View className="flex-row justify-center gap-14 pr-10 pl-16" style={styles.split}>
                    <View
                        className={cn(
                            cover ? "items-center justify-center" : "gap-4",
                            // Pinned so the paper grows down from the slot instead of re-centering.
                            !cover && (asideShown ? "justify-start" : "justify-center")
                        )}
                        style={styles.column}
                    >
                        {asideShown ? (
                            <Animated.View entering={riseEntering(0, reduced)}>{aside}</Animated.View>
                        ) : (
                            <>
                                {ori === undefined ? null : <Ori {...ori} size={oriSize} />}
                                {cover && coverLine !== undefined ? (
                                    <Animated.View entering={riseEntering(ori === undefined ? 0 : 1, reduced)}>
                                        {coverLine}
                                    </Animated.View>
                                ) : null}
                                {cover ? null : head}
                            </>
                        )}
                    </View>
                    <ScreenPane style={styles.column}>{pane}</ScreenPane>
                </View>
            )}
        </View>
    );
}

function Stack({ body, children, coverLine, dock, layout, ori, oriSize, progress, reduced, step, title }: Parts) {
    const oriView = ori === undefined ? null : <Ori {...ori} size={oriSize} />;
    const lineView =
        coverLine === undefined ? null : (
            <Animated.View entering={riseEntering(ori === undefined ? 0 : 1, reduced)}>{coverLine}</Animated.View>
        );
    const head =
        title === undefined ? null : (
            <Animated.View className="items-center gap-3" entering={riseEntering(ori === undefined ? 0 : 1, reduced)}>
                <Title className={STACK_TITLE_CLASS} title={title} />
                {body === undefined ? null : (
                    <View style={styles.stackBody}>
                        <Text className="text-fr-muted text-subtitle text-center leading-snug">{body}</Text>
                    </View>
                )}
            </Animated.View>
        );

    let content: ReactNode = step;
    if (title !== undefined && layout === "cover") {
        content = (
            <View className="flex-1 items-center justify-center gap-6">
                {oriView}
                {lineView}
                {head}
                {children}
                <View className="self-stretch">{dock}</View>
            </View>
        );
    } else if (title !== undefined) {
        content = (
            <>
                <View className="items-center gap-5 pb-8">
                    {oriView}
                    {head}
                </View>
                {step}
            </>
        );
    }

    return (
        <View className="bg-fr-ground pt-safe-offset-14 android:pt-safe-offset-19 pb-safe-offset-6 flex-1 items-center justify-center px-10">
            {progress === undefined ? null : <ProgressHeader value={progress} />}
            <FirstRunGlow />
            <ScreenPane style={title === undefined ? styles.stackReceipt : styles.stack}>{content}</ScreenPane>
        </View>
    );
}

const styles = StyleSheet.create({
    column: { flex: 1, maxWidth: COLUMN_MAX_WIDTH },
    receipt: { alignSelf: "center", flex: 1, maxWidth: RECEIPT_MAX_WIDTH, width: "100%" },
    split: { flex: 1, maxHeight: SPLIT_MAX_HEIGHT },
    stack: { flex: 1, maxHeight: STACK_MAX_HEIGHT, maxWidth: "100%", width: STACK_WIDTH },
    stackBody: { maxWidth: 440 },
    stackReceipt: { flex: 1, maxHeight: STACK_MAX_HEIGHT, maxWidth: "100%", width: RECEIPT_MAX_WIDTH },
});
