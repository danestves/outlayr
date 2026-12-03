import { Tooltip } from "panelui-web/tooltip";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export { Tooltip } from "panelui-web/tooltip";

export function TooltipContent({
    className,
    ...props
}: Omit<ComponentProps<typeof Tooltip.Content>, "variant" | "arrow">) {
    return (
        <Tooltip.Content
            arrow={false}
            className={cn("app-shell app-tip whitespace-nowrap", className)}
            sideOffset={6}
            variant="solid"
            {...props}
        />
    );
}
