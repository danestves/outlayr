import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import { Link } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Sheet } from "panelui-web/sheet";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useDateFormat, useMonthYear } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { SheetContent } from "@/components/ui/sheet-content";
import { viewTransition } from "@/lib/motion";

import { Dot, HistoryBars, useMonthNames } from "../budgets/parts";
import { useWide } from "../insights/use-wide";
import { PanelAside } from "../panel-aside";
import { PanelBar, useDockOpening, useDockedKeys } from "../recurring/dock";
import { GoalChartPlot } from "./chart";
import { useGoalFlows } from "./flow-context";
import {
    addMonths,
    contributions,
    goalChart,
    monthOf,
    monthlyAdded,
    pacePlan,
    projectedFinish,
    standingOf,
} from "./model";
import type { Contribution, GoalChart, GoalsSummary, GoalView, MonthAdded, PacePlan } from "./model";
import { BADGE, GoalBar, GoalMenu, GoalTile, PaceBadge, ReachedBadge, percentOf, useGoalMoney } from "./parts";

const PANEL_CHART = 350 / 140;
const RECENT_ROWS = 5;
const PERCENT = 100;
const TINT = "var(--color-app-tint)";
const INCOME = "var(--color-app-income)";
const SPEND = "var(--color-app-spend)";
const INK = "var(--color-app-ink)";

const clamp = (value: number) => Math.min(1, Math.max(0, value));

interface GoalDetail {
    added: MonthAdded[];
    chart: GoalChart | null;
    plan: PacePlan | null;
    rows: Contribution[];
}

interface LastMonth {
    income: number;
    kept: number;
    month: string;
}

function Section({ children, right, title }: { children: ReactNode; right?: ReactNode; title: ReactNode }) {
    return (
        <section className="mt-5 border-t pt-4">
            <div className="mb-1.5 flex items-baseline gap-2">
                <h2 className="text-app-label font-semibold">{title}</h2>
                {right ? (
                    <span className="dash-figure text-muted-foreground text-app-caption ms-auto">{right}</span>
                ) : null}
            </div>
            {children}
        </section>
    );
}

function PanelBody({
    children,
    frame,
    opening,
    step,
}: {
    children: ReactNode;
    frame: "docked" | "sheet";
    opening: boolean;
    step?: "next" | "prev";
}) {
    let motion = "";
    if (step) {
        motion = "app-step-in";
    } else if (opening) {
        motion = "app-rise-in";
    }
    if (frame === "docked") {
        return (
            <div className={`min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-2 ${motion}`} data-step={step}>
                {children}
            </div>
        );
    }
    return (
        <Sheet.Body className={`px-5 pt-4 pb-6 ${motion}`} data-step={step}>
            {children}
        </Sheet.Body>
    );
}

function Head({ note, view }: { note: ReactNode; view: GoalView }) {
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <GoalTile reached={view.progress.reached} />
            <div className="min-w-0">
                <b className="text-app-title block truncate font-semibold">{view.name}</b>
                <small className="text-muted-foreground text-app-caption block truncate">{note}</small>
            </div>
        </div>
    );
}

function PaceMeter({ label, share, tone, value }: { label: ReactNode; share: number; tone: string; value: string }) {
    return (
        <div className="text-app-label flex items-center gap-2.5">
            <span className="text-muted-foreground w-14 flex-none">{label}</span>
            <span className="bg-app-fill relative h-2 flex-1 overflow-hidden rounded-full">
                <i
                    className="block h-full rounded-full"
                    style={{ background: tone, width: `${clamp(share) * PERCENT}%` }}
                />
            </span>
            <span className="dash-figure w-16 flex-none text-end">{value}</span>
        </div>
    );
}

function Scenarios({ plan }: { plan: PacePlan }) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    return (
        <div className="mt-2">
            {plan.scenarios.map((scenario, index) => {
                let label: ReactNode = null;
                if (scenario.kind === "current") {
                    label = <small className="text-muted-foreground text-app-caption">{copy.panel.asNow}</small>;
                } else if (scenario.kind === "needed") {
                    label = <small className="text-muted-foreground text-app-caption">{copy.panel.needed}</small>;
                }
                let note: ReactNode = null;
                if (scenario.monthsLate > 0) {
                    note = (
                        <small className="text-app-spend text-app-caption block">
                            {copy.panel.lateMonths({ count: scenario.monthsLate })}
                        </small>
                    );
                } else if (scenario.kind === "needed") {
                    note = <small className="text-app-income text-app-caption block">{copy.panel.onTarget}</small>;
                }
                return (
                    <div
                        className="text-app-label flex items-center gap-2 border-t py-1.5 first:border-t-0"
                        key={`${scenario.kind}-${index}`}
                    >
                        <span className="dash-figure w-16 flex-none font-medium">
                            {format(scenario.amount, ledger.currency)}
                        </span>
                        {label}
                        <span className="ms-auto text-end">
                            <span className="dash-figure text-muted-foreground text-app-caption block">
                                {scenario.finishDay === null ? copy.panel.noDate : monthYear(scenario.finishDay)}
                            </span>
                            {note}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

function Pace({ plan }: { plan: PacePlan }) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const names = useMonthNames();
    const next = addMonths(monthOf(ledger.today), 1);
    const covered = plan.average >= plan.needed;
    return (
        <Section right={copy.panel.from({ month: names.short(next) })} title={copy.panel.ifYouAdd}>
            <div className="flex flex-col gap-1.5">
                <PaceMeter
                    label={copy.panel.needed}
                    share={plan.needed > 0 ? 1 : 0}
                    tone={INK}
                    value={format(plan.needed, ledger.currency)}
                />
                <PaceMeter
                    label={copy.panel.adding}
                    share={plan.needed > 0 ? plan.average / plan.needed : 0}
                    tone={covered ? INCOME : SPEND}
                    value={format(plan.average, ledger.currency)}
                />
            </div>
            {plan.extra > 0 ? (
                <p className="text-app-spend text-app-label mt-2">
                    {copy.panel.extra({ amount: format(plan.extra, ledger.currency) })}
                </p>
            ) : null}
            <Scenarios plan={plan} />
        </Section>
    );
}

function Contributions({ detail, view }: { detail: GoalDetail; view: GoalView }) {
    const copy = useIntlayer("dashboard-goals");
    const format = useGoalMoney();
    const date = useDateFormat();
    const { rows } = detail;
    return (
        <Section
            right={
                rows.length === 0
                    ? null
                    : copy.panel.contributionsOf({
                          shown: String(Math.min(RECENT_ROWS, rows.length)),
                          total: String(rows.length),
                      })
            }
            title={copy.contributions.title}
        >
            {rows.length === 0 ? (
                <p className="text-muted-foreground text-app-label py-2">
                    {copy.contributions.none({ date: date.full(view.startDay) })}
                </p>
            ) : (
                rows.slice(0, RECENT_ROWS).map((row) => (
                    <div className="flex items-center gap-2.5 border-b py-2 last:border-0" key={row.id}>
                        <div className="min-w-0 flex-1">
                            <b className="text-app-label block truncate font-medium">{row.from}</b>
                            <small className="text-muted-foreground text-app-caption block truncate">
                                {date.day(row.day)}
                            </small>
                        </div>
                        <span className="dash-figure text-app-income text-app-label">
                            {format(row.added, view.account.currency, "always")}
                        </span>
                    </div>
                ))
            )}
        </Section>
    );
}

function GoalBody({
    detail,
    frame,
    opening,
    step,
    view,
}: {
    detail: GoalDetail;
    frame: "docked" | "sheet";
    opening: boolean;
    step?: "next" | "prev";
    view: GoalView;
}) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    const names = useMonthNames();
    const { reached } = view.progress;
    const expected = view.progress.standing?.expected;
    const even = expected !== undefined && view.target > 0 ? expected / view.target : null;
    const pacePercent = even === null ? null : Math.round(even * PERCENT);
    const { plan } = detail;
    const current = plan?.scenarios[0] ?? null;
    const atRate =
        plan !== null && current !== null && current.finishDay !== null && plan.average > 0
            ? copy.panel.atRate({
                  amount: format(plan.average, ledger.currency),
                  month: monthYear(current.finishDay),
              })
            : null;
    const note = view.targetDay
        ? `${view.account.name}, ${copy.detail.byMonth({ month: monthYear(view.targetDay) }).value}`
        : view.account.name;
    const bars = detail.added.map((month) => ({
        key: month.month,
        label: names.short(month.month).slice(0, 1),
        spent: month.added,
    }));
    const sameCurrency = view.account.currency === ledger.currency;
    const toGo = view.savedCurrency === view.targetCurrency ? view.progress.remaining : null;
    let toGoNote: ReactNode = "–";
    if (toGo !== null) {
        toGoNote = copy.panel.toGo({ amount: format(toGo, view.savedCurrency) });
    }
    return (
        <PanelBody frame={frame} opening={opening} step={step}>
            <Head note={note} view={view} />
            <p className="mt-3 flex items-baseline gap-1.5">
                <span className="dash-figure text-app-figure font-semibold">
                    {format(view.saved, view.savedCurrency)}
                </span>
                <span className="text-muted-foreground text-app-label">
                    {copy.detail.ofTarget({ amount: format(view.target, view.targetCurrency) })}
                </span>
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
                {reached ? <ReachedBadge /> : <PaceBadge standing={standingOf(view)} />}
                <span className="text-muted-foreground text-app-caption">
                    {plan === null
                        ? toGoNote
                        : copy.panel.toGoNeeds({
                              amount: format(view.progress.remaining, ledger.currency),
                              monthly: format(plan.needed, ledger.currency),
                          })}
                </span>
            </p>
            <Section title={copy.chart.progress}>
                <GoalBar even={even} reached={reached} value={view.progress.fraction} />
                <div className="text-muted-foreground text-app-caption mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                        {copy.columns.saved}{" "}
                        <b className="dash-figure text-foreground font-medium">{percentOf(view)}%</b>
                    </span>
                    {pacePercent === null ? null : (
                        <span>
                            {copy.chart.pace} <b className="dash-figure text-foreground font-medium">{pacePercent}%</b>
                        </span>
                    )}
                    <span>
                        {copy.panel.started}{" "}
                        <b className="dash-figure text-foreground font-medium">{monthYear(view.startDay)}</b>
                    </span>
                </div>
            </Section>
            {detail.chart === null ? (
                <Section title={copy.panel.savedOverTime}>
                    <p className="text-muted-foreground text-app-label py-2">{copy.chart.noRate}</p>
                </Section>
            ) : (
                <Section right={atRate} title={copy.panel.savedOverTime}>
                    <GoalChartPlot chart={detail.chart} ratio={PANEL_CHART} view={view} />
                </Section>
            )}
            {plan === null ? null : <Pace plan={plan} />}
            <Section
                right={
                    plan === null
                        ? null
                        : copy.panel.avgNeeds({
                              average: format(plan.average, ledger.currency),
                              needed: format(plan.needed, ledger.currency),
                          })
                }
                title={copy.panel.addedMonth}
            >
                <HistoryBars
                    animate
                    bars={bars}
                    color={reached ? INCOME : TINT}
                    height={84}
                    limit={sameCurrency ? (plan?.needed ?? null) : null}
                    limitLine
                    selected={bars.length - 1}
                />
            </Section>
            <Contributions detail={detail} view={view} />
        </PanelBody>
    );
}

function GoalFoot({ view }: { view: GoalView }) {
    const copy = useIntlayer("dashboard-goals");
    const { open } = useGoalFlows();
    return (
        <div className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
            {view.progress.reached ? null : (
                <Button onClick={() => open({ goalId: view.id, kind: "add" })} size="sm">
                    <Glyph icon={Add01Icon} size={15} />
                    {copy.menu.addMoney}
                </Button>
            )}
            <Button onClick={() => open({ goalId: view.id, kind: "edit" })} size="sm" variant="outline">
                <Glyph icon={PencilEdit01Icon} className="text-muted-foreground" size={15} />
                {copy.menu.edit}
            </Button>
            <span className="ms-auto flex items-center gap-1">
                <Button
                    nativeButton={false}
                    render={
                        <Link
                            params={{ goalId: view.id }}
                            to="/goals/$goalId"
                            viewTransition={viewTransition("push-left")}
                        />
                    }
                    size="sm"
                    variant="outline"
                >
                    <Glyph icon={ArrowUpRight01Icon} className="text-muted-foreground" size={15} />
                    {copy.panel.fullPage}
                </Button>
                <GoalMenu view={view} />
            </span>
        </div>
    );
}

function SummaryBar() {
    const { panel } = useIntlayer("dashboard-goals");
    return (
        <div className="text-muted-foreground text-app-caption flex h-12 shrink-0 items-center border-b px-4">
            {panel.all}
        </div>
    );
}

function SummaryBody({
    active,
    last,
    summary,
}: {
    active: readonly GoalView[];
    last: LastMonth;
    summary: GoalsSummary;
}) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    const names = useMonthNames();
    const needed = summary.monthly;
    const { kept } = last;
    const free = Math.max(0, kept - needed);
    const covered = kept >= needed;
    const scale = Math.max(kept, needed, 1);
    const segments = summary.needs.flatMap(({ account, monthly }) =>
        monthly > 0 ? [{ color: account.look.color ?? TINT, id: account.id, width: (monthly / scale) * PERCENT }] : []
    );
    const upcoming = summary.upcoming.slice(0, 4);
    return (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-2">
            <div className="flex min-w-0 items-center gap-2.5">
                <GoalTile />
                <div className="min-w-0">
                    <b className="text-app-title block font-semibold">{copy.kpi.toGo}</b>
                    <small className="text-muted-foreground text-app-caption block">
                        {copy.panel.counts({
                            active: String(summary.active.length),
                            reached: String(summary.reached.length),
                        })}
                    </small>
                </div>
            </div>
            <p className="dash-figure text-app-figure mt-3 font-semibold">{format(summary.toGo, ledger.currency)}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
                {summary.partial ? (
                    <span className="text-muted-foreground text-app-caption">{copy.kpi.noRate}</span>
                ) : (
                    <Badge className={BADGE} dot variant={covered ? "success" : "destructive"}>
                        {covered
                            ? copy.panel.covered
                            : copy.panel.short({ amount: format(needed - kept, ledger.currency) })}
                    </Badge>
                )}
                <span className="text-muted-foreground text-app-caption">
                    {copy.panel.neededKept({
                        needed: format(needed, ledger.currency),
                        kept: format(kept, ledger.currency),
                        month: names.month(last.month),
                    })}
                </span>
            </p>
            <Section title={copy.panel.capacity}>
                <div className="bg-app-fill flex h-2.5 overflow-hidden rounded-full">
                    {segments.map((segment) => (
                        <i
                            className="block h-full flex-none"
                            key={segment.id}
                            style={{ background: segment.color, width: `${segment.width}%` }}
                        />
                    ))}
                    {free > 0 ? <i className="block h-full flex-1" /> : null}
                </div>
                <div className="text-muted-foreground text-app-caption mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                    <span>
                        {copy.panel.needed}{" "}
                        <b className="dash-figure text-foreground font-medium">{format(needed, ledger.currency)}</b>
                    </span>
                    <span>
                        {copy.panel.kept}{" "}
                        <b className="dash-figure text-foreground font-medium">{format(kept, ledger.currency)}</b>
                    </span>
                    <span>
                        {copy.panel.free}{" "}
                        <b className={`dash-figure font-medium ${free > 0 ? "text-app-income" : "text-foreground"}`}>
                            {format(free, ledger.currency)}
                        </b>
                    </span>
                </div>
            </Section>
            <Section right={format(needed, ledger.currency)} title={copy.panel.neededAMonth}>
                {summary.needs.length === 0 ? (
                    <p className="text-muted-foreground text-app-label py-2">
                        {summary.partial ? copy.kpi.noRate : copy.kpi.activeNone}
                    </p>
                ) : (
                    summary.needs.map(({ account, monthly }) => {
                        const goalNames = active
                            .filter((view) => view.account.id === account.id && view.comparable)
                            .map((view) => view.name)
                            .join(", ");
                        return (
                            <div className="text-app-label flex h-8 items-center gap-2.5 border-t" key={account.id}>
                                <Dot color={account.look.color ?? TINT} />
                                <span className="min-w-0 flex-1 truncate">
                                    {account.name}
                                    {goalNames === "" ? null : (
                                        <span className="text-muted-foreground"> · {goalNames}</span>
                                    )}
                                </span>
                                <span className="dash-figure text-app-label flex-none">
                                    {monthly === 0 ? copy.panel.none : format(monthly, ledger.currency)}
                                </span>
                            </div>
                        );
                    })
                )}
            </Section>
            <Section title={copy.panel.nextDates}>
                {upcoming.length === 0 ? (
                    <p className="text-muted-foreground text-app-label py-2">{copy.panel.noDate}</p>
                ) : (
                    upcoming.map(({ day, view }) => (
                        <div className="text-app-label flex h-8 items-center gap-2.5 border-t" key={view.id}>
                            <span className="dash-figure text-muted-foreground text-app-caption w-16 flex-none">
                                {monthYear(day)}
                            </span>
                            <span className="min-w-0 flex-1 truncate">{view.name}</span>
                        </div>
                    ))
                )}
            </Section>
            <Section title={copy.sections.reached}>
                {summary.reached.length === 0 ? (
                    <p className="text-muted-foreground text-app-label py-2">{copy.kpi.reachedNone}</p>
                ) : (
                    summary.reached.map((view) => (
                        <div className="text-app-label flex h-8 items-center gap-2.5 border-t" key={view.id}>
                            <span className="dash-figure text-muted-foreground text-app-caption w-16 flex-none">
                                {view.targetDay === null ? copy.panel.noDate : monthYear(view.targetDay)}
                            </span>
                            <span className="min-w-0 flex-1 truncate">{view.name}</span>
                            <span className="dash-figure text-app-label flex-none">
                                {format(view.saved, view.savedCurrency)}
                            </span>
                        </div>
                    ))
                )}
            </Section>
        </div>
    );
}

function SummaryFoot() {
    const copy = useIntlayer("dashboard-goals");
    const { open } = useGoalFlows();
    return (
        <div className="flex items-center border-t px-5 py-3">
            <Button onClick={() => open({ kind: "create" })} size="sm" variant="outline">
                <Glyph icon={Add01Icon} className="text-muted-foreground" size={15} />
                {copy.newGoal}
            </Button>
        </div>
    );
}

function usePanelDetail(view: GoalView | null) {
    const { ledger } = useDashboard();
    return useMemo(() => {
        if (view === null) {
            return null;
        }
        const added = monthlyAdded(ledger, view);
        const chart = view.comparable ? goalChart(ledger, view, projectedFinish(ledger, view)?.day ?? null) : null;
        return { added, chart, plan: pacePlan(ledger, view), rows: contributions(ledger, view) };
    }, [ledger, view]);
}

export function GoalPanel({
    active,
    docked,
    last,
    onClose,
    onStep,
    openerOf,
    position,
    row,
    step,
    summary,
}: {
    active: readonly GoalView[];
    docked: boolean;
    last: LastMonth;
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    /** The row that opened the panel, or the list itself, for the sheet to hand focus back to. */
    openerOf: (id: string) => HTMLElement | null;
    position: ReactNode;
    row: GoalView | null;
    step?: "next" | "prev";
    summary: GoalsSummary;
}) {
    const wide = useWide();
    const animate = useDockOpening(row?.id ?? null);
    const surface = useRef<HTMLElement>(null);
    useDockedKeys({ active: docked && row !== null, onClose, onStep, surface });
    // The sheet slides out after the row clears, and it should carry the row with it.
    const [shown, setShown] = useState(row);
    if (row !== null && row !== shown) {
        setShown(row);
    }
    const detail = usePanelDetail(shown);
    if (summary.active.length === 0 && summary.reached.length === 0) {
        return null;
    }
    if (docked && row === null) {
        return (
            <PanelAside animate={false} slotRef={surface}>
                <SummaryBar />
                <SummaryBody active={active} last={last} summary={summary} />
                <SummaryFoot />
            </PanelAside>
        );
    }
    if (shown === null || detail === null) {
        return null;
    }
    const body = (
        <GoalBody
            detail={detail}
            frame={docked ? "docked" : "sheet"}
            key={shown.id}
            opening={animate}
            step={step}
            view={shown}
        />
    );
    if (docked) {
        return (
            <PanelAside animate={false} slotRef={surface}>
                <PanelBar docked onClose={onClose} onStep={onStep} position={position} title={shown.name} />
                {body}
                <GoalFoot view={shown} />
            </PanelAside>
        );
    }
    return (
        <Sheet
            onOpenChange={(open) => (open ? undefined : onClose())}
            open={row !== null}
            side={wide ? "right" : "bottom"}
        >
            <SheetContent
                className={wide ? "sm:w-[min(24rem,calc(100vw-2*var(--sheet-gap)))]" : undefined}
                finalFocus={() => openerOf(shown.id)}
                showClose={false}
                showGrabber={false}
                size={wide ? "auto" : "full"}
            >
                <PanelBar docked={false} onClose={onClose} onStep={onStep} position={position} title={shown.name} />
                {body}
                <GoalFoot view={shown} />
            </SheetContent>
        </Sheet>
    );
}
