import { Dialog } from "panelui-web/dialog";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type ContentProps = ComponentProps<typeof Dialog.Content>;

/** Where focus goes once the dialog is gone, read by the popup when it unmounts. */
interface CloseFocus {
    finalFocus?: () => HTMLElement | null;
}

/** Portaled outside the shell, so it carries the shell's tokens itself. */
export function DialogContent({ className, ...props }: ContentProps & CloseFocus) {
    return <Dialog.Content className={cn("app-shell ph-no-capture", className)} {...props} />;
}
