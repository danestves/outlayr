import type { NativeStackNavigationOptions } from "expo-router";
import { createContext, use, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import type { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { isPad } from "@/lib/is-pad";
import { useColors } from "@/theme/use-colors";

const SIDES = ["left", "right"] as const;
const TABS_ROUTE = "(tabs)";
/**
 * Below this a screen keeps its phone layout: the folded iPhone Duo and every iPhone in portrait. Low enough to
 * include the ~650pt card iOS uses for modals and form sheets on the open Duo.
 */
export const WIDE_MIN_WIDTH = 600;

/** The widest a list of rows reads well: past it, a row's amount drifts too far from its name. */
const READABLE_WIDTH = 720;
const TABLET_MIN_SIDE = 600;

export interface ScreenSize {
    width: number;
    height: number;
}

const ScreenSizeContext = createContext<ScreenSize | null>(null);

/**
 * The size a screen's content actually gets. Size content from this, not the window: a sheet or a screen beside
 * iPhone Duo's trailing column is narrower than the window.
 */
export function useScreenSize(): ScreenSize {
    const measured = use(ScreenSizeContext);
    const window = useWindowDimensions();
    const insets = useSafeAreaInsets();
    return measured ?? { height: window.height, width: window.width - insets.left - insets.right };
}

/** Whether the screen has room to lay out side by side, as on the unfolded iPhone Duo. */
export function useWideScreen(): boolean {
    return useScreenSize().width >= WIDE_MIN_WIDTH;
}

/**
 * iPad, or an Android window in Android's own tablet bucket (`sw600dp`). Gates layouts, not iOS sheet chrome.
 * Read per render: a foldable opened mid-session crosses the line without restarting the app.
 */
export function useTablet(): boolean {
    const window = useWindowDimensions();
    return isPad || (Platform.OS === "android" && Math.min(window.width, window.height) >= TABLET_MIN_SIDE);
}

/** Side padding that centers a scroll view's content on a tablet. Padding, so the margins still scroll. */
export function useReadableGutter(min: number): number {
    const { width } = useScreenSize();
    return useTablet() ? Math.max(min, (width - READABLE_WIDTH) / 2) : min;
}

function useMeasuredSize(initial: () => ScreenSize | null = () => null) {
    const [size, setSize] = useState<ScreenSize | null>(initial);
    const measure = ({ height, width }: ScreenSize) => {
        setSize((prev) => (prev?.width === width && prev.height === height ? prev : { height, width }));
    };
    return { measure, size };
}

/** A pane of a wide layout: content inside it sizes from the pane, so a phone-sized column fits as on a phone. */
export function ScreenPane({
    children,
    style,
    width,
}: {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    /** A fixed pane's width, so its first render doesn't lay out for the whole window and then reflow. */
    width?: number;
}) {
    const { height } = useWindowDimensions();
    const { measure, size } = useMeasuredSize(() => (width === undefined ? null : { height, width }));
    return (
        <View onLayout={({ nativeEvent: { layout } }) => measure(layout)} style={style}>
            <ScreenSizeContext value={size}>{children}</ScreenSizeContext>
        </View>
    );
}

function ScreenFrame({ children, fitsContent }: { children: ReactElement; fitsContent: boolean }) {
    const { background } = useColors();
    const { measure, size } = useMeasuredSize();
    const [frameWidth, setFrameWidth] = useState(0);
    const [left, setLeft] = useState(0);
    const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
        setLeft(layout.x);
        measure(layout);
    };
    const right = size === null ? 0 : frameWidth - left - size.width;
    const fill = fitsContent ? undefined : styles.fill;
    return (
        <SafeAreaView
            edges={SIDES}
            onLayout={({ nativeEvent: { layout } }) => setFrameWidth(layout.width)}
            style={fill}
        >
            <View onLayout={onLayout} style={fill}>
                <ScreenSizeContext value={size}>{children}</ScreenSizeContext>
            </View>
            {/* After the content: headers find their scroll view down the first-subview chain. A sheet's material
                would show through the padding, so the gutters take the app's ground instead. */}
            {left > 0 ? (
                <View
                    pointerEvents="none"
                    style={[styles.gutter, { backgroundColor: background, left: 0, width: left }]}
                />
            ) : null}
            {right > 0 ? (
                <View
                    pointerEvents="none"
                    style={[styles.gutter, { backgroundColor: background, right: 0, width: right }]}
                />
            ) : null}
        </SafeAreaView>
    );
}

/**
 * iPhone Duo draws the status bar, toolbar and tab bar in a column on the trailing edge. A SafeAreaView pads by its
 * own overlap with it (84pt on a full-width screen, 0 on a centered sheet), which the root inset can't tell apart.
 */
export function screenFrameLayout({
    children,
    options,
    route,
}: {
    children: ReactElement;
    options: NativeStackNavigationOptions;
    route: { name: string };
}): ReactElement {
    // The tab bar lives in that column; each tab's own stack frames its screens instead.
    if (route.name === TABS_ROUTE) {
        return children;
    }
    // A content-sized sheet measures this view, so it must not stretch.
    return <ScreenFrame fitsContent={options.sheetAllowedDetents === "fitToContents"}>{children}</ScreenFrame>;
}

const styles = StyleSheet.create({ fill: { flex: 1 }, gutter: { bottom: 0, position: "absolute", top: 0 } });
