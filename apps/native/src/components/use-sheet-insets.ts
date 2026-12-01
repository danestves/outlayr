import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ANDROID_SHEET_GAP = 16;

// iOS's native sheet already lifts its content off the home indicator. Android's draws under
// the navigation bar, so the sheet must pad by the real inset or three-button nav covers its last button.
export function useSheetInsets() {
    const insets = useSafeAreaInsets();
    return Platform.OS === "ios" ? { ...insets, bottom: 0 } : insets;
}

// The same for an `@expo/ui` community sheet's content, which takes a bottom padding instead.
export function useSheetBottomPadding(iosPadding: number) {
    const { bottom } = useSafeAreaInsets();
    return Platform.OS === "android" ? bottom + ANDROID_SHEET_GAP : iosPadding;
}
