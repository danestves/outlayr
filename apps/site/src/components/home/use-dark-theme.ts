import { subscribeTheme } from "@outlayr/shared/theme";
import { useSyncExternalStore } from "react";

export function useDarkTheme() {
    return useSyncExternalStore(
        subscribeTheme,
        () => document.documentElement.dataset.theme === "dark",
        () => false
    );
}
