import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
    const query = window.matchMedia(WIDE);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

export function useWide() {
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(WIDE).matches,
        () => true
    );
}

// 80rem, the width the docked aside hides below (`max-xl`), so the two always agree.
const DOCKED = "(min-width: 80rem)";

function subscribeDocked(onChange: () => void) {
    const query = window.matchMedia(DOCKED);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

/** Where an entry opens beside the list instead of over it. */
export function useDocked() {
    return useSyncExternalStore(
        subscribeDocked,
        () => window.matchMedia(DOCKED).matches,
        () => true
    );
}

const PHONE = "(max-width: 767px)";

function subscribePhone(onChange: () => void) {
    const query = window.matchMedia(PHONE);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

/** Under the width the Insights tabs are drawn for, where the single phone screen stands in. */
export function usePhone() {
    return useSyncExternalStore(
        subscribePhone,
        () => window.matchMedia(PHONE).matches,
        () => false
    );
}
