import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import { Cell, DataTable } from "@/components/dashboard/accounts/accounts-screen";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { accountRows } from "@/components/dashboard/accounts/model";
import { useChartRatio } from "@/components/dashboard/accounts/parts";
import { useMonthShort } from "@/components/dashboard/accounts/worth-chart";
import { useDateFormat, useMonthYear } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { viewTransition } from "@/lib/motion";

import { GOAL_CHART_RATIO, GoalChartLegend, GoalChartPlot } from "./chart";
import { useGoalFlows } from "./flow-context";
import { GoalFlowsProvider } from "./goal-flows";
import { averageAdded, goalViews, neededPerMonth, standingOf } from "./model";
import type { Contribution, GoalChart, GoalView, MonthAdded, PacePlan } from "./model";
import { GoalBar, GoalMenu, GoalTile, PaceBadge, ReachedBadge, percentOf, useGoalMoney } from "./parts";
import { Pace, Section, useGoalDetail } from "./shared";

function useGoalView(goalId: string) {
    const { ledger, overview } = useDashboard();
    return useMemo(
        () =>
            goalViews(ledger, accountRows(ledger, overview)).find(
                (each) => each.id.toLowerCase() === goalId.toLowerCase()
            ) ?? null,
        [goalId, ledger, overview]
    );
}

function DetailBar({ view }: { view: GoalView }) {
    const copy = useIntlayer("dashboard-goals");
    const { back, detail, menu } = copy;
    const { open } = useGoalFlows();
    const monthYear = useMonthYear();
    const { reached } = view.progress;
    const note = view.targetDay
        ? `${view.account.name}, ${detail.byMonth({ month: monthYear(view.targetDay) }).value}`
        : view.account.name;
    return (
        <div className="flex min-h-16 flex-wrap items-center gap-2 py-3">
            <Button
                aria-label={back.value}
                className="text-muted-foreground size-7.5"
                nativeButton={false}
                render={
                    <Link
                        search={{ goal: view.id }}
                        to="/goals"
                        viewTransition={viewTransition("push-left", { back: true })}
                    />
                }
                size="icon"
                variant="outline"
            >
                <Glyph icon={ArrowLeft01Icon} size={16} />
            </Button>
            <GoalTile reached={reached} />
            <div className="me-auto min-w-0">
                <h1 className="text-app-heading truncate font-semibold">{view.name}</h1>
                <p className="text-muted-foreground text-app-label truncate">{note}</p>
            </div>
            {reached ? <ReachedBadge /> : <PaceBadge standing={standingOf(view)} />}
            {reached ? null : (
                <Button onClick={() => open({ goalId: view.id, kind: "add" })}>
                    <Glyph icon={Add01Icon} size={16} />
                    {menu.addMoney}
                </Button>
            )}
            <Button onClick={() => open({ goalId: view.id, kind: "edit" })} variant="outline">
                <Glyph icon={PencilEdit01Icon} className="text-muted-foreground" size={16} />
                {menu.edit}
            </Button>
            <GoalMenu view={view} />
        </div>
    );
}

function Summary({ view }: { view: GoalView }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    const needed = neededPerMonth(ledger, view);
    const { reached } = view.progress;
    const expected = view.progress.standing?.expected;
    const even = expected !== undefined && view.target > 0 ? expected / view.target : null;
    const pacePercent = even === null ? null : Math.round(even * 100);
    return (
        <div>
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="dash-figure text-app-figure font-semibold">
                    {format(view.saved, view.savedCurrency)}
                </span>
                <span className="text-muted-foreground text-app-label">
                    {copy.detail.ofTarget({ amount: format(view.target, view.targetCurrency) })}
                </span>
                {view.comparable ? (
                    <span className="dash-figure text-muted-foreground text-app-label">{percentOf(view)}%</span>
                ) : null}
            </p>
            {view.comparable ? (
                <GoalBar className="mt-2" even={even} reached={reached} value={view.progress.fraction} />
            ) : null}
            <div className="text-muted-foreground text-app-caption mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {view.comparable ? (
                    <span>
                        {copy.columns.saved}{" "}
                        <b className="dash-figure text-foreground font-medium">{percentOf(view)}%</b>
                    </span>
                ) : null}
                {pacePercent === null ? null : (
                    <span>
                        {copy.chart.pace} <b className="dash-figure text-foreground font-medium">{pacePercent}%</b>
                    </span>
                )}
                <span>
                    {copy.panel.started}{" "}
                    <b className="dash-figure text-foreground font-medium">{monthYear(view.startDay)}</b>
                </span>
                {needed === null ? null : (
                    <span>
                        {copy.panel.neededAMonth}{" "}
                        <b className="dash-figure text-foreground font-medium">{format(needed, ledger.currency)}</b>
                    </span>
                )}
            </div>
        </div>
    );
}

function ChartSection({ chart, plan, view }: { chart: GoalChart; plan: PacePlan | null; view: GoalView }) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    const ratio = useChartRatio(GOAL_CHART_RATIO);
    const { reached } = view.progress;
    const current = plan?.scenarios[0] ?? null;
    const atRate =
        plan !== null && current !== null && current.finishDay !== null && plan.average > 0
            ? copy.panel.atRate({
                  amount: format(plan.average, ledger.currency),
                  month: monthYear(current.finishDay),
              })
            : null;
    return (
        <Section
            right={reached ? copy.chart.reachedNote : atRate}
            title={reached ? copy.chart.reachedTitle : copy.chart.title}
        >
            <GoalChartPlot chart={chart} ratio={ratio} view={view} />
            {reached ? null : (
                <div className="mt-2">
                    <GoalChartLegend projected={chart.projectedDay} />
                </div>
            )}
        </Section>
    );
}

function ContributionsTable({ rows, view }: { rows: readonly Contribution[]; view: GoalView }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const date = useDateFormat();
    const monthYear = useMonthYear();
    const short = useMonthShort();
    const { currency } = view.account;
    const total = rows.reduce((sum, row) => sum + row.added, 0);
    const since =
        view.startDay.slice(0, 4) === ledger.today.slice(0, 4) ? short(view.startDay) : monthYear(view.startDay);
    return (
        <Section
            right={rows.length > 0 ? copy.contributions.since({ amount: format(total, currency), month: since }) : null}
            title={copy.contributions.title}
        >
            {rows.length === 0 ? (
                <p className="text-muted-foreground text-app-label py-2">
                    {copy.contributions.none({ date: date.full(view.startDay) })}
                </p>
            ) : (
                <DataTable
                    head={[copy.columns.date, copy.columns.from, copy.columns.added, copy.columns.balance]}
                    numbers={0}
                >
                    {rows.map((row) => (
                        <Table.Row key={row.id}>
                            <Cell className="dash-figure text-muted-foreground text-app-label">
                                {date.day(row.day)}
                            </Cell>
                            <Cell className="text-muted-foreground text-app-label max-w-55 truncate">{row.from}</Cell>
                            <Cell className="dash-figure text-app-income text-app-label">
                                {format(row.added, currency, "always")}
                            </Cell>
                            <Cell className="dash-figure text-app-body font-medium">
                                {format(row.balance, currency)}
                            </Cell>
                        </Table.Row>
                    ))}
                </DataTable>
            )}
        </Section>
    );
}

function MonthlyTable({ months, view }: { months: readonly MonthAdded[]; view: GoalView }) {
    const copy = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    return (
        <Section
            right={
                <>
                    {copy.monthly.average} {format(averageAdded(months), view.account.currency)}
                </>
            }
            title={copy.monthly.title}
        >
            <DataTable head={[copy.monthly.month, copy.columns.added]} numbers={0}>
                {months.toReversed().map((month) => (
                    <Table.Row key={month.month}>
                        <Cell
                            className={`text-app-label ${month.current ? "text-foreground font-medium" : "text-muted-foreground"}`}
                        >
                            {monthYear(`${month.month}-15`)}
                        </Cell>
                        <Cell className={`dash-figure text-app-label text-end ${month.current ? "font-medium" : ""}`}>
                            {format(month.added, view.account.currency)}
                        </Cell>
                    </Table.Row>
                ))}
            </DataTable>
        </Section>
    );
}

function NotFound() {
    const { back, detail, title } = useIntlayer("dashboard-goals");
    return (
        <main className="min-w-0 px-4 pb-5 sm:px-6">
            <PageBar title={title} />
            <p className="text-muted-foreground text-app-body py-6">
                {detail.notFound}{" "}
                <Link
                    className="text-foreground underline"
                    to="/goals"
                    viewTransition={viewTransition("push-left", { back: true })}
                >
                    {back}
                </Link>
            </p>
        </main>
    );
}

function DetailPage({ goalId }: { goalId: string }) {
    const copy = useIntlayer("dashboard-goals");
    const view = useGoalView(goalId);
    const detail = useGoalDetail(view);
    if (!view || !detail) {
        return <NotFound />;
    }
    const { added, chart, plan, rows } = detail;
    return (
        <main className="@container flex min-h-dvh min-w-0 flex-col px-4 pb-5 sm:px-6">
            <DetailBar view={view} />
            <div className="app-rise-in">
                <Summary view={view} />
                {chart === null ? (
                    <Section title={copy.panel.savedOverTime}>
                        <p className="text-muted-foreground text-app-label py-2">{copy.chart.noRate}</p>
                    </Section>
                ) : (
                    <ChartSection chart={chart} plan={plan} view={view} />
                )}
                {plan === null ? null : <Pace plan={plan} />}
                <div className="grid gap-x-6 @4xl:grid-cols-2">
                    <ContributionsTable rows={rows} view={view} />
                    <MonthlyTable months={added} view={view} />
                </div>
            </div>
        </main>
    );
}

export function GoalDetail({ goalId }: { goalId: string }) {
    return (
        <GoalFlowsProvider>
            <DetailPage goalId={goalId} />
        </GoalFlowsProvider>
    );
}
