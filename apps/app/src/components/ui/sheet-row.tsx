import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const ROW = "border-border text-app-body flex min-h-12 w-full items-center gap-3 border-b text-left";

/** One full-bleed label and value in a phone sheet, or a button when it opens a picker. */
export function SheetRow({
    children,
    className,
    label,
    meta,
    onPress,
    valueClassName,
}: {
    children: ReactNode;
    className?: string;
    label: ReactNode;
    meta?: ReactNode;
    onPress?: () => void;
    valueClassName?: string;
}) {
    const body = (
        <>
            <span className="text-muted-foreground w-24 shrink-0 text-left">{label}</span>
            <span className={cn("min-w-0 flex-1", valueClassName)}>{children}</span>
            {meta ? <span className="text-muted-foreground text-app-caption shrink-0 font-mono">{meta}</span> : null}
            {onPress ? <HugeiconsIcon className="text-app-ghost shrink-0" icon={ArrowRight01Icon} size={16} /> : null}
        </>
    );
    if (onPress) {
        return (
            <button className={cn(ROW, className)} onClick={onPress} type="button">
                {body}
            </button>
        );
    }
    return <div className={cn(ROW, className)}>{body}</div>;
}
