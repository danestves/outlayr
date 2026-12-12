import { useBox } from "@outlayr/shared/use-box";
import { useState } from "react";

import { FIGURE } from "../parts";
import { axisFor } from "./model";
import type { Weekly } from "./model";

const WEEK_HEIGHT = 360;
const WEEK_FOOT = 22;
const WEEK_GUTTER = 38;
const WEEK_TOP = 10;
const WEEK_BAR_SHARE = 0.5;
const WEEK_RADIUS = 4;
const WEEK_DIM = 0.55;
const WEEK_CAP_STEP = 20;
const WEEK_HEADROOM = 1.1;
const WEEKS_UNMEASURED = { height: 0, width: 766 };

interface TagWeeksProps {
    color: string;
    compact: (value: number) => string;
    label: string;
    rangeOf: (week: Weekly) => string;
    whole: (value: number) => string;
    weeks: readonly Weekly[];
}

/** One tag's weeks as bars; the biggest week is lit until another is hovered. */
export function TagWeeks({ color, compact, label, rangeOf, weeks, whole }: TagWeeksProps) {
    const [ref, { width }] = useBox(WEEKS_UNMEASURED);
    const [hovered, setHovered] = useState<number | null>(null);
    const values = weeks.map((week) => Math.abs(week.value));
    const top = Math.max(...values, 0);
    const axis = axisFor([top]);
    const cap = Math.max(Math.ceil((top * WEEK_HEADROOM) / WEEK_CAP_STEP) * WEEK_CAP_STEP, WEEK_CAP_STEP, axis.cap);
    const base = WEEK_HEIGHT - WEEK_FOOT;
    const yOf = (value: number) => base - (value / cap) * (base - WEEK_TOP);
    const lit = hovered ?? values.indexOf(top);
    const slot = (width - WEEK_GUTTER) / Math.max(weeks.length, 1);
    return (
        <div className="w-full" ref={ref} style={{ height: WEEK_HEIGHT }}>
            {width > 0 ? (
                <svg aria-label={label} className="block" height={WEEK_HEIGHT} role="img" width={width}>
                    {axis.ticks.map((tick) => (
                        <g key={tick}>
                            <path d={`M${WEEK_GUTTER} ${yOf(tick)}H${width}`} stroke="var(--color-border)" />
                            <text
                                className={`${FIGURE} text-app-micro`}
                                fill="var(--color-muted-foreground)"
                                x={0}
                                y={yOf(tick) + 4}
                            >
                                {tick === 0 ? "0" : compact(tick)}
                            </text>
                        </g>
                    ))}
                    {weeks.map((week, index) => {
                        const bar = slot * WEEK_BAR_SHARE;
                        const x = WEEK_GUTTER + index * slot + (slot - bar) / 2;
                        const y = yOf(values[index] ?? 0);
                        return (
                            <g
                                key={week.label.from}
                                onPointerEnter={() => setHovered(index)}
                                onPointerLeave={() => setHovered(null)}
                            >
                                <rect
                                    fill={color}
                                    fillOpacity={index === lit ? 1 : WEEK_DIM}
                                    height={Math.max(base - y, 2)}
                                    rx={WEEK_RADIUS}
                                    width={bar}
                                    x={x}
                                    y={y}
                                />
                                <text
                                    className={`${FIGURE} text-app-caption`}
                                    fill="var(--color-foreground)"
                                    style={{ textAnchor: "middle" }}
                                    x={x + bar / 2}
                                    y={y - 6}
                                >
                                    {whole(week.value)}
                                </text>
                                <text
                                    className={`${FIGURE} text-app-micro`}
                                    fill="var(--color-muted-foreground)"
                                    style={{ textAnchor: "middle" }}
                                    x={x + bar / 2}
                                    y={WEEK_HEIGHT - 4}
                                >
                                    {rangeOf(week)}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            ) : null}
        </div>
    );
}
