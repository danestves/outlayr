import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import DatabaseBackupIcon from "@hugeicons/core-free-icons/DatabaseBackupIcon";
import Download04Icon from "@hugeicons/core-free-icons/Download04Icon";
import File01Icon from "@hugeicons/core-free-icons/File01Icon";
import Note01Icon from "@hugeicons/core-free-icons/Note01Icon";
import Notion01Icon from "@hugeicons/core-free-icons/Notion01Icon";
import PackageIcon from "@hugeicons/core-free-icons/PackageIcon";
import Pdf01Icon from "@hugeicons/core-free-icons/Pdf01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import Upload04Icon from "@hugeicons/core-free-icons/Upload04Icon";
import Wallet01Icon from "@hugeicons/core-free-icons/Wallet01Icon";
import type { IconSvgElement } from "@hugeicons/react";
import { Frame } from "panelui-web/frame";
import { useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import bluecoinsLogo from "@/assets/import-sources/bluecoins-72.webp?no-inline";
import bluecoinsLogoLarge from "@/assets/import-sources/bluecoins-144.webp?no-inline";
import moneyManagerLogo from "@/assets/import-sources/money-manager-72.webp?no-inline";
import moneyManagerLogoLarge from "@/assets/import-sources/money-manager-144.webp?no-inline";
import moneyProLogo from "@/assets/import-sources/money-pro-72.webp?no-inline";
import moneyProLogoLarge from "@/assets/import-sources/money-pro-144.webp?no-inline";
import notionLogo from "@/assets/import-sources/notion-72.webp?no-inline";
import notionLogoLarge from "@/assets/import-sources/notion-144.webp?no-inline";
import tuCajaLogo from "@/assets/import-sources/tu-caja-72.webp?no-inline";
import tuCajaLogoLarge from "@/assets/import-sources/tu-caja-144.webp?no-inline";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { StatusBars } from "@/components/dashboard/shell/status-bars";

import type { ImportSource } from "./store";

export const STEPS = ["upload", "match", "review", "done"] as const;
export type Step = (typeof STEPS)[number];

const STEP_CHIP =
    "dash-figure flex size-5 flex-none items-center justify-center rounded-full text-app-micro font-medium";

function chipTone(on: boolean, done: boolean) {
    if (on) {
        return "bg-primary text-primary-foreground";
    }
    return done ? "bg-app-income/15 text-app-income" : "bg-app-fill text-muted-foreground";
}

export function Stepper({ step, ticked }: { step: Step; ticked?: Step }) {
    const { steps } = useIntlayer("dashboard-import");
    const current = STEPS.indexOf(step);
    return (
        <ol className="flex min-w-0 items-center gap-2 max-lg:hidden">
            {STEPS.map((name, index) => {
                const done = index < current || name === ticked;
                const on = index === current;
                return (
                    <li className="flex items-center gap-2" key={name}>
                        {index === 0 ? null : <span aria-hidden className="bg-border h-px w-5.5" />}
                        <span
                            aria-current={on ? "step" : undefined}
                            className={`text-app-label flex items-center gap-1.75 font-medium whitespace-nowrap ${on ? "text-foreground" : "text-muted-foreground"}`}
                        >
                            <span className={`${STEP_CHIP} ${chipTone(on, done)} ${on ? "app-tint-flash" : ""}`}>
                                {done ? <Glyph icon={Tick02Icon} size={12} strokeWidth={2} /> : index + 1}
                            </span>
                            {steps[name]}
                        </span>
                    </li>
                );
            })}
        </ol>
    );
}

export function ImportBar({
    back,
    children,
    step,
    tabs,
    ticked,
    title,
}: {
    back?: ReactNode;
    children?: ReactNode;
    step?: Step;
    /** Sits beside the title, before the actions. */
    tabs?: ReactNode;
    /** A step already passed that the stepper should tick, such as match for a PDF. */
    ticked?: Step;
    title?: ReactNode;
}) {
    const copy = useIntlayer("dashboard-import");
    return (
        <div>
            <div className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 py-3">
                {back}
                <h1 className="text-app-heading leading-6 font-semibold">{title ?? copy.title}</h1>
                {step ? <Stepper step={step} ticked={ticked} /> : null}
                {tabs}
                <div className="ml-auto flex items-center gap-2">{children}</div>
            </div>
            <StatusBars />
        </div>
    );
}

/** The 320px rail's one line, kept under the bar: what is being read and how it stands. */
export function ContextStrip({
    children,
    leading,
    trailing,
}: {
    children: ReactNode;
    leading?: ReactNode;
    trailing?: ReactNode;
}) {
    return (
        <div className="text-app-label flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-b py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                {leading}
                <div className="min-w-0 flex-1">{children}</div>
            </div>
            {trailing ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2 pb-0.5 max-sm:w-full sm:ms-auto sm:pb-0">
                    {trailing}
                </div>
            ) : null}
        </div>
    );
}

/** The phone's stand-in for the Stepper. */
export function StepLine({ className = "", step }: { className?: string; step: Step }) {
    const { flow, steps } = useIntlayer("dashboard-import");
    return (
        <span className={`text-app-caption text-muted-foreground sm:hidden ${className}`}>
            {flow.step({ n: STEPS.indexOf(step) + 1, step: steps[step].value })}
        </span>
    );
}

export function ImportPage({ children }: { children: ReactNode }) {
    return <main className="@container flex min-h-full min-w-0 flex-col px-4 pb-5 sm:px-6">{children}</main>;
}

export function Card({
    action,
    children,
    className = "",
    footer,
    head,
    title,
}: {
    action?: ReactNode;
    children?: ReactNode;
    className?: string;
    footer?: ReactNode;
    /** Replaces the title row, for tabs that sit where the title would. */
    head?: ReactNode;
    title?: ReactNode;
}) {
    return (
        <Frame className={`min-w-0 ${className}`} variant="plain">
            {head || title || action ? (
                <Frame.Header className={head ? "min-h-10 py-0 ps-0" : ""}>
                    {head ?? (
                        <Frame.Title as="h2" className={action ? "row-span-2 self-center" : ""}>
                            {title}
                        </Frame.Title>
                    )}
                    {action ? <Frame.Action className="justify-self-end">{action}</Frame.Action> : null}
                </Frame.Header>
            ) : null}
            {children ? <Frame.Panel className="relative flex flex-1 flex-col">{children}</Frame.Panel> : null}
            {footer ? (
                <Frame.Footer className="text-app-label! flex flex-wrap items-center justify-between gap-2">
                    {footer}
                </Frame.Footer>
            ) : null}
        </Frame>
    );
}

export const SOURCE_ICON: Record<ImportSource, IconSvgElement> = {
    bluecoins: DatabaseBackupIcon,
    csv: Note01Icon,
    moneyManager: Wallet01Icon,
    moneyPro: Pdf01Icon,
    notion: Notion01Icon,
    pdf: Pdf01Icon,
    tuCaja: PackageIcon,
};

const SOURCE_LOGO: Partial<Record<ImportSource, [string, string]>> = {
    bluecoins: [bluecoinsLogo, bluecoinsLogoLarge],
    moneyManager: [moneyManagerLogo, moneyManagerLogoLarge],
    moneyPro: [moneyProLogo, moneyProLogoLarge],
    notion: [notionLogo, notionLogoLarge],
    tuCaja: [tuCajaLogo, tuCajaLogoLarge],
};

const TILE = {
    lg: "size-12 rounded-app-md",
    md: "size-10 rounded-app-md",
    sm: "size-6 rounded-app-xs",
} as const;

const GLYPH = { lg: 22, md: 18, sm: 13 } as const;
const PIXEL = { lg: 48, md: 40, sm: 24 } as const;

export function SourceTile({ size = "md", source }: { size?: keyof typeof TILE; source: ImportSource }) {
    const logo = SOURCE_LOGO[source];
    if (logo) {
        return (
            <img
                alt=""
                className={`${TILE[size]} flex-none object-cover`}
                height={PIXEL[size]}
                loading="lazy"
                sizes={`${PIXEL[size]}px`}
                src={logo[0]}
                srcSet={`${logo[0]} 72w, ${logo[1]} 144w`}
                width={PIXEL[size]}
            />
        );
    }
    return (
        <span
            className={`bg-app-fill flex flex-none items-center justify-center ${TILE[size]} ${source === "pdf" ? "text-primary" : "text-muted-foreground"}`}
        >
            <Glyph icon={SOURCE_ICON[source]} size={GLYPH[size]} />
        </span>
    );
}

export const NOTE = "text-muted-foreground px-4 py-3 text-app-label leading-5";

const BANNER = {
    bad: "text-app-warn",
    ok: "text-app-income",
    warn: "text-app-warn",
} as const;

export function Banner({
    action,
    children,
    title,
    tone,
}: {
    action?: ReactNode;
    children?: ReactNode;
    title: ReactNode;
    tone: "bad" | "ok" | "warn";
}) {
    return (
        <output
            className={`text-app-label mx-4 my-3 flex gap-2.5 border-b py-2.5 leading-4.5 ${action ? "items-center" : "items-start"}`}
        >
            <Glyph
                className={`${action ? "flex-none" : "mt-px flex-none"} ${BANNER[tone]}`}
                icon={tone === "ok" ? CheckmarkCircle02Icon : AlertCircleIcon}
                size={17}
            />
            <div className="min-w-0 flex-1">
                <b className="font-medium">{title}</b> {children ? <span>{children}</span> : null}
            </div>
            {action}
        </output>
    );
}

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

/** Counts enter and leave, since dragging across a child fires a leave on the parent. */
export function useFileDrop(onFile: (file: File) => void) {
    const depth = useRef(0);
    const [over, setOver] = useState(false);
    return {
        over,
        props: {
            onDragEnter: (event: DragEvent) => {
                if (hasFiles(event)) {
                    event.preventDefault();
                    depth.current += 1;
                    setOver(true);
                }
            },
            onDragLeave: () => {
                depth.current = Math.max(0, depth.current - 1);
                if (depth.current === 0) {
                    setOver(false);
                }
            },
            onDragOver: (event: DragEvent) => {
                if (hasFiles(event)) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                }
            },
            onDrop: (event: DragEvent) => {
                event.preventDefault();
                depth.current = 0;
                setOver(false);
                const [file] = event.dataTransfer.files;
                if (file) {
                    onFile(file);
                }
            },
        },
    };
}

export function FilePicker({
    accept,
    children,
    onFile,
}: {
    accept: string;
    children: (open: () => void) => ReactNode;
    onFile: (file: File) => void;
}) {
    const [input, setInput] = useState<HTMLInputElement | null>(null);
    return (
        <>
            {children(() => input?.click())}
            <input
                accept={accept}
                className="hidden"
                onChange={(event) => {
                    const [file] = event.target.files ?? [];
                    event.target.value = "";
                    if (file) {
                        onFile(file);
                    }
                }}
                ref={setInput}
                type="file"
            />
        </>
    );
}

export function DropTile({
    bad = false,
    icon = Upload04Icon,
    over = false,
}: {
    bad?: boolean;
    icon?: IconSvgElement;
    over?: boolean;
}) {
    let tone = "bg-app-fill text-muted-foreground";
    let shown = icon;
    if (over) {
        tone = "bg-primary/18 text-primary";
        shown = Download04Icon;
    } else if (bad) {
        tone = "bg-app-fill text-app-warn";
        shown = File01Icon;
    }
    return (
        <span className={`rounded-app-lg mb-3 flex size-11 items-center justify-center ${tone}`}>
            <Glyph icon={shown} size={20} />
        </span>
    );
}

export const DROPZONE =
    "flex flex-col items-center justify-center rounded-app-lg border border-dashed border-app-strong px-4 text-center transition-colors";

const KILO = 1024;

export function fileSize(bytes: number) {
    return bytes < KILO * KILO
        ? `${bytes === 0 ? 0 : Math.max(1, Math.round(bytes / KILO))} KB`
        : `${(bytes / KILO / KILO).toFixed(1)} MB`;
}
