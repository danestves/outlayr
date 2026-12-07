import { Host, Text as NativeText, Picker } from "@expo/ui/swift-ui";
import { pickerStyle, tag, tint } from "@expo/ui/swift-ui/modifiers";

import { RowShell } from "@/components/list/row-shell";
import type { SettingsIconName } from "@/components/settings/settings-icons";
import { TintedLabel, tintedLabelAvailable } from "@/components/settings/tinted-label";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useScreenSize } from "@/navigation/screen-frame";
import { useColors } from "@/theme/use-colors";

// Below this the menu label squeezes the title to a letter, as in iPhone Duo's 340pt Settings list.
const INLINE_MIN_WIDTH = 360;

export type PickerValue = string | number | boolean;

export interface PickerRowProps<T extends PickerValue> {
    attention?: boolean;
    icon: SettingsIconName;
    title: string;
    detail?: string;
    options: readonly { label: string; swatch?: string; value: T }[];
    value: T;
    onChange: (value: T) => void;
}

export function PickerRow<T extends PickerValue>({
    attention = false,
    icon,
    title,
    detail,
    options,
    value,
    onChange,
}: PickerRowProps<T>) {
    const colors = useColors();
    const narrow = useScreenSize().width < INLINE_MIN_WIDTH;
    const stacked = useAccessibilityTextSize() || narrow;
    const picker = (
        // A row scrolled under the large title keeps the bar's inset after it scrolls back, drawing the menu 82pt low.
        <Host ignoreSafeArea="container" matchContents>
            <Picker
                modifiers={[pickerStyle("menu"), tint(attention ? colors.danger : colors.muted)]}
                onSelectionChange={(next) => {
                    const picked = options.find((option) => String(option.value) === next);
                    if (picked) {
                        onChange(picked.value);
                    }
                }}
                selection={String(value)}
            >
                {options.map((option) => {
                    const key = String(option.value);
                    if (tintedLabelAvailable && option.swatch) {
                        return (
                            <TintedLabel color={option.swatch} key={key} modifiers={[tag(key)]} title={option.label} />
                        );
                    }
                    return (
                        <NativeText key={key} modifiers={[tag(key)]}>
                            {option.label}
                        </NativeText>
                    );
                })}
            </Picker>
        </Host>
    );
    return (
        <RowShell below={stacked ? picker : undefined} detail={detail} icon={icon} title={title}>
            {stacked ? null : picker}
        </RowShell>
    );
}
