import { Sheet } from "panelui-web/sheet";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type ContentProps = ComponentProps<typeof Sheet.Content>;

/** Where focus goes once the sheet is gone, read by the popup when it unmounts. */
interface CloseFocus {
    finalFocus?: () => HTMLElement | null;
}

/** Portaled outside the shell, so it carries the shell's tokens itself. */
export function SheetContent({ className, ...props }: ContentProps & CloseFocus) {
    return <Sheet.Content className={cn("app-shell ph-no-capture", className)} {...props} />;
}
