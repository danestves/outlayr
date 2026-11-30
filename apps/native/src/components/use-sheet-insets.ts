import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// iOS's native sheet already lifts its content off the home indicator. Android's draws under
// the navigation bar, so the sheet must pad by the real inset or three-button nav covers its last button.
export function useSheetInsets() {
    const insets = useSafeAreaInsets();
    return Platform.OS === "ios" ? { ...insets, bottom: 0 } : insets;
}
