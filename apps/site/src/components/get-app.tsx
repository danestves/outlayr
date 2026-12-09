import type { ReactNode } from "react";

export const DOWNLOAD_HREF = "/download?utm_source=site&utm_medium=cta";

const BUTTON =
    "relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-full outline-none transition-[background-color,color,border-color,box-shadow,scale] duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.97] motion-reduce:active:scale-100 shadow-xs inset-shadow-[0_1px_0_rgb(255_255_255/0.12)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4";

/** Follows its link to the store on a phone; elsewhere scripts/site.ts opens the dialog instead. */
export function GetAppButton({
    children,
    className = "",
    placement,
    tone,
}: {
    children: ReactNode;
    className?: string;
    placement: string;
    tone?: "glass";
}) {
    return (
        <a
            aria-haspopup="dialog"
            className={`${BUTTON} ${className}`}
            data-astro-prefetch="false"
            data-get-app={placement}
            data-tone={tone}
            href={DOWNLOAD_HREF}
        >
            {children}
        </a>
    );
}
