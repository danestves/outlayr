import type { ReactNode } from "react";

import { StatusBars } from "./status";

export function PageBar({
    below,
    children,
    leading,
    subline,
    title,
}: {
    below?: ReactNode;
    children?: ReactNode;
    leading?: ReactNode;
    subline?: ReactNode;
    title: ReactNode;
}) {
    return (
        <div>
            <div className="flex min-h-16 flex-wrap items-center gap-2 py-3">
                {leading}
                <div className="mr-auto min-w-0">
                    <h1 className="text-app-heading truncate font-semibold">{title}</h1>
                    {subline ? <p className="text-muted-foreground text-app-label mt-0.5 truncate">{subline}</p> : null}
                    {below ? <div className="mt-2">{below}</div> : null}
                </div>
                {children}
            </div>
            <StatusBars className="max-lg:hidden" />
        </div>
    );
}
