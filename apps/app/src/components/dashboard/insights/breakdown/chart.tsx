import { useBox } from "@outlayr/shared/use-box";

import { trailingWidthOf } from "../heat";
import type { HeatLayout } from "../heat";
import { FIGURE } from "../parts";

const UNMEASURED = { height: 0, width: 1024 };
const HEIGHT = 200;
const TOP = 26;
const BAR_SHARE = 0.46;
const SEGMENT_MIN = 1;
const SEGMENT_RADIUS = 2;
const DIM = 0.55;

export interface SpanSeries {
    color: string | null;
    id: string;
    name: string;
    values: readonly (number | null)[];
}

interface SpanChartProps {
    /** The span the columns end on, used as the legend's heading. */
    legend: string;
    format: (value: number) => string;
    label: string;
    layout: HeatLayout;
    /** The series as the table names them, each with a value in every column. */
    rows: readonly SpanSeries[];
    /** The index of the column being looked at, lit over the ones before it. */
    selected: number;
}

interface Stack {
    color: string;
    from: number;
    id: string;
    to: number;
}

const sumOf = (row: SpanSeries, index: number, sign: 1 | -1) => {
    const value = row.values[index] ?? 0;
    return sign > 0 ? Math.max(value, 0) : Math.min(value, 0);
};

function stacksOf(rows: readonly SpanSeries[], index: number): Stack[] {
    let up = 0;
    let down = 0;
    return rows.flatMap((row) => {
        const value = row.values[index] ?? 0;
        if (value === 0) {
            return [];
        }
        const from = value > 0 ? up : down;
        const to = from + value;
        if (value > 0) {
            up = to;
        } else {
            down = to;
        }
        return [{ color: row.color || "var(--color-app-strong)", from, id: row.id, to }];
    });
}

/** Columns of the dimension's groups across the last spans, the selected column lit over the rest. */
export function SpanChart({ format, label, layout, legend, rows, selected }: SpanChartProps) {
    const [ref, { width }] = useBox(UNMEASURED);
    const columns = rows[0]?.values.length ?? 0;
    const left = layout.first;
    const plot = Math.max(width - left - trailingWidthOf(layout), 0);
    const slot = columns === 0 ? 0 : plot / columns;
    const bar = slot * BAR_SHARE;
    const peakUp = Math.max(
        ...Array.from({ length: columns }, (_, index) => rows.reduce((all, row) => all + sumOf(row, index, 1), 0)),
        0
    );
    const peakDown = Math.max(
        ...Array.from({ length: columns }, (_, index) => rows.reduce((all, row) => all - sumOf(row, index, -1), 0)),
        0
    );
    const reach = peakUp + peakDown;
    const unit = reach === 0 ? 0 : (HEIGHT - TOP) / reach;
    const zero = TOP + peakUp * unit;
    const yOf = (value: number) => zero - value * unit;
    const legendRows = rows.filter((row) => (row.values[selected] ?? 0) !== 0);
    return (
        <div className="relative w-full" ref={ref} style={{ height: HEIGHT }}>
            {width > 0 ? (
                <svg aria-label={label} className="block" role="img" width={width} height={HEIGHT}>
                    <rect
                        fill="var(--color-app-hover)"
                        height={HEIGHT - TOP}
                        rx={6}
                        width={slot}
                        x={left + selected * slot}
                        y={TOP}
                    />
                    {peakDown > 0 ? (
                        <path d={`M${left} ${zero}H${left + plot}`} stroke="var(--color-border)" strokeWidth={1} />
                    ) : null}
                    {Array.from({ length: columns }, (_, index) => {
                        const x = left + index * slot + (slot - bar) / 2;
                        const total = rows.reduce((all, row) => all + (row.values[index] ?? 0), 0);
                        const stacks = stacksOf(rows, index);
                        return (
                            <g key={index}>
                                {stacks.map((stack) => {
                                    const top = yOf(Math.max(stack.from, stack.to));
                                    const bottom = yOf(Math.min(stack.from, stack.to));
                                    return (
                                        <rect
                                            fill={stack.color}
                                            fillOpacity={index === selected ? 1 : DIM}
                                            height={Math.max(bottom - top - 1, SEGMENT_MIN)}
                                            key={stack.id}
                                            rx={SEGMENT_RADIUS}
                                            width={bar}
                                            x={x}
                                            y={top}
                                        />
                                    );
                                })}
                                {total === 0 ? null : (
                                    <text
                                        className={`${FIGURE} text-app-caption`}
                                        fill={
                                            index === selected
                                                ? "var(--color-foreground)"
                                                : "var(--color-muted-foreground)"
                                        }
                                        style={{ textAnchor: "middle" }}
                                        x={x + bar / 2}
                                        y={yOf(total) - 8}
                                    >
                                        {format(total)}
                                    </text>
                                )}
                            </g>
                        );
                    })}
                </svg>
            ) : null}
            <div
                className="absolute inset-y-0 right-0 flex flex-col justify-center gap-0.5 overflow-hidden"
                style={{ width: trailingWidthOf(layout) }}
            >
                <span className="text-muted-foreground text-app-caption mb-1 truncate">{legend}</span>
                {legendRows.map((row) => (
                    <span className="text-app-caption flex min-w-0 items-center gap-1.5 leading-4" key={row.id}>
                        <span
                            aria-hidden
                            className="size-1.5 shrink-0 rounded-full"
                            style={{ background: row.color || "var(--color-app-strong)" }}
                        />
                        <span className="min-w-0 truncate">{row.name}</span>
                        <span className={`${FIGURE} ml-auto shrink-0`}>{format(row.values[selected] ?? 0)}</span>
                    </span>
                ))}
            </div>
        </div>
    );
}
