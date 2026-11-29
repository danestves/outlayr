import { AlertDialog } from "panelui-web/alert-dialog";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type ContentProps = ComponentProps<typeof AlertDialog.Content>;

/** Where focus goes once the alert is gone, read by the popup when it unmounts. */
interface CloseFocus {
    finalFocus?: () => HTMLElement | null;
}

/** Portaled outside the shell, so it carries the shell's tokens itself. */
export function AlertDialogContent({ className, ...props }: ContentProps & CloseFocus) {
    return <AlertDialog.Content className={cn("app-shell ph-no-capture", className)} {...props} />;
}
