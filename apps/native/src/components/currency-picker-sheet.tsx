import { BottomSheetModal, BottomSheetTextInput } from "@expo/ui/community/bottom-sheet";
import { useState } from "react";
import type { Ref } from "react";
import { Platform, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSheetBottomPadding } from "@/components/use-sheet-insets";
import { useLocalData } from "@/contexts/local-data-context";
import { useFavouriteCurrencies } from "@/data/favourite-currencies";
import { useToggleFavouriteCurrency } from "@/hooks/use-toggle-favourite-currency";
import { useTranslation } from "@/i18n/context";
import { WIDE_MIN_WIDTH } from "@/navigation/screen-frame";
import { useColors } from "@/theme/use-colors";

import { AppSymbol } from "./app-symbol";
import { CurrencyPickerList } from "./currency-picker-list";
import { SEARCH_FIELD } from "./search-field-style";
import { SheetGestureRoot } from "./sheet-gesture-root";
import { Text } from "./text";

interface CurrencyPickerSheetProps {
    onSelect: (code: string) => void;
    ref?: Ref<BottomSheetModal>;
    selected: string;
}

const SHORT_DETENT = 0.55;
/** On the open Duo the window fraction is 368pt and shows barely two rows; this opens tall on that display. */
const WIDE_PICKER_HEIGHT = 560;
/** `@expo/ui` pads the sheet's content box out from the drag indicator. */
export const SHEET_TOP_PADDING = 16;
/** The gap iOS leaves above a sheet's card. */
export const SHEET_CARD_GAP = 10;
const TITLE_HEIGHT = 48;
const SEARCH_HEIGHT = 52;

export function CurrencyPickerSheet({ selected, onSelect, ref }: CurrencyPickerSheetProps) {
    const colors = useColors();
    const { height, width } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    // The window, not the host's column: the modal presents over the whole screen.
    // Android's Compose sheet keeps its own partial height, so only iOS grows.
    const wide = Platform.OS === "ios" && width >= WIDE_MIN_WIDTH;
    const detent = wide ? Math.min(1, Math.max(SHORT_DETENT, WIDE_PICKER_HEIGHT / height)) : SHORT_DETENT;
    // A fraction detent is a fraction of the sheet's own height, not the window's, so this errs under: too tall hangs
    // the list past the short detent, too short only shows the sheet's background for a frame.
    const listFloor =
        (height - insets.top - insets.bottom - SHEET_CARD_GAP) * detent -
        SHEET_TOP_PADDING -
        TITLE_HEIGHT -
        SEARCH_HEIGHT;
    const [query, setQuery] = useState("");
    const t = useTranslation();
    const sheetBottom = useSheetBottomPadding(32);
    // Nullable `db`, not `useDatabase()`: some hosts' callers sit above the splash gate, where that throws.
    const { db } = useLocalData();
    const favourites = useFavouriteCurrencies(db);

    const onToggleFavourite = useToggleFavouriteCurrency(db);

    return (
        <BottomSheetModal
            // Solid, not the default translucent material: the rows are opaque and no solid colour can match a blur.
            backgroundStyle={{ backgroundColor: colors.background }}
            enableDynamicSizing={false}
            enablePanDownToClose
            ref={ref}
            snapPoints={[`${detent * 100}%`, "100%"]}
        >
            <SheetGestureRoot fill>
                <View className="bg-background flex-1">
                    {/* Explicit heights, so the floor above subtracts exactly the chrome even at zero. */}
                    <View className="items-center justify-center px-5" style={{ height: TITLE_HEIGHT }}>
                        <Text className="font-sans-semibold text-foreground text-headline">
                            {t("onboarding.currency.picker.title")}
                        </Text>
                    </View>

                    <View className="px-5 pb-2" style={{ height: SEARCH_HEIGHT }}>
                        <View className="bg-surface flex-1 flex-row items-center gap-2 rounded-full px-4">
                            <AppSymbol
                                name="magnifyingglass"
                                size={16}
                                tintColor={colors.muted}
                                type="monochrome"
                                weight="semibold"
                            />
                            <BottomSheetTextInput
                                autoCapitalize="characters"
                                autoCorrect={false}
                                onChangeText={setQuery}
                                placeholder={t("onboarding.currency.picker.searchPlaceholder")}
                                placeholderTextColor={colors.muted}
                                style={[SEARCH_FIELD, { color: colors.foreground }]}
                                value={query}
                            />
                        </View>
                    </View>

                    <CurrencyPickerList
                        contentContainerStyle={{ paddingBottom: sheetBottom, paddingHorizontal: 20 }}
                        favourites={favourites}
                        onSelect={onSelect}
                        onToggleFavourite={db === null ? null : onToggleFavourite}
                        query={query}
                        selected={selected}
                        // The sheet lays content into a `{flexGrow:1, height:0}` box, so auto-sized children measure
                        // zero while it animates in and it presents blank. Flex still takes over at the taller detent.
                        style={{ minHeight: listFloor }}
                    />
                </View>
            </SheetGestureRoot>
        </BottomSheetModal>
    );
}
