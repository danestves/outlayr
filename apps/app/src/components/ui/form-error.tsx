import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A submit refusal, set beside the button that can send it again. */
export function FormError({
    children,
    className,
    detail,
}: {
    children: ReactNode;
    className?: string;
    detail?: ReactNode;
}) {
    return (
        <p className={cn("text-app-label flex items-center gap-2", className)} role="alert">
            <HugeiconsIcon className="text-app-warn shrink-0" icon={AlertCircleIcon} size={16} />
            <span className="min-w-0">
                {children}
                {detail ? <span className="text-muted-foreground"> {detail}</span> : null}
            </span>
        </p>
    );
}
