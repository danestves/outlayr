import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { CurrencyPickerList } from "@/components/currency-picker-list";
import { useDatabase } from "@/contexts/local-data-context";
import { useGlobalCurrency } from "@/data/app-meta";
import { useFavouriteCurrencies } from "@/data/favourite-currencies";
import { useToggleFavouriteCurrency } from "@/hooks/use-toggle-favourite-currency";
import { useTranslation } from "@/i18n/context";
import { useInDetailPane } from "@/navigation/list-detail";
import { setCurrencyCommand } from "@/state/settings-commands";
import { useAtomAction } from "@/state/use-atom-action";

export function Currency() {
    const db = useDatabase();
    const router = useRouter();
    const t = useTranslation();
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
            {/* In a detail pane this lands in the host's header, where Settings has no search of its own. */}
            <Stack.SearchBar
                autoCapitalize="characters"
                hideWhenScrolling={false}
                onCancelButtonPress={() => setQuery("")}
                onChangeText={(event) => setQuery(event.nativeEvent.text)}
                // Android only: collapsing the field back into its icon drops the filter with it.
                onClose={() => setQuery("")}
                placeholder={t("settings.currency.search")}
            />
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
