import type { ReactNode } from "react";

export function PageBar({
    below,
    children,
    subline,
    title,
}: {
    below?: ReactNode;
    children?: ReactNode;
    subline?: ReactNode;
    title: ReactNode;
}) {
    return (
        <div className="flex min-h-16 flex-wrap items-center gap-2 py-3">
            <div className="mr-auto min-w-0">
                <h1 className="text-app-heading truncate font-semibold">{title}</h1>
                {subline ? <p className="text-muted-foreground text-app-label mt-0.5 truncate">{subline}</p> : null}
                {below ? <div className="mt-2">{below}</div> : null}
            </div>
            {children}
        </div>
    );
}
