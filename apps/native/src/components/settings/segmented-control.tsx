import { Host, Picker, Text as SwiftText } from "@expo/ui/swift-ui";
import { pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";

export interface SegmentedControlProps {
    onChange: (value: number) => void;
    options: readonly { label: string; value: number }[];
    value: number;
}

export function SegmentedControl({ onChange, options, value }: SegmentedControlProps) {
    return (
        <Host ignoreSafeArea="container" matchContents={{ vertical: true }} style={{ width: "100%" }}>
            <Picker
                label=""
                modifiers={[pickerStyle("segmented")]}
                onSelectionChange={(next) => {
                    const picked = options.find((option) => String(option.value) === next);
                    if (picked) {
                        onChange(picked.value);
                    }
                }}
                selection={String(value)}
            >
                {options.map((option) => (
                    <SwiftText key={option.value} modifiers={[tag(String(option.value))]}>
                        {option.label}
                    </SwiftText>
                ))}
            </Picker>
        </Host>
    );
}
