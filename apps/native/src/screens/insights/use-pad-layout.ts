import { useScreenSize, useTablet } from "@/navigation/screen-frame";

/** Below this a tablet keeps the Duo's wide layout: the split needs the reading column to stay readable. */
const PAD_MIN_WIDTH = 1000;

/** Whether Insights splits the chart from its cards, as on a wide tablet. */
export function usePadLayout(): boolean {
    const { width } = useScreenSize();
    return useTablet() && width >= PAD_MIN_WIDTH;
}
