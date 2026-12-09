import { Stack } from "expo-router";
import type { RefObject } from "react";
import type { SearchBarCommands } from "react-native-screens";

export interface SettingsSearchBarProps {
    onChangeText: (text: string) => void;
    onClear: () => void;
    placeholder: string;
    ref?: RefObject<SearchBarCommands | null>;
}

export function SettingsSearchBar({ onChangeText, onClear, placeholder, ref }: SettingsSearchBarProps) {
    return (
        <Stack.SearchBar
            // UIKit starts a hide-on-scroll bar hidden until pulled down, so nobody would find the search.
            hideWhenScrolling={false}
            onCancelButtonPress={onClear}
            onChangeText={(event) => onChangeText(event.nativeEvent.text)}
            placeholder={placeholder}
            ref={ref}
        />
    );
}
