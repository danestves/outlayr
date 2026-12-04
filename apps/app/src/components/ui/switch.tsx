import { Switch as PanelSwitch } from "panelui-web/switch";
import type { SwitchProps } from "panelui-web/switch";

import { cn } from "@/lib/utils";

const SWITCH_CLASS =
    "bg-app-fill data-unchecked:ring-app-ghost data-unchecked:ring-1 data-unchecked:ring-inset dark:data-unchecked:ring-app-muted data-checked:bg-app-tint [&_[data-slot=switch-thumb]]:bg-app-float data-disabled:opacity-45 disabled:opacity-45";

export function Switch({ className, ...props }: SwitchProps) {
    return <PanelSwitch {...props} className={cn(SWITCH_CLASS, className)} size="sm" />;
}
