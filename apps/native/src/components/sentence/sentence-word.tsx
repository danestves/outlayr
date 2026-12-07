import type { ReactNode } from "react";

import { Text } from "../text";
import { useSentenceStyle } from "./sentence";

/** A plain word inside a sentence slot, so a name is never interpolated into the template. */
export function SentenceWord({ children }: { children: ReactNode }) {
    const { textClassName } = useSentenceStyle();
    return <Text className={textClassName}>{children}</Text>;
}
