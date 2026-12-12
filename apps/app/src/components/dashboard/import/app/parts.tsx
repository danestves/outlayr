import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { Button } from "panelui-web/button";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Radio, RadioGroup } from "@/components/ui/radio";

import { ContextStrip, ImportBar, SOURCE_ICON } from "../parts";
import type { WebImportApp } from "./model";

export function AppImportBar({
    children,
    onBack,
    title,
}: {
    children?: ReactNode;
    onBack?: () => void;
    title: ReactNode;
}) {
    const { bar } = useIntlayer("dashboard-import-app");
    return (
        <ImportBar
            back={
                onBack ? (
                    <Button className="-ms-2 gap-1.5" onClick={onBack} size="sm" variant="ghost">
                        <Glyph icon={ArrowLeft01Icon} size={15} />
                        {bar.back}
                    </Button>
                ) : undefined
            }
            title={title}
        >
            {children}
        </ImportBar>
    );
}

export function AppContextStrip({
    name,
    note,
    source,
    trailing,
}: {
    name: ReactNode;
    note?: ReactNode;
    source: WebImportApp;
    trailing?: ReactNode;
}) {
    const { upload } = useIntlayer("dashboard-import");
    return (
        <ContextStrip
            leading={<Glyph className="text-muted-foreground flex-none" icon={SOURCE_ICON[source]} size={16} />}
            trailing={trailing}
        >
            <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                <b className="min-w-0 truncate font-medium">{name}</b>
                <span className="text-muted-foreground">{note ?? upload.readOnDevice}</span>
            </span>
        </ContextStrip>
    );
}

/** A line that opens another screen; `tone` colors the detail when something needs attention. */
export function NavRow({
    detail,
    leading,
    onClick,
    title,
    tone = "",
}: {
    detail?: ReactNode;
    leading?: ReactNode;
    onClick?: () => void;
    title: ReactNode;
    tone?: string;
}) {
    const body = (
        <>
            {leading}
            <span className="min-w-0 flex-1">
                <b className="text-app-body block truncate leading-5 font-medium">{title}</b>
                {detail ? (
                    <small className={`text-app-caption block truncate leading-4 ${tone || "text-muted-foreground"}`}>
                        {detail}
                    </small>
                ) : null}
            </span>
            {onClick ? <Glyph className="text-muted-foreground flex-none" icon={ArrowRight01Icon} size={14} /> : null}
        </>
    );
    const base = "flex w-full items-center gap-3 px-4 py-3 text-start";
    return onClick ? (
        <button className={`${base} hover:bg-app-fill/60 transition-colors`} onClick={onClick} type="button">
            {body}
        </button>
    ) : (
        <div className={base}>{body}</div>
    );
}

export function RadioQuestion({
    children,
    name,
    onValue,
    value,
}: {
    children: ReactNode;
    name: string;
    onValue: (value: string) => void;
    value: string;
}) {
    return (
        <RadioGroup className="block" name={name} onValueChange={onValue} value={value}>
            {children}
        </RadioGroup>
    );
}

export function RadioLine({ children, hint, value }: { children: ReactNode; hint?: ReactNode; value: string }) {
    return (
        <label className="hover:bg-app-fill/60 has-data-checked:bg-app-fill/60 flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors">
            <Radio className="mt-1" value={value} />
            <span className="min-w-0 flex-1">
                <b className="text-app-body block leading-5 font-medium">{children}</b>
                {hint ? <small className="text-muted-foreground text-app-caption block leading-4">{hint}</small> : null}
            </span>
        </label>
    );
}
