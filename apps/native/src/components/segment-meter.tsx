import { View } from "react-native";

import { useColors } from "@/theme/use-colors";

export function SegmentMeter({ filled, full = false, segments }: { filled: number; full?: boolean; segments: number }) {
    const colors = useColors();
    const filledColor = full ? colors.tint : colors.foreground;
    return (
        <View className="flex-row gap-[2px]">
            {Array.from({ length: segments }, (_, index) => (
                <View
                    className="h-1 flex-1 rounded-[1px]"
                    key={index}
                    style={{ backgroundColor: index < filled ? filledColor : colors.border }}
                />
            ))}
        </View>
    );
}
