import { useBox } from "@outlayr/shared/use-box";
import { useState } from "react";

import type { ChartData } from "@/lib/report/chart";

const HEIGHT = 330;
const SMALL_HEIGHT = 240;
const SMALL_WIDTH = 480;
const BASE = 22;
const LEFT = 30;
const TOP = 8;
const LABEL_CLEARANCE = 22;
const BAR_SHARE = 0.66;
const SEGMENT_GAP = 1;
const CORNER = 3;
const MIN_TOTAL_SLOT = 64;
const SMALL_TOTAL_SLOT = 52;
const MIN_LABEL_SLOT = 40;
const UNMEASURED = { height: 0, width: 872 };
const FIGURE = "dash-figure";

/** Stacked columns when the measure adds up across rows; a single column per period when it cannot. */
export function Chart({ chart }: { chart: ChartData }) {
    const [holder, { width }] = useBox(UNMEASURED);
    const [hovered, setHovered] = useState<number | null>(null);
    const { columns, floor, highest } = chart;
    const small = width < SMALL_WIDTH;
    const height = small ? SMALL_HEIGHT : HEIGHT;
    const plot = height - BASE - TOP;
    const tight = (highest / chart.snug.top) * plot > plot - LABEL_CLEARANCE + TOP;
    const { ticks, top } = tight ? chart.roomy : chart.snug;
    const y = (value: number) => height - BASE - ((value - floor) / (top - floor || 1)) * plot;
    const slot = (width - LEFT) / Math.max(columns.length, 1);
    const bar = slot * BAR_SHARE;
    const labelEvery = Math.max(1, Math.ceil(MIN_LABEL_SLOT / slot));
    const hover = hovered === null ? null : columns[hovered];
    return (
        <div className="relative" ref={holder}>
            <svg aria-label={chart.label} className="block" height={height} role="img" width={width}>
                {ticks.map(({ text, value }) => (
                    <g key={value}>
                        <path className="stroke-border" d={`M${LEFT} ${y(value)}H${width}`} />
                        <text
                            className={`${FIGURE} fill-muted-foreground`}
                            style={{ fontSize: 11 }}
                            x={0}
                            y={y(value) + 4}
                        >
                            {text}
                        </text>
                    </g>
                ))}
                {columns.map(({ key, name, peak, segments, text, total }, index) => {
                    const x = LEFT + index * slot + (slot - bar) / 2;
                    const last = index === columns.length - 1;
                    let carried = 0;
                    return (
                        <g key={key} opacity={hovered === null || hovered === index ? 1 : 0.55}>
                            {segments ? (
                                segments.map(({ color, id, value }) => {
                                    const start = carried;
                                    carried += value;
                                    return value <= 0 ? null : (
                                        <rect
                                            fill={color}
                                            height={Math.max(y(start) - y(carried) - SEGMENT_GAP * 2, 1)}
                                            key={id}
                                            rx={CORNER}
                                            width={bar}
                                            x={x}
                                            y={y(carried) + SEGMENT_GAP}
                                        />
                                    );
                                })
                            ) : (
                                <rect
                                    fill="var(--color-app-tint)"
                                    height={Math.max(Math.abs(y(total) - y(0)), 1)}
                                    rx={CORNER}
                                    width={bar}
                                    x={x}
                                    y={Math.min(y(total), y(0))}
                                />
                            )}
                            {slot >= (small ? SMALL_TOTAL_SLOT : MIN_TOTAL_SLOT) ? (
                                <text
                                    className={`${FIGURE} fill-foreground`}
                                    style={{ fontSize: small ? 10.5 : 12, textAnchor: "middle" }}
                                    x={x + bar / 2}
                                    y={Math.min(y(peak), y(0)) - 6}
                                >
                                    {text}
                                </text>
                            ) : null}
                            {index % labelEvery === 0 || last ? (
                                <text
                                    className={`${FIGURE} ${last ? "fill-foreground" : "fill-muted-foreground"}`}
                                    style={{ fontSize: 12, textAnchor: "middle" }}
                                    x={x + bar / 2}
                                    y={height - 4}
                                >
                                    {name}
                                </text>
                            ) : null}
                            <rect
                                fill="transparent"
                                height={height - BASE}
                                onPointerEnter={() => setHovered(index)}
                                onPointerLeave={() => setHovered(null)}
                                width={slot}
                                x={LEFT + index * slot}
                                y={0}
                            />
                        </g>
                    );
                })}
            </svg>
            {hover && hovered !== null ? (
                <div
                    className="bg-popover text-popover-foreground border-border pointer-events-none absolute top-2 z-10 w-max min-w-40 rounded-lg border p-2.5 text-xs shadow-lg"
                    style={{
                        left: Math.min(Math.max(LEFT + hovered * slot + slot / 2, 90), Math.max(width - 90, 90)),
                        transform: "translateX(-50%)",
                    }}
                >
                    <div className="text-muted-foreground mb-1">{hover.name}</div>
                    {hover.segments
                        ?.filter(({ value }) => value > 0)
                        .map(({ color, id, name, text }) => (
                            <div className="flex items-center gap-2 py-0.5" key={id}>
                                <span
                                    aria-hidden
                                    className="size-2.5 shrink-0 rounded-[3px]"
                                    style={{ background: color }}
                                />
                                <span className="min-w-0 flex-1 truncate">{name}</span>
                                <span className="dash-figure">{text}</span>
                            </div>
                        ))}
                    <div className="border-border mt-1 flex justify-between gap-4 border-t pt-1 font-medium">
                        <span>{chart.totalLabel}</span>
                        <span className="dash-figure">{hover.text}</span>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
