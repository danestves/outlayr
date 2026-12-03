import { Field } from "panelui-web/field";
import type { FieldProps } from "panelui-web/field";
import { Textarea as PanelTextarea } from "panelui-web/textarea";
import type { TextareaProps } from "panelui-web/textarea";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const BOX =
    "border-app-rule rounded-app-sm bg-app-input shadow-(--shadow-app-panel) px-3 py-2 focus-visible:border-app-tint focus-visible:ring-3 focus-visible:ring-app-tint/22";

export interface TextareaFieldProps extends TextareaProps {
    error?: ReactNode;
    hint?: ReactNode;
    invalid?: FieldProps["invalid"];
    label?: ReactNode;
}

export function Textarea({
    className,
    defaultValue,
    error,
    hint,
    invalid = false,
    label,
    minRows = 3,
    onChange,
    value,
    variant,
    ...props
}: TextareaFieldProps) {
    const footer = error ?? hint;
    const box = (
        <PanelTextarea
            aria-invalid={invalid || undefined}
            className={cn(variant === "ghost" ? undefined : BOX, className)}
            defaultValue={defaultValue}
            minRows={minRows}
            onChange={onChange}
            value={value}
            variant={variant}
            {...props}
        />
    );
    // A nested Field would steal the control id from an outer Field's label.
    if (!label && !footer) {
        return box;
    }
    return (
        <Field invalid={invalid}>
            {label ? <Field.Label>{label}</Field.Label> : null}
            {box}
            {footer ? (
                <div className="text-app-caption mt-1.5 flex justify-between gap-3">
                    <span className={invalid ? "text-app-warn" : "text-app-muted"}>{footer}</span>
                </div>
            ) : null}
        </Field>
    );
}
