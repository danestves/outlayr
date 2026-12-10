import { useLatest } from "@outlayr/shared/lifecycle";
import { useState } from "react";

/**
 * One identity for a handler, so a memoized row does not re-render on every parent render. Event handlers only, since
 * the latest closure is published after commit.
 */
export function useHandler<Args extends unknown[], Result>(handler: (...args: Args) => Result) {
    const latest = useLatest(handler);
    const [stable] = useState(
        () =>
            (...args: Args) =>
                latest.current(...args)
    );
    return stable;
}
