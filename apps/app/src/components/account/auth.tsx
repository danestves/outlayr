import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import ViewOffIcon from "@hugeicons/core-free-icons/ViewOffIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Avatar } from "panelui-web/avatar";
import { Button } from "panelui-web/button";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import type { InputProps } from "panelui-web/input";
import { useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Brand } from "@/components/logo-mark";
import { IconButton } from "@/components/ui/icon-button";

import { CODE_LENGTH, normalizeCode } from "./code";
import { LedgerPreview, LedgerPreviewPeek } from "./ledger-preview";

export function AuthSplit({
    actions,
    children,
    footer,
    peek = false,
    step,
}: {
    actions?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
    peek?: boolean;
    step?: string;
}) {
    return (
        <div className="app-shell bg-background text-foreground grid min-h-dvh lg:grid-cols-[600px_minmax(0,1fr)]">
            <div className="flex flex-col px-10 max-lg:pt-[env(safe-area-inset-top)] max-sm:px-4">
                <div
                    className={
                        peek
                            ? "max-lg:border-border max-lg:bg-app-fill relative shrink-0 max-lg:-mx-10 max-lg:h-[254px] max-lg:border-b max-sm:-mx-4"
                            : "relative shrink-0"
                    }
                >
                    {peek ? (
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden"
                        >
                            <LedgerPreviewPeek />
                        </div>
                    ) : null}
                    <header
                        className={`relative z-10 flex h-16 shrink-0 items-center gap-3 ${peek ? "max-lg:px-10 max-sm:px-4" : ""}`}
                    >
                        <Brand className="mr-auto" />
                        {actions}
                    </header>
                </div>
                <main className="max-lg:[&_input]:text-app-field! m-auto w-full max-w-90 py-8 max-sm:pt-6 max-sm:pb-0">
                    <div data-motion="dissolve" key={step}>
                        {children}
                    </div>
                </main>
                <div className="flex min-h-16 shrink-0 items-center py-4 max-sm:pb-[calc(1rem+env(safe-area-inset-bottom))]">
                    {footer}
                </div>
            </div>
            <aside
                aria-hidden="true"
                className="bg-app-fill border-border relative overflow-hidden border-l max-lg:hidden"
            >
                <LedgerPreview />
            </aside>
        </div>
    );
}

export function AuthHead({ body, title }: { body?: ReactNode; title: ReactNode }) {
    return (
        <div className="mb-6">
            <h1 className="text-app-hero sm:text-app-hero-lg font-semibold tracking-tight">{title}</h1>
            {body ? <p className="text-muted-foreground text-app-label mt-1.5">{body}</p> : null}
        </div>
    );
}

export function BackLink({ disabled, label, onClick }: { disabled?: boolean; label: string; onClick: () => void }) {
    return (
        <Button
            className="text-muted-foreground mb-4 -ml-1.5 h-7 gap-1.5 px-1.5"
            disabled={disabled}
            onClick={onClick}
            size="sm"
            type="button"
            variant="ghost"
        >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={16} strokeWidth={2} />
            {label}
        </Button>
    );
}

type AvatarVars = CSSProperties & { "--avatar-color": string; "--avatar-size": string };

const tintAvatarStyle = (size: number): AvatarVars => ({
    "--avatar-color": "var(--color-app-tint)",
    "--avatar-size": `${size}px`,
});

const TINT_INITIALS =
    "flex-none [&_[data-slot=avatar-face]>span]:bg-[color-mix(in_oklab,var(--avatar-color)_24%,var(--color-app-group))] [&_[data-slot=avatar-face]>span]:text-[color-mix(in_oklab,var(--avatar-color),var(--foreground)_40%)] [&_[data-slot=avatar-face]>span]:text-app-caption [&_[data-slot=avatar-face]>span]:tracking-normal [&_[data-slot=avatar-face]]:after:hidden";

export function TintAvatar({ name, size = 24 }: { name: string; size?: number }) {
    return <Avatar className={TINT_INITIALS} name={name} style={tintAvatarStyle(size)} />;
}

export function HeaderWho({ children, email }: { children: ReactNode; email: string }) {
    return (
        <span className="ph-no-capture flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="flex">
                <TintAvatar name={email} />
            </span>
            <span className="text-muted-foreground text-app-label truncate">{children}</span>
        </span>
    );
}

export function PasswordField({
    error,
    label,
    labelAction,
    ...input
}: Omit<InputProps, "type"> & { error?: ReactNode; label: ReactNode; labelAction?: ReactNode }) {
    const copy = useIntlayer("sign-in");
    const [shown, setShown] = useState(false);
    return (
        <Field invalid={Boolean(error)}>
            <div className="flex w-full items-center justify-between gap-2">
                <Field.Label className="w-auto">{label}</Field.Label>
                {labelAction ? <span className="shrink-0">{labelAction}</span> : null}
            </div>
            <Input.Group size="lg">
                <Input {...input} type={shown ? "text" : "password"} />
                <Input.Addon align="end">
                    <IconButton
                        className="text-muted-foreground"
                        icon={shown ? ViewOffIcon : ViewIcon}
                        label={shown ? copy.hide.value : copy.show.value}
                        onClick={() => setShown(!shown)}
                        size="sm"
                    />
                </Input.Addon>
            </Input.Group>
            {error ? <Field.Error match>{error}</Field.Error> : null}
        </Field>
    );
}

const FIRST_SLOTS = [0, 1, 2] as const;
const LAST_SLOTS = [3, 4, 5] as const;

export function CodeField({
    disabled = false,
    error,
    label,
    onChange,
    value,
}: {
    disabled?: boolean;
    error?: ReactNode;
    label?: ReactNode;
    onChange: (code: string) => void;
    value: string;
}) {
    const copy = useIntlayer("sign-in");
    const id = useId();
    const [focused, setFocused] = useState(false);
    const active = Math.min(value.length, CODE_LENGTH - 1);
    const slotTone = (slot: number) => {
        const ring = focused && slot === active;
        if (error) {
            return ring ? "border-app-warn ring-app-warn/30 ring-3" : "border-app-warn";
        }
        return ring ? "border-app-tint ring-app-tint/30 ring-3" : "border-input";
    };
    const slot = (index: number) => (
        <span
            className={`bg-app-input rounded-app-md text-app-hero flex h-13 items-center justify-center border font-mono font-medium tabular-nums shadow-xs ${slotTone(index)}`}
            key={index}
        >
            {value.charAt(index)}
        </span>
    );
    return (
        <div className="mb-5">
            {label ? (
                <label className="text-app-label mb-2 block font-medium" htmlFor={id}>
                    {label}
                </label>
            ) : null}
            <div className={`relative ${disabled ? "text-muted-foreground opacity-60" : ""}`}>
                <div
                    aria-hidden="true"
                    className="grid grid-cols-[repeat(3,minmax(0,1fr))_12px_repeat(3,minmax(0,1fr))] gap-2"
                >
                    {FIRST_SLOTS.map(slot)}
                    <span className="text-muted-foreground text-app-heading flex items-center justify-center font-mono">
                        -
                    </span>
                    {LAST_SLOTS.map(slot)}
                </div>
                <input
                    aria-describedby={error ? `${id}-error` : undefined}
                    aria-invalid={error ? true : undefined}
                    aria-label={label ? undefined : copy.code.value}
                    autoComplete="one-time-code"
                    autoFocus
                    id={id}
                    className="text-app-field absolute inset-0 w-full cursor-text opacity-0 disabled:cursor-default"
                    disabled={disabled}
                    inputMode="numeric"
                    onBlur={() => setFocused(false)}
                    onChange={(event) => onChange(normalizeCode(event.target.value))}
                    onFocus={() => setFocused(true)}
                    value={value}
                />
            </div>
            {error ? (
                <p className="text-app-warn text-app-label mt-2" id={`${id}-error`} role="alert">
                    {error}
                </p>
            ) : null}
        </div>
    );
}

export function Divider({ children }: { children: ReactNode }) {
    return (
        <p className="text-muted-foreground text-app-caption before:bg-border after:bg-border my-4 flex items-center gap-3 before:h-px before:flex-1 after:h-px after:flex-1">
            {children}
        </p>
    );
}
