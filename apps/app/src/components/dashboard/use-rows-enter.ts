import { useOnMount } from "@outlayr/shared/lifecycle";
import { useState } from "react";

/** The rows already on the first paint must not animate; only rows that arrive later do. */
export function useRowsEnter() {
    const [entered, setEntered] = useState(false);
    useOnMount(() => {
        setEntered(true);
    });
    return entered ? { "data-rows-enter": "" } : {};
}
