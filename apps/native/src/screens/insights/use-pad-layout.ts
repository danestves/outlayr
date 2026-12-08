import { isPad } from "@/lib/is-pad";
import { useScreenSize } from "@/navigation/screen-frame";

/** Below this the iPad keeps the Duo's wide layout: the split needs the reading column to stay readable. */
const PAD_MIN_WIDTH = 1000;

/** Whether Insights splits the chart from its cards, as on a wide iPad. */
export function usePadLayout(): boolean {
    const { width } = useScreenSize();
    return isPad && width >= PAD_MIN_WIDTH;
}
