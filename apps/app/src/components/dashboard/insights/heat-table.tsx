import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { heatColumnWidth, heatRangeOf, heatTint, NEUTRAL_TINT } from "./heat";
import type { HeatLayout } from "./heat";
import { FIGURE } from "./parts";

const HEAD = "text-muted-foreground h-9 px-2 text-app-caption font-medium";
// The first column stays put while the spans scroll under it, so it needs a fill nothing shows through.
const PINNED = "sticky left-0 z-10 bg-background";
const CELL = "h-11 px-2 align-middle";
const NUM = `${FIGURE} text-right whitespace-nowrap`;
const LABEL =
    "focus-visible:ring-ring min-w-0 truncate rounded-sm text-left font-medium outline-none after:absolute after:inset-0 focus-visible:ring-2";
const PERCENT = 100;
const NO_ROWS: readonly HeatRow[] = [];

export interface HeatColumn {
    key: string;
    label: string;
    /** The span the screen is looking at, emphasised over the ones before it. */
    current?: boolean;
}

export interface HeatRow {
    /** The colour its cells are tinted with; a row without one is tinted neutral. */
    color: string | null;
    id: string;
    label: ReactNode;
    onOpen?: () => void;
    /** The cells' text colour, for a row whose sign means something. */
    tone?: (value: number) => string | undefined;
    /** Cells after the time columns, in the order of `trailingLabels`. */
    trailing?: readonly ReactNode[];
    /** Set false to leave a row untinted, such as a net row. */
    tinted?: boolean;
    values: readonly (number | null)[];
}

export interface HeatTableProps {
    /** The rows drawn after the total: a net row, for one. */
    after?: readonly HeatRow[];
    columns: readonly HeatColumn[];
    firstLabel: ReactNode;
    format: (value: number) => string;
    label: string;
    layout: HeatLayout;
    rows: readonly HeatRow[];
    /** Set false when the screen above the table already scrolls both of them together. */
    scroll?: boolean;
    tint: boolean;
    total: HeatRow;
    trailingLabels: readonly ReactNode[];
}

/** A share as a bar and a percent, the cell the share column holds. */
export function HeatShare({ color, share }: { color: string; share: number }) {
    const percent = Math.round(share * PERCENT);
    return (
        <span className="flex items-center gap-2">
            <span aria-hidden className="bg-muted block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full">
                <span className="block h-full rounded-full" style={{ background: color, width: `${percent}%` }} />
            </span>
            <span className={`${FIGURE} w-9 shrink-0 text-right`}>{percent}%</span>
        </span>
    );
}

interface RowProps {
    columns: readonly HeatColumn[];
    format: (value: number) => string;
    row: HeatRow;
    strong: boolean;
    tint: boolean;
}

function Swatch({ color }: { color: string | null }) {
    if (color === null) {
        return <span aria-hidden className="bg-app-strong size-2 shrink-0 rounded-full" />;
    }
    return <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: color }} />;
}

function Row({ columns, format, row, strong, tint }: RowProps) {
    const range = heatRangeOf(row.values);
    const color = row.color ?? NEUTRAL_TINT;
    const label = row.onOpen ? (
        <button className={cn(LABEL, strong && "font-semibold")} onClick={row.onOpen} type="button">
            {row.label}
        </button>
    ) : (
        <span className={cn("min-w-0 truncate", strong ? "font-semibold" : "font-medium")}>{row.label}</span>
    );
    return (
        <tr
            className={cn(
                "border-border border-t",
                strong && "font-semibold",
                row.onOpen && "hover:bg-app-hover group relative"
            )}
        >
            <td className={cn(CELL, PINNED, row.onOpen && "group-hover:bg-app-hover")}>
                <span className="flex min-w-0 items-center gap-2">
                    <Swatch color={row.color} />
                    {label}
                </span>
            </td>
            {columns.map((column, index) => {
                const value = row.values[index] ?? null;
                return (
                    <td
                        className={cn(
                            CELL,
                            NUM,
                            column.current && "font-semibold",
                            row.tone && value !== null ? row.tone(value) : undefined
                        )}
                        key={column.key}
                        style={tint && row.tinted !== false ? { background: heatTint(color, value, range) } : undefined}
                    >
                        {value === null ? null : format(value)}
                    </td>
                );
            })}
            {row.trailing?.map((cell, index) => (
                <td className={cn(CELL, "text-right")} key={`trailing-${index}`}>
                    {cell}
                </td>
            ))}
        </tr>
    );
}

/** Rows against time columns, each cell tinted by its value against its own row's range. */
export function HeatTable({
    after = NO_ROWS,
    columns,
    firstLabel,
    format,
    label,
    layout,
    rows,
    scroll = true,
    tint,
    total,
    trailingLabels,
}: HeatTableProps) {
    const widths: readonly (number | string)[] = [
        layout.first,
        ...columns.map(() => heatColumnWidth(layout, columns.length)),
        ...layout.trailing,
    ];
    const table = (
        <table
            aria-label={label}
            className="text-app-body w-full table-fixed border-collapse"
            style={{ minWidth: layout.minWidth }}
        >
            <colgroup>
                {widths.map((width, index) => (
                    <col key={index} style={{ width }} />
                ))}
            </colgroup>
            <thead>
                <tr>
                    <th className={cn(HEAD, PINNED, "text-left")} scope="col">
                        {firstLabel}
                    </th>
                    {columns.map((column) => (
                        <th
                            className={cn(HEAD, "text-right", column.current && "text-foreground font-semibold")}
                            key={column.key}
                            scope="col"
                        >
                            {column.label}
                        </th>
                    ))}
                    {trailingLabels.map((trailing, index) => (
                        <th className={cn(HEAD, "text-right")} key={`trailing-${index}`} scope="col">
                            {trailing}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody data-rows-enter="">
                {rows.map((row) => (
                    <Row columns={columns} format={format} key={row.id} row={row} strong={false} tint={tint} />
                ))}
                <Row columns={columns} format={format} row={total} strong tint={tint} />
                {after.map((row) => (
                    <Row columns={columns} format={format} key={row.id} row={row} strong={false} tint={tint} />
                ))}
            </tbody>
        </table>
    );
    return scroll ? <div className="overflow-x-auto">{table}</div> : table;
}
