import { HugeiconsIcon } from "@hugeicons/react-native";
import { Platform, View } from "react-native";

import type { ToolId } from "@/domain/explore";
import { glyphShade, withAlpha } from "@/theme/shade";
import { useIsDark } from "@/theme/use-is-dark";

import type { Tool } from "./tools";

const tones = {
    accounts: "#2476D6",
    categories: "#7952CC",
    budgets: "#DF7309",
    goals: "#179052",
    debts: "#D13F5B",
    installments: "#008886",
    upcoming: "#D9562A",
    subscriptions: "#008886",
    year: "#7952CC",
    banks: "#2476D6",
    wallet: "#2476D6",
    messages: "#179052",
    webhooks: "#686875",
    import: "#008886",
    export: "#2476D6",
    deleted: "#D13F5B",
    lab: "#7952CC",
    suggest: "#DF7309",
    help: "#2476D6",
    settings: "#686875",
} satisfies Record<ToolId, string>;

export function ToolIcon({ tool, compact = false }: { tool: Tool; compact?: boolean }) {
    const dark = useIsDark();
    const android = Platform.OS === "android";
    const tone = tones[tool.id];
    const circle = compact ? 42 : 50;
    const glyph = compact ? 23 : 26;
    const size = android ? circle : 28;
    return (
        <View
            style={{
                width: size,
                height: size,
                borderCurve: "continuous",
                borderRadius: android ? size / 2 : 7,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: android ? withAlpha(tone, dark ? 0.22 : 0.12) : tone,
            }}
        >
            <HugeiconsIcon
                icon={tool.icon}
                color={android ? glyphShade(tone, dark) : "#FFFFFF"}
                size={android ? glyph : 19}
                strokeWidth={android ? 1.7 : 2}
            />
        </View>
    );
}
