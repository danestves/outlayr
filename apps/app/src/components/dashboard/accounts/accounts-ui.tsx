import { Frame } from "panelui-web/frame";
import { Table } from "panelui-web/table";
import type { ReactNode } from "react";

export const MUTED = "var(--color-app-muted)";
export const INCOME = "var(--color-app-income)";
export const SPEND = "var(--color-app-spend)";
export const PERCENT = 100;
export const ROW = "text-app-label flex h-11 items-center gap-2.5 border-b font-medium last:border-0";
export const ICON_TILE =
    "bg-app-fill text-muted-foreground rounded-app-sm flex size-6.5 shrink-0 items-center justify-center";

const RATE_DECIMALS = 4;
const BIG_RATE = 100;

export const rateText = (rate: number) => rate.toFixed(rate >= BIG_RATE ? 2 : RATE_DECIMALS);

/** A tray with its count beside the title and a quiet figure, the action or both at the end. */
export function Card({
    action,
    aside,
    children,
    className = "",
    count,
    panelClassName = "",
    stackAction = false,
    title,
}: {
    action?: ReactNode;
    aside?: ReactNode;
    children?: ReactNode;
    className?: string;
    count?: number;
    panelClassName?: string;
    stackAction?: boolean;
    title: ReactNode;
}) {
    return (
        <Frame className={`min-w-0 ${className}`}>
            <Frame.Header
                className={`has-data-[slot=frame-action]:grid-cols-[auto_minmax(0,1fr)] sm:[&>[data-slot=frame-title]]:row-span-2 ${stackAction ? "max-sm:grid-cols-[minmax(0,1fr)]!" : ""}`}
            >
                <Frame.Title as="h2" className="flex items-center whitespace-nowrap">
                    {title}
                    {count === undefined ? null : (
                        <span className="text-app-label ms-3 font-mono font-normal tabular-nums">{count}</span>
                    )}
                </Frame.Title>
                {aside || action ? (
                    <Frame.Action
                        className={`min-w-0 justify-self-end ${stackAction ? "max-sm:col-start-1 max-sm:row-start-2 max-sm:mt-2 max-sm:justify-self-start" : ""}`}
                    >
                        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:justify-end">
                            {aside ? (
                                <span className="text-app-label min-w-0 truncate font-mono tabular-nums">{aside}</span>
                            ) : null}
                            {action}
                        </span>
                    </Frame.Action>
                ) : null}
            </Frame.Header>
            {children ? <Frame.Panel className={`relative flex-1 ${panelClassName}`}>{children}</Frame.Panel> : null}
        </Frame>
    );
}

/** `numbers` counts the right-aligned figure columns that sit before the trailing column. */
const PHONE_HIDDEN = {
    2: "max-sm:[&_tr>*:nth-child(2)]:hidden",
    3: "max-sm:[&_tr>*:nth-child(3)]:hidden",
    4: "max-sm:[&_tr>*:nth-child(4)]:hidden",
    5: "max-sm:[&_tr>*:nth-child(5)]:hidden",
    6: "max-sm:[&_tr>*:nth-child(6)]:hidden",
    7: "max-sm:[&_tr>*:nth-child(7)]:hidden",
} as const;

export function DataTable({
    children,
    density = "compact",
    head,
    numbers = 1,
    phoneHidden,
}: {
    children: ReactNode;
    density?: "comfortable" | "compact";
    head: readonly ReactNode[];
    numbers?: number;
    /** 1-based columns dropped on a phone, so the table never scrolls sideways there. */
    phoneHidden?: readonly (keyof typeof PHONE_HIDDEN)[];
}) {
    return (
        <Table
            className={phoneHidden?.map((column) => PHONE_HIDDEN[column]).join(" ") ?? ""}
            containerClassName="overflow-x-auto"
            density={density}
            framed
        >
            <Table.Header>
                <Table.Row className="border-b-0">
                    {head.map((cell, index) => (
                        <Table.Head
                            align={index >= head.length - 1 - numbers && index < head.length - 1 ? "end" : "start"}
                            className="last:text-end"
                            key={index}
                        >
                            {cell}
                        </Table.Head>
                    ))}
                </Table.Row>
            </Table.Header>
            <Table.Body>{children}</Table.Body>
        </Table>
    );
}

/** `figure` is a right-aligned amount. */
export function Cell({
    children,
    className = "",
    figure = false,
}: {
    children?: ReactNode;
    className?: string;
    figure?: boolean;
}) {
    return (
        <Table.Cell
            align={figure ? "end" : "start"}
            className={`whitespace-nowrap last:text-end ${figure ? "font-mono text-sm font-medium tabular-nums" : ""} ${className}`}
        >
            {children}
        </Table.Cell>
    );
}
