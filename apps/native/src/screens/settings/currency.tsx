import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { TextInput, View } from "react-native";

import { AppSymbol } from "@/components/app-symbol";
import { CurrencyPickerList } from "@/components/currency-picker-list";
import { SEARCH_FIELD } from "@/components/search-field-style";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useFavouriteCurrencies } from "@/data/favourite-currencies";
import { useToggleFavouriteCurrency } from "@/hooks/use-toggle-favourite-currency";
import { useTranslation } from "@/i18n/context";
import { useInDetailPane } from "@/navigation/list-detail";
import { setCurrencyCommand } from "@/state/settings-commands";
import { useAtomAction } from "@/state/use-atom-action";
import { useColors } from "@/theme/use-colors";

export function Currency() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
    const colors = useColors();
    const inDetailPane = useInDetailPane();
    const setCurrency = useAtomAction(setCurrencyCommand, {
        onSuccess: () => {
            // A detail pane has no screen to pop: the list beside it already shows the new code.
            if (!inDetailPane) {
                router.back();
            }
        },
    });
    const selected = useGlobalCurrency(db);
    const favourites = useFavouriteCurrencies(db);
    const [query, setQuery] = useState("");

    const onSelect = (code: string) => setCurrency({ code, db });

    const onToggleFavourite = useToggleFavouriteCurrency(db);

    return (
        <View className="bg-background flex-1">
            {inDetailPane ? (
                // The list owns the header here, so the field sits in the content above the currencies.
                <View className="px-5 pt-3 pb-2">
                    <View className="bg-surface h-12 flex-row items-center gap-2 rounded-full px-4">
                        <AppSymbol
                            name="magnifyingglass"
                            size={16}
                            tintColor={colors.muted}
                            type="monochrome"
                            weight="semibold"
                        />
                        <TextInput
                            autoCapitalize="characters"
                            autoCorrect={false}
                            onChangeText={setQuery}
                            placeholder={t("settings.currency.search")}
                            placeholderTextColor={colors.muted}
                            style={[SEARCH_FIELD, { color: colors.foreground }]}
                            value={query}
                        />
                    </View>
                </View>
            ) : (
                <Stack.SearchBar
                    autoCapitalize="characters"
                    hideWhenScrolling={false}
                    onChangeText={(event) => setQuery(event.nativeEvent.text)}
                    // Android only: collapsing the field back into its icon drops the filter with it.
                    onClose={() => setQuery("")}
                    placeholder={t("settings.currency.search")}
                />
            )}
            <CurrencyPickerList
                contentContainerStyle={{ paddingBottom: 40, paddingHorizontal: 20 }}
                favourites={favourites}
                onSelect={onSelect}
                onToggleFavourite={onToggleFavourite}
                query={query}
                selected={selected}
            />
        </View>
    );
}
