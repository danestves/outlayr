import type { ReactNode } from "react";
import { Platform, ScrollView, useWindowDimensions, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useWideScreen } from "@/navigation/screen-frame";

import { dockEntering, riseEntering } from "./first-run-motion";
import type { FirstRunOri, FirstRunProps } from "./first-run-parts";
import {
    COVER_TITLE_CLASS,
    COVER_TITLE_LEADING,
    ErrorLine,
    FirstRunGlow,
    Footer,
    InkButton,
    ProgressHeader,
    SHORT_SCREEN_HEIGHT,
    STEP_TITLE_CLASS,
    STEP_TITLE_LEADING,
    STEP_TITLE_LEFT_CLASS,
    Title,
} from "./first-run-parts";
import { FirstRunWide } from "./first-run-wide";
import { Ori } from "./ori";
import { Text } from "./text";
import { cn } from "./tw";

export { FIRST_RUN_KEYPAD, SHORT_SCREEN_HEIGHT, UnlessAside } from "./first-run-parts";

const FRAME = "bg-fr-ground pt-safe-offset-14 android:pt-safe-offset-19 px-6";

const COVER_ORI = 320;
const COVER_ORI_SHORT = 220;
const COVER_ORI_LARGE_TEXT = 180;
const STAGE_ORI = 150;
const STAGE_ORI_SHORT = 96;
const BESIDE_ORI = 96;
const BESIDE_ORI_SHORT = 72;

function oriSizeFor(layout: FirstRunProps["layout"], largeText: boolean, short: boolean, coverShort: boolean): number {
    if (layout === "cover") {
        if (largeText) {
            return COVER_ORI_LARGE_TEXT;
        }
        return coverShort ? COVER_ORI_SHORT : COVER_ORI;
    }
    if (layout === "stage") {
        return largeText || short ? STAGE_ORI_SHORT : STAGE_ORI;
    }
    return largeText || short ? BESIDE_ORI_SHORT : BESIDE_ORI;
}

function Body({ body, centered = true }: { body: string; centered?: boolean }) {
    return <Text className={cn("text-fr-muted text-subtitle leading-snug", centered && "text-center")}>{body}</Text>;
}

function Head({
    body,
    coverLine,
    layout,
    ori,
    oriSize,
    reduced,
    title,
}: {
    body?: string;
    coverLine?: ReactNode;
    layout: FirstRunProps["layout"];
    ori?: FirstRunOri;
    oriSize: number;
    reduced: boolean;
    title: string;
}) {
    const titleOrder = ori === undefined ? 0 : 1;

    if (layout === "cover") {
        return (
            <>
                {ori === undefined ? null : <Ori {...ori} size={oriSize} />}
                {coverLine === undefined ? null : (
                    <Animated.View entering={riseEntering(titleOrder, reduced)} className="pt-1">
                        {coverLine}
                    </Animated.View>
                )}
                <Animated.View className="items-center gap-2" entering={riseEntering(titleOrder, reduced)}>
                    <Title className={COVER_TITLE_CLASS} leading={COVER_TITLE_LEADING} title={title} />
                    {body === undefined ? null : (
                        <Animated.View entering={riseEntering(titleOrder + 1, reduced)}>
                            <View className="max-w-72">
                                <Body body={body} />
                            </View>
                        </Animated.View>
                    )}
                </Animated.View>
            </>
        );
    }

    if (layout === "beside") {
        return (
            <View className="gap-2">
                <View className="flex-row items-center gap-4">
                    {ori === undefined ? null : <Ori {...ori} size={oriSize} />}
                    <Animated.View className="flex-1" entering={riseEntering(titleOrder, reduced)}>
                        <Title className={STEP_TITLE_LEFT_CLASS} leading={STEP_TITLE_LEADING} title={title} />
                    </Animated.View>
                </View>
                {body === undefined ? null : (
                    <Animated.View entering={riseEntering(titleOrder + 1, reduced)}>
                        <Body body={body} centered={false} />
                    </Animated.View>
                )}
            </View>
        );
    }

    if (layout === "stage") {
        return (
            <View className="items-center gap-3">
                {ori === undefined ? null : <Ori {...ori} size={oriSize} />}
                <Animated.View className="w-full items-center gap-2" entering={riseEntering(titleOrder, reduced)}>
                    <Title className={STEP_TITLE_CLASS} leading={STEP_TITLE_LEADING} title={title} />
                    {body === undefined ? null : (
                        <View className="max-w-80">
                            <Body body={body} />
                        </View>
                    )}
                </Animated.View>
            </View>
        );
    }

    return (
        <Animated.View className="items-center gap-2" entering={riseEntering(0, reduced)}>
            <Title className={STEP_TITLE_CLASS} leading={STEP_TITLE_LEADING} title={title} />
            {body === undefined ? null : (
                <View className="max-w-80">
                    <Body body={body} />
                </View>
            )}
        </Animated.View>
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
    action,
    body,
    children,
    coverLine,
    error,
    footerHidden = false,
    footnote,
    layout = "plain",
    links,
    ori,
    progress,
    skip,
    staggered = false,
    title,
    largeText,
}: FirstRunProps & { largeText: boolean }) {
    const reduced = useReducedMotion();
    const { height } = useWindowDimensions();
    const short = height < SHORT_SCREEN_HEIGHT;
    const compact = Platform.OS === "android" && short;
    // A stacked Ori pushes the step's last lines under the button on a short screen, so she moves beside the title.
    const headLayout = short && layout === "stage" ? "beside" : layout;
    const oriSize = oriSizeFor(headLayout, largeText, short, height < 750);

    const head =
        title === undefined ? null : (
            <Head
                body={body}
                coverLine={coverLine}
                layout={headLayout}
                ori={ori}
                oriSize={oriSize}
                reduced={reduced}
                title={title}
            />
        );
    const enter = staggered ? undefined : riseEntering(2, reduced);

    const dock = (
        <Animated.View entering={dockEntering(reduced, layout === "cover")}>
            {action ? <InkButton action={action} /> : null}
            <Footer footerHidden={footerHidden} footnote={footnote} links={links} skip={skip} />
        </Animated.View>
    );

    const content: ReactNode =
        layout === "cover" ? (
            <View className="flex-1 items-center justify-center">
                {head}
                {children ? (
                    <Animated.View className="pt-4" entering={riseEntering(3, reduced)}>
                        {children}
                    </Animated.View>
                ) : null}
            </View>
        ) : (
            <>
                {head}
                {layout === "stage" ? <View className="h-5" /> : null}
                {children ? (
                    <Animated.View className="flex-1" entering={enter}>
                        {children}
                    </Animated.View>
                ) : (
                    <View className="flex-1" />
                )}
            </>
        );

    return (
        <View className={`${FRAME} flex-1 ${compact ? "pb-safe-offset-3" : "pb-safe-offset-5"}`}>
            {progress === undefined ? null : <ProgressHeader value={progress} />}
            <FirstRunGlow />
            {largeText ? (
                <ScrollView alwaysBounceVertical={false} className="flex-1" contentContainerClassName="grow">
                    {content}
                    <ErrorLine compact error={error} />
                    <View className="pt-4">{dock}</View>
                </ScrollView>
            ) : (
                <>
                    <View className="flex-1">{content}</View>
                    <ErrorLine compact error={error} />
                    <View className={compact ? "pt-3" : "pt-5"}>{dock}</View>
                </>
            )}
        </View>
    );
}
