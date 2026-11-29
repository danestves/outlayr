import { trailingWidthOf } from "../heat";
import type { HeatLayout } from "../heat";
import { useBox } from "../use-box";
import type { YearMonth } from "./model";

const UNMEASURED = { height: 0, width: 1024 };
const HEIGHT = 224;
const TOP = 14;
const TICKS = 3;
const GAP_SHARE = 0.62;
const BAR_SHARE = 0.26;
const DIM = 0.5;
const LINE = 2;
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
    const peak = months.reduce(
        (top, month) => Math.max(top, month.active ? month.spent : 0, month.active ? month.income : 0),
        0
    );
    const step = stepFor(peak);
    const ceiling = step * TICKS;
    const lowest = Math.min(0, ...months.filter((month) => month.active).map((month) => month.net));
    const floor = HEIGHT;
    const yOf = (value: number) => floor - ((value - lowest) / (ceiling - lowest)) * (floor - TOP);
    const zero = yOf(0);
    const points = months.flatMap((month, index) =>
        month.active ? [`${left + index * slot + slot / 2} ${yOf(month.net)}`] : []
    );
    return (
        <div className="relative w-full" ref={ref} style={{ height: HEIGHT }}>
            {width > 0 ? (
                <svg aria-label={label} className="block" height={HEIGHT} role="img" width={width}>
                    <rect
                        fill="var(--color-app-hover)"
                        height={HEIGHT - TOP}
                        rx={6}
                        width={slot}
                        x={left + selected * slot}
                        y={TOP}
                    />
                    {Array.from({ length: TICKS + 1 }, (_, index) => index).map((index) => {
                        const value = index * step;
                        return (
                            <g key={value}>
                                <path
                                    d={`M${left} ${yOf(value)}H${left + plot}`}
                                    stroke="var(--color-border)"
                                    strokeWidth={1}
                                />
                                <text
                                    className="dash-figure fill-muted-foreground text-app-micro"
                                    style={{ textAnchor: "end" }}
                                    x={left - 10}
                                    y={yOf(value) + 4}
                                >
                                    {value === 0 ? "0" : compact(value)}
                                </text>
                            </g>
                        );
                    })}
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
            ) : null}
        </div>
    );
}
