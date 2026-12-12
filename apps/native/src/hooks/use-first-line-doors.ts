import { Platform } from "react-native";

import { useAiGate } from "@/hooks/use-ai-gate";
import { isGoogleSignInAvailable } from "@/lib/google-sign-in";
import { purchaseListener } from "@/lib/purchase-listener";

/** Which ways into a first entry this device can offer without a dead end. */
export function useFirstLineDoors() {
    const gate = useAiGate();
    const auto = Platform.OS === "ios" || (Platform.OS === "android" && purchaseListener !== null);
    const provider =
        gate === "signed-out" || gate === "restoring" ? Platform.OS === "ios" || isGoogleSignInAvailable : false;
    return { auto, scan: gate === "signed-in" || provider };
}
