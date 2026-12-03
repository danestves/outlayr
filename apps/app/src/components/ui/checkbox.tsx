import { Checkbox as PanelCheckbox } from "panelui-web/checkbox";
import type { CheckboxProps } from "panelui-web/checkbox";

import { cn } from "@/lib/utils";

const CHECKBOX_CLASS = "border-app-strong bg-app-input data-disabled:opacity-45 disabled:opacity-45";

export function Checkbox({ className, ...props }: CheckboxProps) {
    return <PanelCheckbox className={cn(CHECKBOX_CLASS, className)} {...props} />;
}
