/**
 * Remembers the last result per anchor and reuses it while every other argument is the same value.
 * Ledger collections are snapshots that are replaced, never edited in place, so identity says unchanged.
 */
export function lastBy<Anchor extends object, Rest extends readonly unknown[], Result>(
    compute: (anchor: Anchor, ...rest: Rest) => Result
) {
    const kept = new WeakMap<Anchor, { rest: Rest; result: Result }>();
    return (anchor: Anchor, ...rest: Rest): Result => {
        const last = kept.get(anchor);
        if (
            last &&
            last.rest.length === rest.length &&
            last.rest.every((value, index) => Object.is(value, rest[index]))
        ) {
            return last.result;
        }
        const result = compute(anchor, ...rest);
        kept.set(anchor, { rest, result });
        return result;
    };
}
