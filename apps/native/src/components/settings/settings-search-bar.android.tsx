import { Stack, useFocusEffect } from "expo-router";
import { useState } from "react";
import { BackHandler } from "react-native";

import { useMaterialColors } from "@/theme/use-material-colors";

import type { SettingsSearchBar as SettingsSearchBarBase } from "./settings-search-bar";

export type { SettingsSearchBarProps } from "./settings-search-bar";

/** On Android `barTintColor` paints the plate and drops the underline; `tintColor` does nothing. */
export const SettingsSearchBar: typeof SettingsSearchBarBase = ({ onChangeText, onClear, placeholder, ref }) => {
    const m3 = useMaterialColors();
    const [open, setOpen] = useState(false);
    // A tab root has no back button for the search view to take over, so Back would leave the tab instead.
    useFocusEffect(() => {
        if (!open) {
            return;
        }
        const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
            ref?.current?.cancelSearch();
            setOpen(false);
            onClear();
            return true;
        });
        return () => subscription.remove();
    });
    return (
        <Stack.SearchBar
            barTintColor={m3.surface}
            headerIconColor={m3.onSurfaceVariant}
            hintTextColor={m3.onSurfaceVariant}
            onChangeText={(event) => onChangeText(event.nativeEvent.text)}
            onClose={() => {
                setOpen(false);
                onClear();
            }}
            onOpen={() => setOpen(true)}
            placeholder={placeholder}
            ref={ref}
            shouldShowHintSearchIcon={false}
            textColor={m3.onSurface}
        />
    );
};
