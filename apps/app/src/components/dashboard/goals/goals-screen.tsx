import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { decimalsFor } from "@outlayr/money/currency";
import { useOnChange, useOnMount } from "@outlayr/shared/lifecycle";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Table } from "panelui-web/table";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { DataTable, MUTED } from "@/components/dashboard/accounts/accounts-screen";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { accountRows } from "@/components/dashboard/accounts/model";
import { KpiBand, KpiCell } from "@/components/dashboard/accounts/parts";
import { useMonthShort } from "@/components/dashboard/accounts/worth-chart";
import { useMonthYear } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";

import { useMonthNames } from "../budgets/parts";
import { useDocked } from "../insights/use-wide";
import { GoalPanel } from "./dock";
import { useGoalFlows } from "./flow-context";
import { GoalFlowsProvider } from "./goal-flows";
import {
    NUDGE_PERCENT,
    activeTotals,
    addedByMonth,
    goalsSummary,
    goalViews,
    lastMonth,
    nudgePlan,
    projectedFinish,
    riskOrder,
    standingOf,
} from "./model";
import type { GoalsSummary, GoalView, MonthTotal, Projection } from "./model";
import { GoalBar, GoalTile, PaceBadge, ReachedBadge, percentOf, useGoalMoney } from "./parts";
import { goalFor } from "./search";
import type { GoalsSearch, SetGoalsSearch } from "./search";

const PERCENT = 100;
const CHART_HEIGHT = 112;

// The Reached row spans all five columns, so narrow widths collapse cells to zero instead of
// removing them: a removed cell leaves that span an empty column.
const COLLAPSED =
    "@max-[43rem]:[&_tr>*:nth-child(2)]:invisible @max-[43rem]:[&_tr>*:nth-child(2)]:w-0 @max-[43rem]:[&_tr>*:nth-child(2)]:p-0 @max-[43rem]:[&_tr>*:nth-child(2)]:overflow-hidden max-sm:[&_tr>*:nth-child(3)]:invisible max-sm:[&_tr>*:nth-child(3)]:w-0 max-sm:[&_tr>*:nth-child(3)]:p-0 max-sm:[&_tr>*:nth-child(3)]:overflow-hidden max-sm:[&_tr>*:nth-child(4)]:invisible max-sm:[&_tr>*:nth-child(4)]:w-0 max-sm:[&_tr>*:nth-child(4)]:p-0 max-sm:[&_tr>*:nth-child(4)]:overflow-hidden";

const ROW = "group relative hover:bg-app-hover aria-selected:bg-app-tint/10";

/** Back to the row that opened the panel, or the list itself when a direct link has no row to start from. */
function openerOf(id: string | null) {
    const target =
        id === null ? null : document.querySelector<HTMLElement>(`[data-recurring-opener="${CSS.escape(id)}"]`);
    return target ?? document.querySelector<HTMLElement>("[data-goals-list]");
}

// A pseudo-element on a table row lays out as an extra cell in Chrome, so the edge lives on the first cell.
const FIRST =
    "max-w-60 group-aria-selected:shadow-[inset_2px_0_0_var(--color-app-tint)] rtl:group-aria-selected:shadow-[inset_-2px_0_0_var(--color-app-tint)]";

const NAME =
    "flex w-full min-w-0 items-center gap-2.5 text-start text-app-body font-medium outline-none after:absolute after:inset-0 focus-visible:underline";

const FIGURE = "dash-figure text-app-label!";

function useGoalsModel() {
    const { ledger, overview } = useDashboard();
    return useMemo(() => {
        const views = goalViews(ledger, accountRows(ledger, overview));
        const summary = goalsSummary(ledger, views);
        const active = riskOrder(summary.active);
        return {
            active,
            added: addedByMonth(ledger, active),
            last: lastMonth(ledger),
            reached: summary.reached,
            summary,
        };
    }, [ledger, overview]);
}

/** The rows already on the first paint must not animate; only rows that arrive later do. */
function useRowsEnter() {
    const [entered, setEntered] = useState(false);
    useOnMount(() => {
        setEntered(true);
    });
    return entered ? { "data-rows-enter": "" } : {};
}

const quiet = (children: ReactNode) => (
    <span className="text-muted-foreground text-app-label min-w-0 truncate leading-5">{children}</span>
);

function Kpis({ income, summary }: { income: number; summary: GoalsSummary }) {
    const { ledger } = useDashboard();
    const { kpi } = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    const { active, monthly, next, partial, reached, toGo } = summary;
    let activeNote: ReactNode = kpi.active({ count: active.length });
    if (active.length === 0) {
        activeNote = kpi.activeNone;
    } else if (active.length === 1) {
        activeNote = kpi.activeOne;
    }
    let monthlyNote: ReactNode = quiet(kpi.noIncome);
    if (income > 0) {
        monthlyNote = (
            <span className="flex min-w-0 items-center gap-2">
                <Badge
                    className="dash-figure text-muted-foreground text-app-caption! h-5 rounded-full px-2 font-medium"
                    variant="secondary"
                >
                    {Math.round((monthly / income) * PERCENT)}%
                </Badge>
                {quiet(kpi.ofIncome)}
            </span>
        );
    }
    if (partial) {
        monthlyNote = quiet(kpi.noRate);
    }
    let reachedNote: ReactNode = kpi.reachedNone;
    if (reached.length === 1) {
        reachedNote = reached[0]?.name;
    } else if (reached.length > 1) {
        reachedNote = kpi.reachedMore({ count: reached.length - 1, name: reached[0]?.name ?? "" });
    }
    return (
        <KpiBand>
            <KpiCell color={MUTED} label={kpi.toGo} value={format(toGo, ledger.currency)}>
                {partial ? quiet(kpi.noRate) : quiet(activeNote)}
            </KpiCell>
            <KpiCell color={MUTED} label={kpi.monthly} value={format(monthly, ledger.currency)}>
                {monthlyNote}
            </KpiCell>
            <KpiCell
                color={MUTED}
                label={kpi.nextUp}
                quiet={next === null}
                value={next?.targetDay ? monthYear(next.targetDay) : "–"}
            >
                {quiet(next?.name)}
            </KpiCell>
            <KpiCell color={MUTED} label={kpi.reached} value={String(reached.length)}>
                {quiet(reachedNote)}
            </KpiCell>
        </KpiBand>
    );
}

function AddedChart({
    months,
    needed,
    partial,
    targetPartial,
}: {
    months: readonly MonthTotal[];
    needed: number;
    partial: boolean;
    targetPartial: boolean;
}) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const short = useMonthShort();
    const monthYear = useMonthYear();
    const top = Math.max(needed, ...months.map((month) => month.added), 1);
    const item = "text-muted-foreground text-app-label flex items-center gap-1.5 whitespace-nowrap";
    return (
        <Frame className="mt-4 min-w-0">
            <Frame.Header className="max-sm:grid-cols-[minmax(0,1fr)]!">
                <Frame.Title as="h2" className="min-w-0">
                    {copy.monthly.all}
                </Frame.Title>
                <Frame.Action className="row-span-1 self-center justify-self-end max-sm:col-start-1 max-sm:row-start-2 max-sm:mt-2 max-sm:justify-self-start">
                    <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                        {targetPartial ? null : (
                            <>
                                <span className={item}>
                                    <i aria-hidden className="bg-app-income block size-2 rounded-xs" />
                                    {copy.monthly.enough}
                                </span>
                                <span className={item}>
                                    <i aria-hidden className="bg-app-spend block size-2 rounded-xs" />
                                    {copy.monthly.short}
                                </span>
                            </>
                        )}
                        <span className={item}>
                            <i aria-hidden className="border-app-ink/60 block w-3.5 border-t border-dashed" />
                            {copy.monthly.needed({ amount: format(needed, ledger.currency) })}
                        </span>
                    </span>
                </Frame.Action>
            </Frame.Header>
            <Frame.Panel className="px-4 pt-2 pb-3">
                <div className="relative flex items-end gap-2" style={{ height: CHART_HEIGHT }}>
                    {months.map((month) => {
                        const tone = month.added >= needed ? "bg-app-income" : "bg-app-spend";
                        return (
                            <span className="flex h-full min-w-0 flex-1 items-end" key={month.month}>
                                <i
                                    aria-hidden
                                    className={`block w-full rounded-t-xs ${targetPartial ? "bg-app-ink" : tone} ${month.current ? "" : "opacity-60"}`}
                                    style={{
                                        height: `${Math.max((month.added / top) * PERCENT, month.added > 0 ? 2 : 0)}%`,
                                    }}
                                    title={format(month.added, ledger.currency)}
                                />
                                <span className="sr-only">
                                    {monthYear(`${month.month}-15`)}: {format(month.added, ledger.currency)}
                                </span>
                            </span>
                        );
                    })}
                    {needed > 0 ? (
                        <i
                            aria-hidden
                            className="border-app-ink/60 pointer-events-none absolute inset-x-0 border-t border-dashed"
                            style={{ bottom: `${(needed / top) * PERCENT}%` }}
                        />
                    ) : null}
                </div>
                <div className="mt-1.5 flex gap-2">
                    {months.map((month) => (
                        <span
                            className={`dash-figure text-app-micro min-w-0 flex-1 text-center ${month.current ? "text-foreground" : "text-muted-foreground"}`}
                            key={month.month}
                        >
                            {short(`${month.month}-15`).slice(0, 1)}
                        </span>
                    ))}
                </div>
                {partial || targetPartial ? (
                    <p className="text-muted-foreground text-app-caption mt-1.5">{copy.monthly.noRate}</p>
                ) : null}
            </Frame.Panel>
        </Frame>
    );
}

function ReachedGroup({
    expanded,
    onToggle,
    reached,
    selected,
}: {
    expanded: boolean;
    onToggle: () => void;
    reached: readonly GoalView[];
    selected: boolean;
}) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const names = reached.map((view) => view.name).join(", ");
    // A shared account counts once, as the active footer does.
    const total = reached.every((view) => view.savedCurrency === ledger.currency)
        ? [...new Map(reached.map((view) => [view.account.id, view.saved])).values()].reduce(
              (sum, value) => sum + value,
              0
          )
        : null;
    return (
        <Table.Row aria-selected={selected} className="bg-muted/40 hover:bg-muted/40">
            <Table.Cell colSpan={5}>
                <button
                    aria-expanded={expanded}
                    className="text-app-label flex w-full min-w-0 items-center gap-2 text-start font-medium"
                    onClick={onToggle}
                    type="button"
                >
                    <Glyph icon={expanded ? ArrowDown01Icon : ArrowRight01Icon} size={16} />
                    {copy.sections.reached}
                    <span className="dash-figure text-muted-foreground font-normal">{reached.length}</span>
                    <span className="text-muted-foreground min-w-0 truncate font-normal">{names}</span>
                    {total === null ? null : (
                        <span className="dash-figure ms-auto font-normal">{format(total, ledger.currency)}</span>
                    )}
                </button>
            </Table.Cell>
        </Table.Row>
    );
}

function GoalRow({
    onOpen,
    projection,
    selected,
    view,
}: {
    onOpen: () => void;
    projection: Projection | null;
    selected: boolean;
    view: GoalView;
}) {
    const copy = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    const { reached } = view.progress;
    const expected = view.progress.standing?.expected;
    const even = expected !== undefined && view.target > 0 ? expected / view.target : null;
    return (
        <Table.Row aria-selected={selected} className={ROW}>
            <Table.Cell className={FIRST}>
                <button
                    aria-current={selected ? "true" : undefined}
                    className={NAME}
                    data-recurring-opener={view.id}
                    onClick={onOpen}
                    type="button"
                >
                    <GoalTile reached={reached} />
                    <span className="min-w-0">
                        <b className="block truncate font-medium">{view.name}</b>
                        <small className="text-muted-foreground text-app-caption block truncate">
                            {view.account.name}
                        </small>
                    </span>
                </button>
            </Table.Cell>
            <Table.Cell className="w-44 @min-[50rem]:w-52">
                {view.comparable ? (
                    <span className="flex items-center gap-2.5">
                        <GoalBar
                            className="w-24 @min-[50rem]:w-32"
                            even={even}
                            reached={reached}
                            value={view.progress.fraction}
                        />
                        <span className="dash-figure text-muted-foreground text-app-label w-9 text-end">
                            {percentOf(view)}%
                        </span>
                    </span>
                ) : null}
            </Table.Cell>
            <Table.Cell className={`${FIGURE} w-32 whitespace-nowrap`}>
                {format(view.saved, view.savedCurrency)}
                <small className="text-muted-foreground text-app-caption block font-normal">
                    {copy.detail.ofTarget({ amount: format(view.target, view.targetCurrency) })}
                </small>
            </Table.Cell>
            <Table.Cell className="w-40">
                {reached ? <ReachedBadge /> : <PaceBadge standing={standingOf(view)} />}
            </Table.Cell>
            <Table.Cell className="w-32 text-end">
                <span className="text-muted-foreground text-app-caption block whitespace-nowrap">
                    {view.targetDay ? monthYear(view.targetDay) : copy.panel.noDate}
                </span>
                {projection === null ? null : (
                    <span className="text-app-micro mt-0.5 flex items-center justify-end gap-1 whitespace-nowrap">
                        <i
                            aria-hidden
                            className={`block size-1.5 rotate-45 rounded-xs ${projection.lateMonths > 0 ? "bg-app-spend" : "bg-muted-foreground"}`}
                        />
                        <span
                            aria-hidden
                            className={projection.lateMonths > 0 ? "text-app-spend" : "text-muted-foreground"}
                        >
                            {monthYear(projection.day)}
                        </span>
                        {projection.lateMonths > 0 ? (
                            <span aria-hidden className="text-app-spend">
                                {copy.panel.lateShort({ count: projection.lateMonths })}
                            </span>
                        ) : null}
                        <span className="sr-only">{copy.chart.projected({ month: monthYear(projection.day) })}</span>
                        {projection.lateMonths > 0 ? (
                            <span className="sr-only">{copy.panel.lateMonths({ count: projection.lateMonths })}</span>
                        ) : null}
                    </span>
                )}
            </Table.Cell>
        </Table.Row>
    );
}

function GoalsTable({
    active,
    expanded,
    onOpen,
    onToggle,
    projections,
    reached,
    selected,
}: {
    active: readonly GoalView[];
    expanded: boolean;
    onOpen: (view: GoalView) => void;
    onToggle: () => void;
    projections: ReadonlyMap<string, Projection | null>;
    reached: readonly GoalView[];
    selected: GoalView | null;
}) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const rowsEnter = useRowsEnter();
    const head = [
        copy.columns.goal,
        copy.columns.progress,
        copy.columns.saved,
        copy.columns.standing,
        copy.columns.due,
    ];
    const { saved, target } = activeTotals(ledger, active);
    return (
        <Frame className="mt-4 mb-5 min-w-0 flex-1">
            <Frame.Panel className="flex-1 p-0">
                <div
                    className={`@container flex min-w-0 flex-col [&_table]:table-fixed [&_th:nth-child(2)]:w-44 @min-[50rem]:[&_th:nth-child(2)]:w-52 [&_th:nth-child(3)]:w-32 [&_th:nth-child(4)]:w-40 [&_th:nth-child(5)]:w-32 ${COLLAPSED}`}
                    data-goals-list
                    tabIndex={-1}
                    {...rowsEnter}
                >
                    <DataTable density="comfortable" head={head} numbers={0}>
                        {active.map((view) => (
                            <GoalRow
                                key={view.id}
                                onOpen={() => onOpen(view)}
                                projection={projections.get(view.id) ?? null}
                                selected={selected?.id === view.id}
                                view={view}
                            />
                        ))}
                        {reached.length === 0 ? null : (
                            <ReachedGroup
                                expanded={expanded}
                                onToggle={onToggle}
                                reached={reached}
                                selected={selected !== null && !expanded && selected.progress.reached}
                            />
                        )}
                        {expanded
                            ? reached.map((view) => (
                                  <GoalRow
                                      key={view.id}
                                      onOpen={() => onOpen(view)}
                                      projection={null}
                                      selected={selected?.id === view.id}
                                      view={view}
                                  />
                              ))
                            : null}
                    </DataTable>
                </div>
            </Frame.Panel>
            {active.length === 0 ? null : (
                <Frame.Footer className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground text-app-label">{copy.sections.active}</span>
                    {active.some((view) => !view.comparable) ? (
                        <span className="text-muted-foreground text-app-caption">{copy.kpi.noRate}</span>
                    ) : null}
                    <span className="ms-auto flex items-center gap-4">
                        <span className="dash-figure text-app-label font-medium">
                            {saved === null ? "–" : format(saved, ledger.currency)}
                        </span>
                        <span className="dash-figure text-muted-foreground text-app-label">
                            {target === null ? "–" : format(target, ledger.currency)}
                        </span>
                    </span>
                </Frame.Footer>
            )}
        </Frame>
    );
}

function NewGoal() {
    const { newGoal } = useIntlayer("dashboard-goals");
    const { open } = useGoalFlows();
    return (
        <Button data-goal-new onClick={() => open({ kind: "create" })}>
            <Glyph icon={Add01Icon} size={16} />
            {newGoal}
        </Button>
    );
}

function EmptyGoals({ kept, month }: { kept: number; month: string }) {
    const { ledger } = useDashboard();
    const { empty } = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const names = useMonthNames();
    const nudge = nudgePlan(kept, decimalsFor(ledger.currency));
    return (
        <section className="rounded-app-lg mt-2 flex w-full max-w-xl flex-col border border-dashed px-8 py-10">
            <h2 className="text-app-heading font-semibold">{empty.title}</h2>
            <p className="text-muted-foreground text-app-label mt-1.5 max-w-sm leading-5">{empty.line}</p>
            {kept > 0 ? (
                <dl className="mt-6 flex flex-col border-t">
                    <div className="text-app-label flex h-9 items-center justify-between gap-3 border-b">
                        <dt className="text-muted-foreground">{empty.keptIn({ month: names.month(month) })}</dt>
                        <dd className="dash-figure">{format(kept, ledger.currency)}</dd>
                    </div>
                    <div className="text-app-label flex h-9 items-center justify-between gap-3 border-b">
                        <dt className="text-muted-foreground">{empty.couldGo({ percent: String(NUDGE_PERCENT) })}</dt>
                        <dd className="dash-figure text-app-income">
                            {empty.putAway({ amount: format(nudge.monthly, ledger.currency) })}
                        </dd>
                    </div>
                    <div className="text-app-label flex h-9 items-center justify-between gap-3">
                        <dt className="text-muted-foreground">{empty.inYear}</dt>
                        <dd className="dash-figure">{format(nudge.year, ledger.currency)}</dd>
                    </div>
                </dl>
            ) : null}
            <div className="mt-6">
                <NewGoal />
            </div>
        </section>
    );
}

function GoalsBody({ search, setSearch }: { search: GoalsSearch; setSearch: SetGoalsSearch }) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const docked = useDocked();
    const [expanded, setExpanded] = useState(false);
    const [step, setStep] = useState<{ dir: "next" | "prev"; id: string } | undefined>(undefined);
    const model = useGoalsModel();
    const { active, added, last, reached, summary } = model;
    const all = useMemo(() => [...active, ...reached], [active, reached]);
    const selected = goalFor(all, search.goal);
    const showReached = expanded || selected?.progress.reached === true;
    const rows = showReached ? all : active;
    const index = selected === null ? -1 : rows.findIndex((view) => view.id === selected.id);
    const projections = useMemo(
        () => new Map(active.map((view) => [view.id, projectedFinish(ledger, view)])),
        [active, ledger]
    );
    const empty = all.length === 0;

    // A goal deleted while open leaves its id in the URL; clear it so the next visit starts from the list.
    useOnChange([selected?.id], () => {
        if (search.goal !== undefined && goalFor(all, search.goal) === null) {
            setStep(undefined);
            setSearch({ goal: null }, { replace: true });
        }
    });

    const openRow = (view: GoalView) => {
        setStep(undefined);
        setSearch({ goal: view.id });
    };
    const stepPanel = (by: 1 | -1) => {
        if (rows.length < 2 || index === -1) {
            return;
        }
        const next = rows[(index + by + rows.length) % rows.length];
        if (next === undefined) {
            return;
        }
        // Leaving a reached goal opened by link would otherwise hide its group and drop it from the steps.
        if (selected?.progress.reached) {
            setExpanded(true);
        }
        setStep({ dir: by === 1 ? "next" : "prev", id: next.id });
        setSearch({ goal: next.id }, { replace: true });
    };
    const closePanel = () => {
        if (selected?.progress.reached) {
            setExpanded(true);
        }
        setStep(undefined);
        setSearch({ goal: null });
        // The sheet holds the page inert until it unmounts, so it returns focus itself; the dock is already clear.
        if (docked) {
            openerOf(selected?.id ?? null)?.focus();
        }
    };
    const position = index === -1 ? null : copy.panel.position({ at: String(index + 1), total: String(rows.length) });
    return (
        <main className="flex min-h-dvh min-w-0 items-start gap-4 px-4 pb-6 sm:px-6">
            <div className="@container flex min-h-dvh min-w-0 flex-1 flex-col">
                <PageBar title={copy.title}>{empty ? null : <NewGoal />}</PageBar>
                {empty ? (
                    <EmptyGoals kept={last.kept} month={last.month} />
                ) : (
                    <>
                        <Kpis income={last.income} summary={summary} />
                        {active.length === 0 ? null : (
                            <AddedChart
                                months={added.months}
                                needed={summary.monthly}
                                partial={added.partial}
                                targetPartial={summary.partial}
                            />
                        )}
                        <GoalsTable
                            active={active}
                            expanded={showReached}
                            onOpen={openRow}
                            onToggle={() => {
                                if (showReached && selected?.progress.reached === true) {
                                    setSearch({ goal: null });
                                }
                                setExpanded(!showReached);
                            }}
                            projections={projections}
                            reached={reached}
                            selected={selected}
                        />
                    </>
                )}
            </div>
            {empty ? null : (
                <GoalPanel
                    active={active}
                    docked={docked}
                    last={last}
                    onClose={closePanel}
                    onStep={index !== -1 && rows.length > 1 ? stepPanel : null}
                    openerOf={openerOf}
                    position={position}
                    row={selected}
                    step={step !== undefined && step.id === selected?.id ? step.dir : undefined}
                    summary={summary}
                />
            )}
        </main>
    );
}

export function GoalsScreen({ search, setSearch }: { search: GoalsSearch; setSearch: SetGoalsSearch }) {
    return (
        <GoalFlowsProvider>
            <GoalsBody search={search} setSearch={setSearch} />
        </GoalFlowsProvider>
    );
}
