const KEPT = 8;

/** Reads a key or fills it, keeping the most recent few, so a per-ledger cache can't grow with every view visited. */
export function remember<V>(memo: Map<string, V>, key: string, make: () => V): V {
    const kept = memo.get(key);
    if (kept !== undefined) {
        memo.delete(key);
        memo.set(key, kept);
        return kept;
    }
    const value = make();
    memo.set(key, value);
    for (const oldest of memo.keys()) {
        if (memo.size <= KEPT) {
            break;
        }
        memo.delete(oldest);
    }
    return value;
}
