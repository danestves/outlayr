import { Table } from "panelui-web/table";
import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Where one outline bar sits, so a list's faint rows line up with the table's real columns. */
export interface EmptyColumn {
    align?: "start" | "end";
    /** Width class for the outline bar, for example `w-24`. */
    bar?: string;
    /** Width and hide rules shared with the real column's head and cell. */
    className?: string;
    /** Draws the small circle a logo or avatar would fill. */
    lead?: boolean;
}

export interface EmptyContent {
    action?: ReactNode;
    body?: ReactNode;
    title: ReactNode;
}

export interface EmptyProps extends EmptyContent {
    /** Extra content under the title block, before the outlines. */
    children?: ReactNode;
    columns?: readonly EmptyColumn[];
    /** The real table's headings. Given, the empty draws the frame and its header too. */
    head?: readonly ReactNode[];
    kind?: "list" | "panel" | "dock";
    /** Enter motion for the message row, when it replaces a load rather than an empty list. */
    messageClassName?: string;
    /** Announces the message as a polite status, for a slot that failed to load. */
    messageLive?: boolean;
}

const BAR = "border-app-ghost block h-2 rounded-full border";
const LEAD = "border-app-ghost block size-6 shrink-0 rounded-full border";
const MESSAGE = "py-8";
const BAR_HEIGHTS = ["h-10", "h-16", "h-7", "h-20", "h-12", "h-24", "h-9", "h-14"] as const;
const DEFAULT_COLUMNS: readonly EmptyColumn[] = [
    { bar: "w-28", lead: true },
    { bar: "w-24" },
    { bar: "w-20" },
    { align: "end", bar: "w-20" },
];

const fadeOf = (index: number) => Math.max(0.25, 1 - index * 0.18);

// SAFETY: CSS custom properties are legal inline styles at runtime, though CSSProperties does not list them.
const rowStyle = (index: number): CSSProperties =>
    ({ "--app-empty-opacity": fadeOf(index), "--i": index }) as CSSProperties;

function OutlineCell({ column }: { column: EmptyColumn }) {
    return (
        <Table.Cell align={column.align} className={column.className}>
            <span aria-hidden className={cn("flex h-6 items-center gap-2", column.align === "end" && "justify-end")}>
                {column.lead ? <span className={LEAD} /> : null}
                <span className={cn(BAR, column.bar ?? "w-16", column.lead && "min-w-8 shrink")} />
            </span>
        </Table.Cell>
    );
}

function MessageRow({
    action,
    count,
    body,
    messageClassName,
    messageLive,
    title,
}: EmptyContent & { count: number; messageClassName?: string; messageLive?: boolean }) {
    return (
        <Table.Row className="border-b-0 hover:bg-transparent">
            <Table.Cell className={MESSAGE} colSpan={count}>
                {/* The cell spans a table that scrolls sideways on a phone, so the message pins to the screen. */}
                <div
                    className={cn(
                        "sticky start-0 flex max-w-[calc(100vw-4.5rem)] flex-wrap items-center justify-between gap-x-6 gap-y-4",
                        messageClassName
                    )}
                >
                    <div
                        aria-live={messageLive ? "polite" : undefined}
                        className="min-w-0"
                        role={messageLive ? "status" : undefined}
                    >
                        <p className="text-app-body text-foreground min-w-0 font-medium">{title}</p>
                        {body ? <p className="text-muted-foreground text-app-label mt-1 max-w-96">{body}</p> : null}
                    </div>
                    {action ? (
                        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{action}</div>
                    ) : null}
                </div>
            </Table.Cell>
        </Table.Row>
    );
}

function OutlineRows({ columns, count }: { columns: readonly EmptyColumn[]; count: number }) {
    // A function that returns no JSX of its own is not a component to the compiler, which skips it silently.
    return (
        <>
            {Array.from({ length: 4 }, (_, row) => (
                <Table.Row
                    aria-hidden
                    className="app-empty-row hover:bg-transparent"
                    key={row}
                    style={rowStyle(row + 1)}
                >
                    {Array.from({ length: count }, (_cell, cellIndex) => (
                        <OutlineCell column={columns[cellIndex] ?? {}} key={cellIndex} />
                    ))}
                </Table.Row>
            ))}
        </>
    );
}

function ListEmpty({ action, body, children, columns, head, messageClassName, messageLive, title }: EmptyProps) {
    const listColumns = columns && columns.length > 0 ? columns : DEFAULT_COLUMNS;
    const count = Math.max(listColumns.length, head?.length ?? 0);
    const rows = (
        <>
            <MessageRow
                action={action}
                body={body}
                count={count}
                messageClassName={messageClassName}
                messageLive={messageLive}
                title={title}
            />
            {children}
            <OutlineRows columns={listColumns} count={count} />
        </>
    );
    if (!head) {
        return rows;
    }
    return (
        <Table density="compact" framed>
            <Table.Header>
                <Table.Row className="border-0 hover:bg-transparent">
                    {Array.from({ length: count }, (_, index) => (
                        <Table.Head
                            align={listColumns[index]?.align}
                            className={listColumns[index]?.className}
                            key={index}
                        >
                            {head[index]}
                        </Table.Head>
                    ))}
                </Table.Row>
            </Table.Header>
            <Table.Body>{rows}</Table.Body>
        </Table>
    );
}

function PanelEmpty({ action, body, children, messageClassName, messageLive, title }: EmptyProps) {
    return (
        <div className="flex flex-1 flex-col gap-5 px-5 py-5">
            <div className={cn("flex flex-wrap items-start justify-between gap-x-6 gap-y-3", messageClassName)}>
                <div
                    aria-live={messageLive ? "polite" : undefined}
                    className="min-w-0"
                    role={messageLive ? "status" : undefined}
                >
                    <p className="text-app-body text-foreground font-medium">{title}</p>
                    {body ? <p className="text-muted-foreground text-app-label mt-1 max-w-96">{body}</p> : null}
                </div>
                {action ? <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{action}</div> : null}
            </div>
            {children}
            <div aria-hidden className="app-empty-bars border-border flex h-24 items-end gap-1.5 border-b pb-px">
                {BAR_HEIGHTS.map((height, index) => {
                    // SAFETY: `--i` is read by the stagger keyframes and is valid inline CSS.
                    const style = { "--i": index } as CSSProperties;
                    return (
                        <span
                            className={cn("border-app-ghost rounded-t-app-sm flex-1 border-x border-t", height)}
                            key={index}
                            style={style}
                        />
                    );
                })}
            </div>
        </div>
    );
}

function DockEmpty({ action, body, children, messageClassName, messageLive, title }: EmptyProps) {
    return (
        <div className="flex flex-col px-4 py-3">
            <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2", messageClassName)}>
                <div
                    aria-live={messageLive ? "polite" : undefined}
                    className="min-w-0"
                    role={messageLive ? "status" : undefined}
                >
                    <p className="text-app-body text-foreground font-medium">{title}</p>
                    {body ? <p className="text-muted-foreground text-app-label mt-1 max-w-96">{body}</p> : null}
                </div>
                {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
            </div>
            {children}
            <div aria-hidden className="mt-3 flex flex-col">
                {Array.from({ length: 3 }, (_, index) => (
                    <div
                        className="app-empty-row border-border flex items-center gap-3 border-t py-3"
                        key={index}
                        style={rowStyle(index)}
                    >
                        <span className="border-app-ghost rounded-app-sm size-7 shrink-0 border" />
                        <span className={cn(BAR, index === 1 ? "w-2/5" : "w-3/5")} />
                        <span className={cn(BAR, "ms-auto w-12")} />
                    </div>
                ))}
            </div>
        </div>
    );
}

/** Thin outlines of the slot, one title, one line and the screen's real action. */
export function Empty({ kind = "panel", ...props }: EmptyProps) {
    if (kind === "list") {
        return <ListEmpty {...props} />;
    }
    if (kind === "dock") {
        return <DockEmpty {...props} />;
    }
    return <PanelEmpty {...props} />;
}
