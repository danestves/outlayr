import { Popover } from "@base-ui/react/popover";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export { Popover } from "@base-ui/react/popover";

type PopoverContentProps = Pick<
    ComponentProps<typeof Popover.Positioner>,
    "side" | "align" | "sideOffset" | "alignOffset" | "anchor"
> &
    Pick<ComponentProps<typeof Popover.Popup>, "finalFocus" | "className" | "children">;

/** The menu surface with no arrow, portaled with the shell's tokens. */
export function PopoverContent({
    side,
    align = "start",
    sideOffset = 6,
    alignOffset,
    anchor,
    finalFocus,
    className,
    children,
}: PopoverContentProps) {
    return (
        <Popover.Portal>
            <Popover.Positioner
                align={align}
                alignOffset={alignOffset}
                anchor={anchor}
                className="z-60"
                side={side}
                sideOffset={sideOffset}
            >
                <Popover.Popup
                    className={cn(
                        "app-shell ph-no-capture bg-app-float border-app-strong rounded-app-lg text-app-body text-app-ink flex max-h-(--available-height) w-72 flex-col border shadow-(--shadow-app-popover) transition-none outline-none",
                        className
                    )}
                    data-slot="popover"
                    finalFocus={finalFocus}
                >
                    {children}
                </Popover.Popup>
            </Popover.Positioner>
        </Popover.Portal>
    );
}
