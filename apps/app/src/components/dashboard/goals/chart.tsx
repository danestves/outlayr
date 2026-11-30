import { Plot, usePlot, xOf, yOf } from "panelui-web/plot";
import type { PlotDatum } from "panelui-web/plot";
import { useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import { MUTED } from "@/components/dashboard/accounts/accounts-screen";
import { Y_LABEL, useMonthShort } from "@/components/dashboard/accounts/worth-chart";
import { useDateFormat, useMonthYear, useWholeMoney } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";

import type { GoalChart, GoalView } from "./model";
import { useGoalMoney } from "./parts";

export const GOAL_CHART_RATIO = 778 / 250;

const X_TICKS = 7;
const THOUSAND = 1000;
const TINT = "var(--color-app-tint)";
const INCOME = "var(--color-app-income)";

export function useAxisMoney() {
    const { ledger } = useDashboard();
    const { compact, whole } = useWholeMoney(ledger.currency);
    return (value: number) =>
        Math.abs(value) >= THOUSAND
            ? compact(value).replace(/(\.\d)?K$/u, (_, tenth) => `${tenth ?? ""}k`)
            : whole(value);
}

function TargetLabel({ target }: { target: number }) {
    const { domainMax, domainMin, plot } = usePlot();
    const axis = useAxisMoney();
    return (
        <span
            className={`${Y_LABEL} text-muted-foreground absolute -translate-x-full -translate-y-1/2 pe-2`}
            style={{ left: plot.left, top: yOf(target, plot, domainMin, domainMax) }}
        >
            {axis(target)}
        </span>
    );
}

function PointLabel({ index, value }: { index: number; value: number }) {
    const { data, domainMax, domainMin, plot } = usePlot();
    const format = useGoalMoney();
    const { ledger } = useDashboard();
    const x = xOf(index, data.length, plot);
    const y = yOf(value, plot, domainMin, domainMax);
    // Sits beside the point rather than over it, and below when near the top, so nearby labels keep their space.
    const nearEnd = x > plot.left + plot.width - 72;
    const nearTop = y < plot.top + 22;
    return (
        <span
            className={`dash-figure text-foreground text-app-caption absolute font-semibold whitespace-nowrap ${nearEnd ? "-translate-x-full" : ""} ${nearTop ? "" : "-translate-y-full"}`}
            style={{ left: nearEnd ? x - 6 : x + 6, top: nearTop ? y + 6 : y - 6 }}
        >
            {format(value, ledger.currency)}
        </span>
    );
}

function LegendMark({ dash, color }: { color: string; dash?: string }) {
    return (
        <svg aria-hidden className="flex-none" height="2" width="14">
            <line stroke={color} strokeDasharray={dash} strokeWidth="2" x1="0" x2="14" y1="1" y2="1" />
        </svg>
    );
}

export function GoalChartLegend({ projected }: { projected: string | null }) {
    const { chart } = useIntlayer("dashboard-goals");
    const monthYear = useMonthYear();
    const item = "text-muted-foreground text-app-label flex items-center gap-1.5 whitespace-nowrap";
    return (
        <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className={item}>
                <LegendMark color={TINT} />
                {chart.balance}
            </span>
            <span className={item}>
                <LegendMark color={MUTED} dash="4 3" />
                {chart.pace}
            </span>
            {projected ? (
                <span className={item}>
                    <LegendMark color={TINT} dash="1.5 2.5" />
                    {chart.projected({ month: monthYear(projected) })}
                </span>
            ) : null}
        </span>
    );
}

export function GoalChartPlot({ chart, ratio, view }: { chart: GoalChart; ratio: number; view: GoalView }) {
    const copy = useIntlayer("dashboard-goals").chart;
    const short = useMonthShort();
    const date = useDateFormat();
    const monthYear = useMonthYear();
    const format = useGoalMoney();
    const { ledger } = useDashboard();
    const axis = useAxisMoney();
    const { reached } = view.progress;
    const color = reached ? INCOME : TINT;
    const spoken = (_datum: PlotDatum, index: number) => {
        const point = chart.data[index];
        if (point === undefined) {
            return "";
        }
        const parts = [date.full(point.day)];
        if (point.balance !== null) {
            parts.push(`${copy.balance.value} ${format(point.balance, ledger.currency)}`);
        }
        if (point.pace !== null) {
            parts.push(`${copy.pace.value} ${format(point.pace, ledger.currency)}`);
        }
        if (point.projected !== null) {
            parts.push(
                `${copy.projected({ month: monthYear(point.day) }).value} ${format(point.projected, ledger.currency)}`
            );
        }
        return parts.join(", ");
    };
    const marked = useMemo(
        () =>
            chart.data.map((datum, index) => ({
                ...datum,
                mark: index === chart.todayIndex ? datum.balance : null,
            })),
        [chart]
    );
    const months = new Set(chart.data.map((datum) => String(datum.day).slice(0, 7))).size;
    const values = chart.data.flatMap((datum) => [datum.balance, datum.pace, datum.projected]);
    const known = values.filter((value): value is number => value !== null);
    const floor = reached ? Math.floor(Math.min(view.target, ...known) / THOUSAND) * THOUSAND : 0;
    const top = Math.max(view.target, ...known);
    return (
        <Plot
            aspectRatio={ratio}
            curve="linear"
            data={marked}
            label={(reached ? copy.reachedTitle : copy.title).value}
            labelForDatum={spoken}
            xDataKey="day"
            yDomain={[floor, top]}
        >
            <Plot.Rule color="var(--color-border)" y={view.target} />
            {reached ? null : <Plot.Line color={MUTED} dashArray="4 3" dataKey="pace" strokeWidth={1.25} />}
            {reached ? null : <Plot.Line color={TINT} dashArray="1.5 2.5" dataKey="projected" strokeWidth={1.5} />}
            <Plot.Line color={color} dataKey="balance" strokeWidth={1.75} />
            <Plot.Dots color={color} dataKey="mark" ringWidth={0} size={3.5} />
            <Plot.XAxis
                className="dash-figure text-app-micro"
                format={(datum) => short(String(datum.day))}
                ticks={Math.min(X_TICKS, months)}
            />
            <Plot.YAxis className={Y_LABEL} format={(value) => (value === floor ? axis(floor) : "")} ticks={1} />
            <Plot.Overlay>
                <TargetLabel target={view.target} />
                <PointLabel index={chart.todayIndex} value={view.saved} />
            </Plot.Overlay>
        </Plot>
    );
}
