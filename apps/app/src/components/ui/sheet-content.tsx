import { Sheet } from "panelui-web/sheet";
import type { ComponentProps, ReactNode } from "react";

import { useWide } from "@/components/dashboard/insights/use-wide";
import { cn } from "@/lib/utils";

type ContentProps = ComponentProps<typeof Sheet.Content>;

/** Where focus goes once the sheet is gone, read by the popup when it unmounts. */
interface CloseFocus {
    finalFocus?: () => HTMLElement | null;
}

export interface SheetBarProps {
    end?: ReactNode;
    start?: ReactNode;
    title: ReactNode;
}

/** The phone sheet's text header: close on the left, title centred, action tinted on the right. */
export function SheetBar({ end, start, title }: SheetBarProps) {
    return (
        <div className="border-border h-app-control-lg grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b px-4">
            <span className="text-app-body text-muted-foreground justify-self-start">{start}</span>
            <Sheet.Title className="text-app-title max-w-56 truncate font-semibold">{title}</Sheet.Title>
            <span className="text-app-body text-app-tint justify-self-end font-semibold">{end}</span>
        </div>
    );
}

/** Portaled outside the shell, so it carries the shell's tokens itself. */
export function SheetContent({
    bar,
    children,
    className,
    detached,
    showClose,
    showGrabber,
    size,
    ...props
}: ContentProps & CloseFocus & { bar?: SheetBarProps }) {
    const wide = useWide();
    let header = null;
    if (bar) {
        header = wide ? (
            <Sheet.Header title={bar.title} />
        ) : (
            <div className="pt-4">
                <SheetBar {...bar} />
            </div>
        );
    }
    return (
        <Sheet.Content
            className={cn(
                "app-shell ph-no-capture",
                wide
                    ? undefined
                    : "app-sheet-phone bg-card rounded-t-app-2xl max-h-[calc(100dvh_-_env(safe-area-inset-top)_-_12px)] rounded-b-none pb-[max(16px,env(safe-area-inset-bottom))] max-lg:-mx-(--sheet-gap)! max-lg:w-[calc(100%+2*var(--sheet-gap))]! max-lg:max-w-[calc(100%+2*var(--sheet-gap))]!",
                className
            )}
            detached={wide ? detached : false}
            showClose={wide || !bar || !bar.start ? showClose : false}
            showGrabber={wide ? showGrabber : (showGrabber ?? true)}
            size={size}
            {...props}
        >
            {header}
            {children}
        </Sheet.Content>
    );
}
