import { Platform } from "react-native";

import { useTablet, useWideScreen } from "./screen-frame";

/** Lists split beside their detail on a wide iOS screen or an Android tablet (sw600dp, open foldables included). */
export function useWideSplit(): boolean {
    const wide = useWideScreen();
    const tablet = useTablet();
    return wide && (Platform.OS === "ios" || tablet);
}

/** The row a split shows: the current pick while it still exists, else the first. */
export function selectedOrFirst(selectedId: string | null, ids: readonly string[]): string | null {
    if (selectedId !== null && ids.includes(selectedId)) {
        return selectedId;
    }
    return ids[0] ?? null;
}

/**
 * `renamed` maps a pick whose row now uses another key, such as a category that gained a budget.
 * A pick without a surviving replacement still falls back to the first row, as a deletion should.
 */
export function selectedOrRenamed(
    selectedId: string | null,
    ids: readonly string[],
    renamed: (id: string) => string | null
): string | null {
    if (selectedId === null || ids.includes(selectedId)) {
        return selectedOrFirst(selectedId, ids);
    }
    const replacement = renamed(selectedId);
    if (replacement !== null && ids.includes(replacement)) {
        return replacement;
    }
    return ids[0] ?? null;
}
