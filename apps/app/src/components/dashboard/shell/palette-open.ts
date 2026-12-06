import { useOnMount } from "@outlayr/shared/lifecycle";
import { useSyncExternalStore } from "react";

let open = false;
let listening = false;
const listeners = new Set<() => void>();

export function setPaletteOpen(next: boolean) {
    open = next;
    for (const listener of listeners) {
        listener();
    }
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const usePaletteOpen = () =>
    useSyncExternalStore(
        subscribe,
        () => open,
        () => false
    );

/** True once the mounted palette's own hotkey listener is live, so the shell's early one stands down. */
export const paletteListening = () => listening;

// Effects run children first, so the dialog's keydown listener is already registered when this one runs.
export function usePaletteListening() {
    useOnMount(() => {
        listening = true;
        return () => {
            listening = false;
        };
    });
}
