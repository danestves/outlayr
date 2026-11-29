import type { ReactNode, Ref } from "react";

// The negative end and bottom margins cancel the page's px-6 and pb-6, so the panel meets the viewport edges.
const ASIDE =
    "bg-card border-border sticky top-0 -me-6 -mb-6 ms-2 flex h-dvh w-[392px] shrink-0 flex-col self-start overflow-hidden border-s";

/** The detail panel docked flush against the right of a page, beside its list. */
export function PanelAside({
    animate,
    children,
    from = "xl",
    slotRef,
}: {
    animate: boolean;
    children: ReactNode;
    /** The width it docks from; below it the page shows a sheet, so the server render hides the aside. */
    from?: "xl" | "90rem";
    slotRef?: Ref<HTMLElement>;
}) {
    const hide = from === "xl" ? "max-xl:hidden" : "max-[90rem]:hidden";
    return (
        <aside className={`${ASIDE} ${hide} ${animate ? "app-dock-in" : ""}`} ref={slotRef}>
            {/* 391 is the content box: 392 less the left border, fixed so the opening width tween never reflows it. */}
            <div className="flex h-full w-[391px] shrink-0 flex-col">{children}</div>
        </aside>
    );
}
