import { Radio as PanelRadio } from "panelui-web/radio-group";
import type { RadioProps } from "panelui-web/radio-group";

import { cn } from "@/lib/utils";

export { RadioGroup } from "panelui-web/radio-group";

const RADIO_CLASS =
    "border-app-strong bg-app-input data-checked:border-app-tint data-checked:bg-app-tint [&_[data-slot=radio-indicator]]:size-1.5 [&_[data-slot=radio-indicator]]:bg-app-on-tint data-disabled:opacity-45 disabled:opacity-45";

export function Radio({ className, ...props }: RadioProps) {
    return <PanelRadio className={cn(RADIO_CLASS, className)} {...props} />;
}
