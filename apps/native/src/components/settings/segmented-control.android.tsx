import { SegmentedButton, SingleChoiceSegmentedButtonRow, Text as ComposeText } from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";

import { MaterialHost } from "@/components/material-host";

import type { SegmentedControlProps } from "./segmented-control";

export type { SegmentedControlProps } from "./segmented-control";

const LABEL_FONT = { fontFamily: "GoogleSansFlex_500Medium" } as const;

export function SegmentedControl({ onChange, options, value }: SegmentedControlProps) {
    return (
        <MaterialHost matchContents={{ vertical: true }}>
            <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
                {options.map((option) => (
                    <SegmentedButton
                        key={option.value}
                        onClick={() => onChange(option.value)}
                        selected={option.value === value}
                    >
                        <SegmentedButton.Label>
                            <ComposeText style={LABEL_FONT}>{option.label}</ComposeText>
                        </SegmentedButton.Label>
                    </SegmentedButton>
                ))}
            </SingleChoiceSegmentedButtonRow>
        </MaterialHost>
    );
}
