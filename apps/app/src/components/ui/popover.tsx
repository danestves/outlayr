import { Popover } from "@base-ui/react/popover";
import type { ComponentProps, ReactNode } from "react";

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

export function PopoverHeader({ title, meta }: { title: ReactNode; meta?: ReactNode }) {
    return (
        <Popover.Title className="text-app-label flex h-10 items-center px-3.5 font-semibold">
            <span className="min-w-0 truncate">{title}</span>
            {meta ? (
                <span className="text-app-caption text-app-muted ms-auto font-mono font-normal tabular-nums">
                    {meta}
                </span>
            ) : null}
        </Popover.Title>
    );
}

export function PopoverBody({ className, children }: { className?: string; children: ReactNode }) {
    return <div className={cn("flex flex-col gap-2.5 px-3.5 pb-3.5", className)}>{children}</div>;
}

export function PopoverFooter({ children }: { children: ReactNode }) {
    return <div className="border-app-rule flex justify-end gap-2 border-t px-3.5 py-2.5">{children}</div>;
}
