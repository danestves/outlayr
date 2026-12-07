import type { ReactNode } from "react";
import { View } from "react-native";

import { StageOption } from "./stage-option";

export interface StageOptionItem<Id extends string> {
    accessibilityLabel?: string;
    id: Id;
    label: string;
    leading?: ReactNode;
    trailing?: ReactNode;
}

interface StageOptionRowProps<Id extends string> {
    disabled?: boolean;
    onSelect: (id: Id) => void;
    options: readonly StageOptionItem<Id>[];
    selectedId?: Id | null;
    /** Several at once; takes over from `selectedId` when passed. */
    selectedIds?: readonly Id[];
}

export function StageOptionRow<Id extends string>({
    disabled = false,
    onSelect,
    options,
    selectedId,
    selectedIds,
}: StageOptionRowProps<Id>) {
    return (
        <View className="flex-row flex-wrap gap-2">
            {options.map((option) => (
                <StageOption
                    accessibilityLabel={option.accessibilityLabel}
                    disabled={disabled}
                    key={option.id}
                    label={option.label}
                    leading={option.leading}
                    onPress={() => onSelect(option.id)}
                    selected={selectedIds === undefined ? option.id === selectedId : selectedIds.includes(option.id)}
                    trailing={option.trailing}
                />
            ))}
        </View>
    );
}
