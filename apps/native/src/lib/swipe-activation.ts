import { Platform } from "react-native";
import type { SwipeableProps } from "react-native-gesture-handler/ReanimatedSwipeable";

// RNGH 3 keeps a row's pan alive after a ScrollView takes the drag, so sideways drift opened the row
// mid-scroll. Failing at Android's 8dp touch slop hands every drag the list claims to the list.
export const swipeActivation: Pick<SwipeableProps, "failOffsetY"> =
    Platform.OS === "android" ? { failOffsetY: [-8, 8] } : {};
