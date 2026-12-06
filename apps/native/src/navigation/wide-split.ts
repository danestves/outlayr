import { Platform } from "react-native";

import { useWideScreen } from "./screen-frame";

/** Balances splits list and detail only on iOS: Android keeps its full-width lists. */
export function useWideSplit(): boolean {
    const wide = useWideScreen();
    return wide && Platform.OS === "ios";
}

/** The row a split shows: the current pick while it still exists, else the first. */
export function selectedOrFirst(selectedId: string | null, ids: readonly string[]): string | null {
    if (selectedId !== null && ids.includes(selectedId)) {
        return selectedId;
    }
    return ids[0] ?? null;
}
