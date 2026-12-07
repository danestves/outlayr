import Search01Icon from "@hugeicons-pro/core-stroke-rounded/Search01Icon";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { useState } from "react";
import { View, useWindowDimensions } from "react-native";

import { SEARCH_FIELD } from "@/components/search-field-style";
import { TextInput } from "@/components/text";
import { useAccessibilityTextSize } from "@/hooks/use-accessibility-text-size";
import { useColors } from "@/theme/use-colors";

import { CurrencyPickerList } from "../../currency-picker-list";
import { useStageKeyboardHeight } from "./use-keyboard-shown";

export interface StepCurrencyProps {
    favourites: readonly string[];
    /** A stage body has no intrinsic height, and an auto-sized list measures zero while the stage swaps. */
    listMinHeight: number;
    onSelect: (code: string) => void;
    /** `null` while no database is open, so favouriting is absent rather than dead. */
    onToggleFavourite: ((code: string, favourite: boolean) => void) | null;
    searchPlaceholder: string;
    selected: string;
    /** The wide form's left pane has a height of its own, so the list fills it. */
    wide?: boolean;
}

// `CurrencyPickerList`, not a fresh list: it holds the virtualisation (165 rows), the per-keystroke cost and the
// favourite-travel animation.
export function StepCurrency({
    favourites,
    listMinHeight,
    onSelect,
    onToggleFavourite,
    searchPlaceholder,
    selected,
    wide = false,
}: StepCurrencyProps) {
    const colors = useColors();
    const largeText = useAccessibilityTextSize();
    const [query, setQuery] = useState("");
    const keyboardHeight = useStageKeyboardHeight();
    const { height: windowHeight } = useWindowDimensions();
    const keyboardUp = keyboardHeight > 0;
    // The stage rides on the search keyboard, so the list gets its share of what the keyboard leaves.
    const listHeight = keyboardUp
        ? Math.round((listMinHeight * (windowHeight - keyboardHeight)) / windowHeight)
        : listMinHeight;
    const phoneStyle = largeText ? { height: listHeight } : { minHeight: listHeight };

    return (
        <View className={wide ? "flex-1 gap-1" : "gap-1"}>
            <View className="border-border flex-row items-center gap-2 border-b pb-2">
                <HugeiconsIcon color={colors.muted} icon={Search01Icon} size={16} strokeWidth={2} />
                <TextInput
                    accessibilityLabel={searchPlaceholder}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    clearButtonMode="while-editing"
                    onChangeText={setQuery}
                    placeholder={searchPlaceholder}
                    placeholderTextColor={colors.muted}
                    returnKeyType="search"
                    style={[SEARCH_FIELD, { color: colors.foreground }]}
                    value={query}
                />
            </View>

            <CurrencyPickerList
                contentContainerStyle={{ paddingBottom: wide ? 8 + keyboardHeight : 8 }}
                favourites={favourites}
                onSelect={onSelect}
                onToggleFavourite={onToggleFavourite}
                query={query}
                selected={selected}
                style={wide ? undefined : phoneStyle}
            />
        </View>
    );
}
