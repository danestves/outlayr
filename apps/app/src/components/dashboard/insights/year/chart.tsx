import { useBox } from "@outlayr/shared/use-box";

import { trailingWidthOf } from "../heat";
import type { HeatLayout } from "../heat";
import type { YearMonth } from "./model";

const UNMEASURED = { height: 0, width: 1024 };
const HEIGHT = 224;
const TOP = 14;
const TICKS = 3;
const GAP_SHARE = 0.62;
const BAR_SHARE = 0.26;
const DIM = 0.5;
const LINE = 2;
const DOT = 4;
const NICE = [1, 1.5, 2, 3, 5, 10] as const;

/** The smallest 1, 2 or 5 times a power of ten that three steps of it cover the tallest bar with some air. */
function stepFor(peak: number) {
    const raw = Math.max(peak * 1.1, 1) / TICKS;
    const power = 10 ** Math.floor(Math.log10(raw));
    const unit = NICE.find((each) => each * power >= raw) ?? NICE.at(-1) ?? 1;
    return unit * power;
}

interface Props {
    compact: (value: number) => string;
    label: string;
    layout: HeatLayout;
    months: readonly YearMonth[];
    /** The colour the net line carries, so it matches the net row under the table. */
    netColor: string;
    selected: number;
}

/** Spent and income side by side, one month at a time, with the net drawn across their middles. */
export function MonthChart({ compact, label, layout, months, netColor, selected }: Props) {
    const [ref, { width }] = useBox(UNMEASURED);
    const left = layout.first;
    const plot = Math.max(width - left - trailingWidthOf(layout), 0);
    const slot = months.length === 0 ? 0 : plot / months.length;
    const bar = Math.min(slot * GAP_SHARE * BAR_SHARE, 18);
    // A refund-only month spends below zero and nets above it, so the bounds take every series and both signs.
    const drawn = months.flatMap((month) => (month.active ? [month.spent, month.income, month.net] : []));
    const high = Math.max(0, ...drawn);
    const low = Math.min(0, ...drawn);
    const step = stepFor(high - low);
    const ceiling = Math.ceil(high / step) * step;
    const lowest = Math.floor(low / step) * step;
    const span = ceiling - lowest || step;
    const floor = HEIGHT - DOT;
    const yOf = (value: number) => floor - ((value - lowest) / span) * (floor - TOP);
    const zero = yOf(0);
    const ticks = Array.from({ length: Math.round(span / step) + 1 }, (_, index) => lowest + index * step);
    const points = months.flatMap((month, index) =>
        month.active ? [`${left + index * slot + slot / 2} ${yOf(month.net)}`] : []
    );
    return (
        <div className="relative w-full" ref={ref} style={{ height: HEIGHT }}>
            {width > 0 ? (
                <>
                    <svg
                        aria-label={label}
                        className="absolute top-0 left-0 block"
                        height={HEIGHT}
                        role="img"
                        width={width}
                    >
                        <rect
                            fill="var(--color-app-hover)"
                            height={HEIGHT - TOP}
                            rx={6}
                            width={slot}
                            x={left + selected * slot}
                            y={TOP}
                        />
                        {ticks.map((value) => (
                            <g key={value}>
                                <path
                                    d={`M${left} ${yOf(value)}H${left + plot}`}
                                    stroke="var(--color-border)"
                                    strokeWidth={1}
                                />
                            </g>
                        ))}
                        {months.map((month, index) => {
                            if (!month.active) {
                                return null;
                            }
                            const centre = left + index * slot + slot / 2;
                            const spentX = centre - bar - 1;
                            const incomeX = centre + 1;
                            const lit = index === selected;
                            return (
                                <g key={month.key}>
                                    <rect
                                        fill="var(--color-app-strong)"
                                        fillOpacity={lit ? 1 : DIM}
                                        height={Math.max(Math.abs(zero - yOf(month.spent)), 1)}
                                        rx={3}
                                        width={bar}
                                        x={spentX}
                                        y={Math.min(zero, yOf(month.spent))}
                                    />
                                    <rect
                                        fill="var(--color-app-income)"
                                        fillOpacity={lit ? 1 : DIM}
                                        height={Math.max(Math.abs(zero - yOf(month.income)), 1)}
                                        rx={3}
                                        width={bar}
                                        x={incomeX}
                                        y={Math.min(zero, yOf(month.income))}
                                    />
                                </g>
                            );
                        })}
                        {points.length === 1 ? (
                            <circle cx={points[0]?.split(" ")[0]} cy={points[0]?.split(" ")[1]} fill={netColor} r={3} />
                        ) : null}
                        {points.length > 1 ? (
                            <path
                                d={`M${points.join("L")}`}
                                fill="none"
                                stroke={netColor}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={LINE}
                            />
                        ) : null}
                    </svg>
                    {/*
                        The table pins its category column, so the chart pins the same strip of gutter,
                        keeping its bars over the month columns.
                    */}
                    <div
                        aria-hidden
                        className="bg-background sticky left-0 z-10"
                        style={{ width: left, height: HEIGHT }}
                    >
                        {ticks.map((value) => (
                            <span
                                className="dash-figure text-muted-foreground text-app-micro absolute right-2.5"
                                key={value}
                                style={{ top: yOf(value) - 8 }}
                            >
                                {value === 0 ? "0" : compact(value)}
                            </span>
                        ))}
                    </div>
                </>
            ) : null}
        </div>
    );
}
