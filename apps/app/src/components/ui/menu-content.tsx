import { Menu as BaseMenu } from "@base-ui/react/menu";
import { Menu } from "panelui-web/menu";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Portaled outside the shell, so it carries the shell's tokens itself. The canvas opens menus `instant`. */
const MENU =
    "app-shell app-menu ph-no-capture transition-none bg-app-float border-app-strong rounded-app-lg shadow-(--shadow-app-popover) w-62 text-app-body text-app-ink";
const POSITIONER = "z-60 outline-none";

export interface MenuHeader {
    name: ReactNode;
    meta?: ReactNode;
    amount?: ReactNode;
}

export function MenuContent({
    align = "start",
    alignOffset,
    anchor,
    className,
    container,
    header,
    children,
    side = "bottom",
    sideOffset = 6,
    onKeyDownCapture,
    ...props
}: ComponentProps<typeof Menu.Content> & { header?: MenuHeader }) {
    return (
        <BaseMenu.Portal container={container}>
            <BaseMenu.Positioner
                align={align}
                alignOffset={alignOffset}
                anchor={anchor}
                className={POSITIONER}
                side={side}
                sideOffset={sideOffset}
            >
                <BaseMenu.Popup
                    className={cn(
                        "max-h-(--available-height) min-w-48 origin-(--transform-origin) overflow-y-auto rounded-xl border p-1 shadow-lg outline-none",
                        MENU,
                        className
                    )}
                    data-slot="menu-content"
                    onKeyDownCapture={(event) => {
                        // Redact hands handlers the native event, and base-ui's menu calls this on every key
                        // when its trigger sits in a Toolbar or Tabs.List.
                        event.isPropagationStopped = () => event.nativeEvent.cancelBubble;
                        onKeyDownCapture?.(event);
                    }}
                    {...props}
                >
                    {header ? (
                        <>
                            <div className="flex items-start gap-2.5 px-2 pt-1.5 pb-2.5">
                                <div className="min-w-0">
                                    <div className="text-app-body truncate font-medium">{header.name}</div>
                                    {header.meta ? (
                                        <div className="text-app-caption text-app-muted truncate">{header.meta}</div>
                                    ) : null}
                                </div>
                                {header.amount ? (
                                    <span className="text-app-body ms-auto font-mono font-medium tabular-nums">
                                        {header.amount}
                                    </span>
                                ) : null}
                            </div>
                            <Menu.Separator />
                        </>
                    ) : null}
                    {children}
                </BaseMenu.Popup>
            </BaseMenu.Positioner>
        </BaseMenu.Portal>
    );
}

export function MenuSubContent({ className, side = "inline-end", ...props }: ComponentProps<typeof Menu.SubContent>) {
    return <MenuContent alignOffset={-4} className={className} side={side} sideOffset={4} {...props} />;
}
