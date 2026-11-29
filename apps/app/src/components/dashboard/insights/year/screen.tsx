import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import { proPrice } from "@outlayr/money/pro-prices";
import { Tabs } from "panelui-web/tabs";
import { useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import { Empty } from "@/components/dashboard/home/empty";
import { useCategoryName } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { periodKindOf } from "@/lib/dashboard-series-period";

import { InsightsBar } from "../bar";
import { Strip } from "../flow/strip";
import type { Cell } from "../flow/strip";
import { useInsightsFormat } from "../format";
import type { HeatLayout } from "../heat";
import { OTHER_ID } from "../heat";
import { HeatTable } from "../heat-table";
import { Card, Change } from "../parts";
import { BelowAverage, KeptCard } from "./cards";
import { MonthChart } from "./chart";
import { proMultiple, runsOf, yearOf, yearsWithData } from "./model";
import type { YearModel, YearTable } from "./model";

const MONTHS_IN_YEAR = 12;
const RECENT = "recent";
const LAYOUT: HeatLayout = { first: 176, minWidth: 1160, trailing: [92, 84] };

const netClass = (value: number) => {
    if (value === 0) {
        return "text-muted-foreground";
    }
    return value < 0 ? "text-app-spend" : "text-app-income";
};

type Fmt = ReturnType<typeof useInsightsFormat>;

function useYear() {
    const { filters, ledger } = useDashboard();
    const { accounts, span } = filters;
    const choice = periodKindOf(span.key) === "year" ? span.key : null;
    return useMemo(() => {
        const scope = { accounts };
        const years = yearsWithData(ledger, scope);
        return {
            choice,
            model: yearOf(ledger, scope, choice, accounts.length === 0),
            years: choice !== null && !years.includes(choice) ? [choice, ...years] : years,
        };
    }, [accounts, choice, ledger]);
}

function Choice({ choice, years }: { choice: string | null; years: readonly string[] }) {
    const copy = useIntlayer("dashboard-insights-year");
    const { setFilters } = useDashboard();
    return (
        <Tabs
            onValueChange={(value: string) => setFilters({ period: value === RECENT ? null : value })}
            value={choice ?? RECENT}
            variant="segmented"
        >
            <Tabs.List aria-label={copy.seg.label.value}>
                <Tabs.Trigger value={RECENT}>{copy.seg.recent}</Tabs.Trigger>
                {years.map((year) => (
                    <Tabs.Trigger key={year} value={year}>
                        {year}
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
        </Tabs>
    );
}

function useKeptNote(model: YearModel, choice: string | null, fmt: Fmt, times: number | null) {
    const copy = useIntlayer("dashboard-insights-year");
    const { keptHere: here, keptRecent: recent } = model;
    if (!here) {
        return undefined;
    }
    if (choice === null) {
        return times === null ? copy.sub.budgeted({ amount: fmt.whole(here.budgeted) }) : copy.sub.proTimes({ times });
    }
    const gap = recent ? here.kept - recent.kept : 0;
    if (gap === 0) {
        return copy.sub.budgeted({ amount: fmt.whole(here.budgeted) });
    }
    return (gap < 0 ? copy.sub.keptLess : copy.sub.keptMore)({ amount: fmt.whole(Math.abs(gap)) });
}

function useProMultiple(model: YearModel) {
    const { ledger } = useDashboard();
    const price = proPrice(null, "annual");
    const times = model.keptHere ? proMultiple(model.keptHere.kept, price, ledger.currency) : null;
    return times === null ? null : { cost: price.amount, times };
}

function useCells(model: YearModel, choice: string | null, fmt: Fmt): Cell[] {
    const copy = useIntlayer("dashboard-insights-year");
    const pro = useProMultiple(model);
    const keptText = useKeptNote(model, choice, fmt, pro?.times ?? null);
    const { months } = model;
    const logged = months.filter((month) => month.active);
    const [first] = logged;
    const last = logged.at(-1);
    const perMonth = model.monthsLogged === 0 ? 0 : Math.round(model.entries / model.monthsLogged);
    const entries: Cell = {
        label: copy.kpi.entries,
        note: copy.sub.aMonth({ count: perMonth }),
        value: model.entries,
    };
    const withYear = (key: string) => `${fmt.month(key)} ${key.slice(0, 4)}`;
    if (model.tooEarly) {
        const span = (() => {
            if (!first || !last) {
                return "";
            }
            if (first.key === last.key) {
                return withYear(first.key);
            }
            return copy.sub.pair({ from: fmt.month(first.key), to: fmt.month(last.key), year: last.key.slice(0, 4) })
                .value;
        })();
        return [
            { label: copy.kpi.soFar, note: span, value: fmt.whole(model.spent) },
            {
                label: copy.kpi.monthsLogged,
                note: first ? copy.sub.started({ month: fmt.longMonth(`${first.key}-15`) }) : undefined,
                value: copy.ofTotal({ count: model.monthsLogged, total: MONTHS_IN_YEAR }),
            },
            entries,
        ];
    }
    const judged = months.filter((month) => month.budget !== null).length;
    const runs = runsOf(model.under).map(([from, to]) => {
        const start = fmt.month(months[from]?.key ?? "");
        return from === to ? start : copy.sub.range({ from: start, to: fmt.month(months[to]?.key ?? "") }).value;
    });
    const startKey = first?.key ?? "";
    const range = copy.sub.range({
        from: choice === null && first ? withYear(startKey) : fmt.month(startKey),
        to: last ? withYear(last.key) : "",
    }).value;
    const kept = model.keptHere;
    return [
        {
            badge:
                choice !== null && model.prior ? <Change delta={model.prior.delta} goodDirection="down" /> : undefined,
            label: copy.kpi.year,
            note: choice !== null && model.prior ? copy.sub.vs({ span: range, year: Number(choice) - 1 }) : range,
            value: fmt.whole(model.spent),
        },
        {
            label: copy.kpi.kept,
            note: keptText,
            tone: kept ? undefined : "muted",
            value: kept ? fmt.whole(kept.kept) : copy.noBudgets,
        },
        {
            label: copy.kpi.months,
            note: runs.length === 0 ? undefined : runs.join(", "),
            tone: judged === 0 ? "muted" : undefined,
            value: judged === 0 ? copy.noBudgets : copy.ofTotal({ count: model.under.length, total: judged }),
        },
        entries,
    ];
}

function Legend({ netColor }: { netColor: string }) {
    const copy = useIntlayer("dashboard-insights-year");
    return (
        <span className="text-muted-foreground text-app-caption flex items-center gap-3.5">
            <span className="flex items-center gap-1.5">
                <span aria-hidden className="bg-app-strong size-2 rounded-xs" />
                {copy.table.spent}
            </span>
            <span className="flex items-center gap-1.5">
                <span aria-hidden className="bg-app-income size-2 rounded-xs" />
                {copy.table.income}
            </span>
            <span className="flex items-center gap-1.5">
                <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: netColor }} />
                {copy.table.net}
            </span>
        </span>
    );
}

interface TableProps {
    fmt: Fmt;
    table: YearTable;
}

function useHeatRows({ fmt, table }: TableProps) {
    const copy = useIntlayer("dashboard-insights-year");
    const categoryName = useCategoryName();
    const rows = table.rows.map((row) => ({
        color: row.color,
        id: row.id,
        label: row.id === OTHER_ID ? copy.table.other.value : categoryName({ id: row.id, name: row.label }),
        trailing: [fmt.whole(row.total), fmt.whole(row.average)],
        values: row.values,
    }));
    const total = {
        color: null,
        id: "total",
        label: copy.table.total.value,
        tinted: false,
        trailing: [fmt.whole(table.total), fmt.whole(table.totalAverage)],
        values: table.totals,
    };
    const net = {
        color: null,
        id: "net",
        label: copy.table.net.value,
        tinted: false,
        tone: (value: number) => (value === 0 ? undefined : netClass(value)),
        trailing: [
            <span className={netClass(table.netTotal)} key="net-total">
                {fmt.signedWhole(table.netTotal)}
            </span>,
            <span className={netClass(table.netAverage)} key="net-average">
                {fmt.signedWhole(table.netAverage)}
            </span>,
        ],
        values: table.nets,
    };
    return { net, rows, total };
}

function Body({ fmt, model }: { fmt: Fmt; model: YearModel }) {
    const copy = useIntlayer("dashboard-insights-year");
    const { table } = model;
    const { net, rows, total } = useHeatRows({ fmt, table });
    const selected = model.months.reduce((last, month, index) => (month.active ? index : last), 0);
    const netColor = table.netTotal < 0 ? "var(--color-app-spend)" : "var(--color-app-income)";
    const columns = table.columns.map((key, index) => ({
        current: index === selected,
        key,
        label: fmt.month(key),
    }));
    const label = copy.card.where.value;
    return (
        <div className="mt-5 min-w-0 overflow-x-auto">
            <div style={{ minWidth: LAYOUT.minWidth }}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 className="text-app-title font-semibold">{copy.card.month}</h2>
                    <Legend netColor={netColor} />
                </div>
                <div className="mt-1">
                    <MonthChart
                        compact={fmt.axis}
                        label={copy.chartLabel.value}
                        layout={LAYOUT}
                        months={model.months}
                        netColor={netColor}
                        selected={selected}
                    />
                </div>
                <h2 className="text-app-title mt-6 font-semibold">{copy.card.where}</h2>
                <div className="mt-1">
                    <HeatTable
                        after={[net]}
                        columns={columns}
                        firstLabel={copy.table.category}
                        format={fmt.whole}
                        label={label}
                        layout={LAYOUT}
                        rows={rows}
                        scroll={false}
                        tint
                        total={total}
                        trailingLabels={[copy.table.total, copy.table.average]}
                    />
                </div>
            </div>
        </div>
    );
}

function Young({ fmt, model }: { fmt: Fmt; model: YearModel }) {
    const copy = useIntlayer("dashboard-insights-year");
    return (
        <>
            <Body fmt={fmt} model={model} />
            <Card className="mt-4" panelClassName="p-0">
                <Empty
                    icon={Calendar03Icon}
                    line={copy.empty.line({ count: model.monthsLogged })}
                    title={copy.empty.title}
                />
            </Card>
        </>
    );
}

export function YearScreen() {
    const { ledger } = useDashboard();
    const fmt = useInsightsFormat(ledger);
    const { choice, model, years } = useYear();
    const cells = useCells(model, choice, fmt);
    const pro = useProMultiple(model);
    return (
        <>
            <InsightsBar>
                <Choice choice={choice} years={years} />
            </InsightsBar>
            <div className="mt-4">
                <Strip cells={cells} dense />
            </div>
            {model.tooEarly ? <Young fmt={fmt} model={model} /> : <Body fmt={fmt} model={model} />}
            {model.tooEarly ? null : (
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <KeptCard
                        choiceLabel={choice}
                        fmt={fmt}
                        here={model.keptHere}
                        pro={pro}
                        recent={model.keptRecent}
                    />
                    <BelowAverage below={model.below} fmt={fmt} latest={model.latest} />
                </div>
            )}
        </>
    );
}
