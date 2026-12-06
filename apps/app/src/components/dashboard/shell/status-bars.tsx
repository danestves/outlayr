import { createContext, useContext } from "react";
import type { ReactNode } from "react";

export const StatusBarsNode = createContext<ReactNode>(null);

/** Draws the provider's bar where the page header or the phone shell leaves room for it. */
const PLACEMENT = {
    bare: undefined,
    page: "max-lg:hidden",
    // Desktop pages without a page bar (pending, first visit) keep the shell's bar.
    shell: "lg:group-has-[[data-page-status]]/main:hidden",
} as const;

export function StatusBars({ placement = "page" }: { placement?: keyof typeof PLACEMENT }) {
    const bars = useContext(StatusBarsNode);
    if (bars === null) {
        return null;
    }
    return (
        <div className={PLACEMENT[placement]} data-page-status={placement === "page" ? "" : undefined}>
            {bars}
        </div>
    );
}
