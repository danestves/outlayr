import type { NativeStackNavigationOptions } from "expo-router";
import { createContext, use, useState } from "react";
import type { ReactElement } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const SIDES = ["left", "right"] as const;
const TABS_ROUTE = "(tabs)";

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

function ScreenFrame({ children, fitsContent }: { children: ReactElement; fitsContent: boolean }) {
    const [size, setSize] = useState<ScreenSize | null>(null);
    const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
        setSize((prev) =>
            prev?.width === layout.width && prev.height === layout.height
                ? prev
                : { height: layout.height, width: layout.width }
        );
    };
    const fill = fitsContent ? undefined : styles.fill;
    return (
        <SafeAreaView edges={SIDES} style={fill}>
            <View onLayout={onLayout} style={fill}>
                <ScreenSizeContext value={size}>{children}</ScreenSizeContext>
            </View>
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

const styles = StyleSheet.create({ fill: { flex: 1 } });
