import { SvgXml } from "react-native-svg";

import { ASSISTANT_MARKS } from "@/components/assistant-marks";
import type { AssistantMarkId } from "@/components/assistant-marks";
import { useColors } from "@/theme/use-colors";

export function AssistantMark({ id, size }: { id: AssistantMarkId; size: number }) {
    const colors = useColors();
    const mark = ASSISTANT_MARKS[id];
    return <SvgXml color={mark.tinted ? colors.foreground : undefined} height={size} width={size} xml={mark.xml} />;
}
