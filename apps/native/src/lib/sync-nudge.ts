const listeners = new Set<() => void>();

/** The sync engine listens here, so a caller can ask for a pass outside a write or a foreground. */
export function requestSyncNudge(): void {
    for (const listener of listeners) {
        listener();
    }
}

export function subscribeSyncNudge(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
