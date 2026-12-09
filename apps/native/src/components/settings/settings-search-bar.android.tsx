import { Stack } from "expo-router";

import { useMaterialColors } from "@/theme/use-material-colors";

import type { SettingsSearchBar as SettingsSearchBarBase } from "./settings-search-bar";

export type { SettingsSearchBarProps } from "./settings-search-bar";

/** On Android `barTintColor` paints the plate and drops the underline; `tintColor` does nothing. */
export const SettingsSearchBar: typeof SettingsSearchBarBase = ({ onChangeText, onClear, placeholder, ref }) => {
    const m3 = useMaterialColors();
    return (
        <Stack.SearchBar
            barTintColor={m3.surface}
            headerIconColor={m3.onSurfaceVariant}
            hintTextColor={m3.onSurfaceVariant}
            onChangeText={(event) => onChangeText(event.nativeEvent.text)}
            onClose={onClear}
            placeholder={placeholder}
            ref={ref}
            shouldShowHintSearchIcon={false}
            textColor={m3.onSurface}
        />
    );
};
