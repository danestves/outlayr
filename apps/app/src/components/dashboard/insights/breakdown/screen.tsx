import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import ChartColumnIcon from "@hugeicons/core-free-icons/ChartColumnIcon";
import { getRouteApi } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Chip } from "panelui-web/chip";
import { Label } from "panelui-web/label";
import { Switch } from "panelui-web/switch";
import { Tabs } from "panelui-web/tabs";
import { useContext, useMemo, useState } from "react";
import { useIntlayer } from "react-intlayer";

import { useAccountFlows } from "@/components/dashboard/accounts/flows";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Empty } from "@/components/dashboard/home/empty";
import { useCategoryName } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { UNCATEGORIZED_ID, rowsBetween, total } from "@/lib/dashboard-series-ledger";
import { periodKindOf } from "@/lib/dashboard-series-period";
import type { PeriodKind } from "@/lib/dashboard-series-period";
import { useTagBooks } from "@/lib/ledger-db";
import { LedgerSettingsContext } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";

import { InsightsBar, PeriodControls } from "../bar";
import { useInsightsFormat } from "../format";
import type { HeatLayout } from "../heat";
import { HeatShare, HeatTable } from "../heat-table";
import type { HeatColumn } from "../heat-table";
import { Card, FIGURE, toneOf } from "../parts";
import { TagWeeks } from "./cards";
import { SpanChart } from "./chart";
import {
    DIMENSIONS,
    flowsOf,
    heatOf,
    METRICS,
    OTHER_ID,
    splitByTag,
    tagCategoryHeatOf,
    tagColor,
    taggedTotalsOf,
    tagHeatOf,
    UNTAGGED_ID,
    weeksOf,
} from "./model";
import type { Dimension, HeatMatrix, HeatRow, Metric } from "./model";
import { patched, viewOf } from "./search";
import type { BreakdownView, ViewPatch } from "./search";

const route = getRouteApi("/_account/_app/insights/breakdown");

const LAYOUT: HeatLayout = { first: 176, minWidth: 840, trailing: [76, 76, 148] };
const PERCENT = 100;

/** The direction a metric would rather move: spending up is bad, anything earned or kept up is good. */
const goodFor = (metric: Metric) => (metric === "spent" ? "down" : "up");

const toneClass = (delta: number, metric: Metric) => {
    if (delta === 0) {
        return "text-muted-foreground";
    }
    return toneOf(delta, goodFor(metric)) === "good" ? "text-app-income" : "text-app-spend";
};

function useView() {
    const search = route.useSearch();
    const navigate = route.useNavigate();
    const tags = useTagBooks();
    const view = viewOf(search);
    // A saved link can outlive its tag; an unknown tag is no tag, so the pivot opens on the tag list.
    const known = view.tag !== null && tags.tags.some((tag) => tag.localId === view.tag && tag.deletedAt === null);
    const setView = (patch: ViewPatch) =>
        navigate({
            replace: true,
            resetScroll: false,
            search: (prev) => patched(prev, patch),
            viewTransition: viewTransition("dissolve"),
        });
    return {
        setCategory: (category: string | null) => setView({ category }),
        setView,
        view: known ? view : { ...view, tag: null },
    };
}

interface ControlsProps extends ReturnType<typeof useView> {
    heat: boolean;
    onHeat: (heat: boolean) => void;
}

function Controls({ heat, onHeat, setCategory, setView, view }: ControlsProps) {
    const { ledger, filters } = useDashboard();
    const copy = useIntlayer("dashboard-insights-breakdown");
    const { incomeTracking } = useContext(LedgerSettingsContext);
    const categoryName = useCategoryName();
    const tags = useTagBooks();
    const chosen = filters.category === null ? undefined : ledger.categories.get(filters.category);
    const chosenTag =
        view.dimension === "tag" && view.tag !== null ? tags.tags.find((tag) => tag.localId === view.tag) : undefined;
    return (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Tabs
                onValueChange={(by: Dimension) => setView({ by: by === "category" ? null : by, tag: null })}
                value={view.dimension}
                variant="segmented"
            >
                <Tabs.List aria-label={copy.by.label.value}>
                    {DIMENSIONS.map((dimension) => (
                        <Tabs.Trigger key={dimension} value={dimension}>
                            {copy.by[dimension]}
                        </Tabs.Trigger>
                    ))}
                </Tabs.List>
            </Tabs>
            {chosen ? (
                <Chip
                    className="ml-1 gap-1.5 px-3 [&>[data-slot=chip-check]]:hidden"
                    onClick={() => setCategory(null)}
                    pressed
                    size="lg"
                >
                    <span aria-hidden className="size-2 shrink-0 rounded-xs" style={{ background: chosen.color }} />
                    {categoryName({ id: chosen.id, name: chosen.name })}
                    <Glyph icon={Cancel01Icon} size={14} />
                    <span className="sr-only">{copy.cards.clearCategory}</span>
                </Chip>
            ) : null}
            {chosenTag ? (
                <Chip
                    className="ml-1 gap-1.5 px-3 [&>[data-slot=chip-check]]:hidden"
                    onClick={() => setView({ tag: null })}
                    pressed
                    size="lg"
                >
                    <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-xs"
                        style={{ background: tagColor(chosenTag.color ?? null, 0) }}
                    />
                    {`#${chosenTag.name}`}
                    <Glyph icon={Cancel01Icon} size={14} />
                    <span className="sr-only">{copy.cards.clearTag}</span>
                </Chip>
            ) : null}
            <div className="ml-auto flex items-center gap-4">
                {incomeTracking ? (
                    <Tabs
                        onValueChange={(metric: Metric) => setView({ show: metric === "spent" ? null : metric })}
                        value={view.metric}
                        variant="segmented"
                    >
                        <Tabs.List aria-label={copy.metric.label.value}>
                            {METRICS.map((metric) => (
                                <Tabs.Trigger key={metric} value={metric}>
                                    {copy.metric[metric]}
                                </Tabs.Trigger>
                            ))}
                        </Tabs.List>
                    </Tabs>
                ) : null}
                <Label className="flex items-center gap-2" htmlFor="insights-heat">
                    <Switch checked={heat} id="insights-heat" onCheckedChange={onHeat} size="sm" />
                    <Label.Text className="text-app-label">{copy.heat}</Label.Text>
                </Label>
            </div>
        </div>
    );
}

function useHeat(view: BreakdownView) {
    const { filters, ledger } = useDashboard();
    const tags = useTagBooks();
    const { accounts, category, span } = filters;
    return useMemo(() => {
        const scope = { accounts };
        const kind = periodKindOf(span.key) ?? "month";
        const query = { category, metric: view.metric };
        if (view.dimension === "tag") {
            // A tag's own rows are the categories its entries fall in; with none chosen, the rows are the tags.
            if (view.tag !== null) {
                return {
                    kind,
                    matrix: tagCategoryHeatOf(ledger, scope, span, { ...query, tag: view.tag }, tags),
                    tagged: null,
                };
            }
            return {
                kind,
                matrix: tagHeatOf(ledger, scope, span, query, tags),
                tagged: taggedTotalsOf(ledger, scope, span, query, tags),
            };
        }
        // A chosen category is read through its subcategories, so the row that was clicked opens into what it holds.
        const dimension = view.dimension === "category" && category !== null ? "subcategory" : view.dimension;
        return {
            kind,
            matrix: heatOf(ledger, scope, span, { category, dimension, metric: view.metric }),
            tagged: null,
        };
    }, [accounts, category, ledger, span, tags, view.dimension, view.metric, view.tag]);
}

export function BreakdownScreen() {
    const controls = useView();
    const [heat, setHeat] = useState(true);
    const data = useHeat(controls.view);
    const empty = data.matrix.counts.every((count) => count === 0);
    return (
        <>
            <InsightsBar>
                <PeriodControls />
            </InsightsBar>
            <Controls {...controls} heat={heat} onHeat={setHeat} />
            {empty ? (
                <Nothing metric={controls.view.metric} />
            ) : (
                <Body
                    data={data}
                    heat={heat}
                    setCategory={controls.setCategory}
                    setView={controls.setView}
                    view={controls.view}
                />
            )}
        </>
    );
}

function Nothing({ metric }: { metric: Metric }) {
    const { ledger, filters } = useDashboard();
    const copy = useIntlayer("dashboard-insights-breakdown");
    const { open } = useAccountFlows();
    const fmt = useInsightsFormat(ledger);
    const kind = periodKindOf(filters.span.key) ?? "month";
    const income = useMemo(() => {
        const last = ledger.today < filters.span.to ? ledger.today : filters.span.to;
        return total(ledger, rowsBetween(ledger, { accounts: filters.accounts }, filters.span.from, last, true));
    }, [filters.accounts, filters.span, ledger]);
    const lines = {
        income: copy.empty.nothingIncome,
        net: copy.empty.nothingNet,
        spent: copy.empty.nothingSpent[kind],
    };
    const line = lines[metric];
    return (
        <div className="mt-4">
            <Card className="lg:min-h-178.5" panelClassName="p-0">
                <Empty
                    action={
                        <Button onClick={() => open({ kind: "entry" })}>
                            <Glyph icon={Add01Icon} size={16} />
                            {copy.empty.add}
                        </Button>
                    }
                    icon={ChartColumnIcon}
                    line={
                        metric === "spent" && income > 0 ? (
                            <>
                                {line} {copy.empty.income({ amount: fmt.amount(income) })}
                            </>
                        ) : (
                            line
                        )
                    }
                    title={copy.empty.title}
                />
            </Card>
        </div>
    );
}

function dimensionOf(view: BreakdownView, category: string | null): Dimension {
    if (view.dimension === "tag") {
        return view.tag === null ? "tag" : "category";
    }
    if (view.dimension === "category" && category !== null) {
        return "subcategory";
    }
    return view.dimension;
}

interface BodyProps {
    data: { kind: PeriodKind; matrix: HeatMatrix; tagged: number[] | null };
    heat: boolean;
    setCategory: (category: string | null) => void;
    setView: ReturnType<typeof useView>["setView"];
    view: BreakdownView;
}

function Body({ data, heat, setCategory, setView, view }: BodyProps) {
    const { filters, ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-breakdown");
    const tags = useTagBooks();
    const categoryName = useCategoryName();
    const fmt = useInsightsFormat(ledger);
    const { accounts, category, span } = filters;
    const { kind, matrix, tagged } = data;
    const { metric } = view;
    const rowsAreTags = view.dimension === "tag" && view.tag === null;
    // A chosen category is listed by its subcategories; a chosen tag is listed by the categories its entries fall in.
    const dimension = dimensionOf(view, category);
    const money = (value: number) => (metric === "net" ? fmt.signedWhole(value) : fmt.whole(value));
    const labelOf = (row: HeatRow) => {
        if (row.id === OTHER_ID) {
            return copy.chart.other.value;
        }
        if (row.id === UNTAGGED_ID) {
            return copy.table.untagged.value;
        }
        if (rowsAreTags) {
            return `#${row.name}`;
        }
        if (dimension === "category" || row.id === UNCATEGORIZED_ID) {
            return categoryName({
                id: row.id === UNCATEGORIZED_ID ? row.id : row.categoryId,
                name: row.name,
            });
        }
        return row.name;
    };
    const open = (row: HeatRow) => {
        if (view.dimension === "tag") {
            setView({ tag: row.id });
            return;
        }
        setCategory(row.categoryId);
    };
    const versusOf = (value: number | null) => {
        if (value === null) {
            return null;
        }
        return value === 0 ? (
            <span className="text-muted-foreground">0</span>
        ) : (
            <span className={toneClass(value, metric)}>{fmt.signedWhole(value)}</span>
        );
    };
    const trailingOf = (row: HeatRow) => [
        row.usual === null ? null : <span className="text-muted-foreground">{money(row.usual)}</span>,
        versusOf(row.versus),
        <HeatShare color={row.color || "var(--color-app-strong)"} key="share" share={row.share} />,
    ];
    const rows = matrix.rows.map((row) => ({
        color: row.color || null,
        id: row.id,
        label: labelOf(row),
        onOpen:
            row.id === OTHER_ID || row.id === UNTAGGED_ID || (view.dimension === "tag" && view.tag !== null)
                ? undefined
                : () => open(row),
        trailing: trailingOf(row),
        values: row.values,
    }));
    const last = matrix.totals.at(-1) ?? 0;
    const { usualTotal } = matrix;
    const totalRow = {
        color: null,
        id: "total",
        label: copy.table.total.value,
        tinted: false,
        trailing: [
            usualTotal === null ? null : <span className="text-muted-foreground">{money(usualTotal)}</span>,
            versusOf(usualTotal === null ? null : last - usualTotal),
            <span className={FIGURE} key="share">{`${PERCENT}%`}</span>,
        ],
        values: matrix.totals,
    };
    const columns: HeatColumn[] = matrix.columns.map((column, index) => ({
        current: index === matrix.columns.length - 1,
        key: column.key,
        label: fmt.spanTick(column),
    }));
    // The tag view without a tag stacks nothing, since one entry can carry several tags: one bar per span total.
    const chartRows =
        tagged === null
            ? matrix.rows.map((row) => ({ ...row, name: labelOf(row) }))
            : [{ color: null, id: "tagged", name: copy.chart.tagged.value, values: tagged }];
    const chosenTag = view.tag === null ? undefined : tags.tags.find((tag) => tag.localId === view.tag);
    const weeks = useMemo(() => {
        if (view.tag === null) {
            return [];
        }
        const lastDay = ledger.today < span.to ? ledger.today : span.to;
        const split = splitByTag(ledger, flowsOf(ledger, { accounts }, metric, span.from, lastDay, category), tags);
        return weeksOf(ledger, span, split.byTag.get(view.tag) ?? [], ledger.firstWeekday);
    }, [accounts, category, ledger, metric, span, tags, view.tag]);
    const firstLabel = copy.by[dimension];
    return (
        <>
            <section className="mt-4">
                <h2 className="text-app-title font-semibold">
                    {copy.chart.title({
                        kind: copy.chart.period[kind].value,
                        metric: copy.metric[metric].value,
                    })}
                </h2>
                <div className="mt-1 overflow-x-auto">
                    <div style={{ minWidth: LAYOUT.minWidth }}>
                        <SpanChart
                            format={fmt.axis}
                            label={
                                copy.chart.title({
                                    kind: copy.chart.period[kind].value,
                                    metric: copy.metric[metric].value,
                                }).value
                            }
                            layout={LAYOUT}
                            legend={fmt.spanShort(span)}
                            rows={chartRows}
                            selected={matrix.columns.length - 1}
                        />
                        <HeatTable
                            columns={columns}
                            firstLabel={firstLabel}
                            format={money}
                            label={
                                copy.chart.title({
                                    kind: copy.chart.period[kind].value,
                                    metric: copy.metric[metric].value,
                                }).value
                            }
                            layout={LAYOUT}
                            rows={rows}
                            scroll={false}
                            tint={heat}
                            total={totalRow}
                            trailingLabels={[
                                copy.table.usual,
                                copy.table.versus,
                                copy.table.shareOf({ span: fmt.spanShort(span) }),
                            ]}
                        />
                    </div>
                </div>
            </section>
            {chosenTag ? (
                <section className="mt-5">
                    <h2 className="text-app-title font-semibold">
                        {copy.cards.tagByWeek({ tag: `#${chosenTag.name}` })}
                    </h2>
                    <div className="mt-2 max-w-2xl">
                        <TagWeeks
                            color={chosenTag.color ?? tagColor(null, 0)}
                            compact={fmt.compact}
                            label={copy.cards.tagByWeek({ tag: chosenTag.name }).value}
                            rangeOf={(week) =>
                                copy.chart.weekRange({
                                    from: fmt.date(week.label.from),
                                    to: fmt.date(week.label.to),
                                }).value
                            }
                            weeks={weeks}
                            whole={fmt.whole}
                        />
                    </div>
                </section>
            ) : null}
        </>
    );
}
