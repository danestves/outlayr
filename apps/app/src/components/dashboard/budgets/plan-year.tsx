import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { monthKey } from "@outlayr/money/year-plan";
import type { YearProjection } from "@outlayr/money/year-plan";
import { useLayoutMirror } from "@outlayr/shared/lifecycle";
import { Link, useSearch } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { useState, useId, useRef, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Empty } from "@/components/dashboard/home/empty";
import { useWholeMoney } from "@/components/dashboard/home/format";
import { heatColumnWidth } from "@/components/dashboard/insights/heat";
import type { HeatLayout } from "@/components/dashboard/insights/heat";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { periodKindOf } from "@/lib/dashboard-series-period";
import { viewTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { BudgetFlowsProvider } from "./budget-flows";
import { useBudgetFlows } from "./flow-context";
import { BADGE, Stepper, useMoney } from "./parts";
import { cellValueOf, isEmptyValue, shadeOf, shadeTint } from "./plan-heat";
import type { Shade } from "./plan-heat";
import { periodKeyOfMonth, useYearPlan } from "./plan-model";
import type { PlanCategoryMeta, PlanGoalMeta, YearPlan } from "./plan-model";
import { usePlanMonths, usePlanName } from "./plan-parts";

const MONTHS = 12;
const CHART_HEIGHT = 136;
const ZERO_LINE = 102;
const BAR_REACH = 76;
const DEFICIT_REACH = 18;
const MIN_BAR = 3;
const HALF = 0.5;

const LAYOUT: HeatLayout = { first: 208, minWidth: 1120, trailing: [96] };
/** Cents add two glyphs per amount, so a month column must still fit `$12,345.67` beside its padding. */
/** Under `sm` the label column gives its width back to the months rather than crowd them off. */
const NARROW_FIRST = 132;
const NARROW = "(width < 40rem)";
/** A visible chart label longer than this would clip digits, so the bar reads compact instead. */
const CHART_LABEL_LIMIT = 6;

const PINNED = "bg-card sticky left-0 z-10";
const HEAD = "text-muted-foreground text-app-micro h-10 px-2 font-medium";
const CELL = "h-9 px-2 align-middle";
const NUM = "dash-figure text-app-label whitespace-nowrap text-right";
const MONTH = "overflow-hidden px-2 text-ellipsis";
const TRAILING = "pe-2";
const CURRENT_EDGE = "border-x border-app-tint/30";
const DASH = "-";
/** A tint alone is not a status cue, so an over-plan cell also carries a spend-toned underline. */
const OVER_CUE = "inset 0 -2px 0 var(--color-app-spend)";

function subscribeNarrow(onChange: () => void) {
    const query = window.matchMedia(NARROW);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

const narrowNow = () => window.matchMedia(NARROW).matches;

function useNarrowLabels() {
    return useSyncExternalStore(subscribeNarrow, narrowNow, () => false);
}

const barFill = (zero: boolean, short: boolean) => {
    if (zero) {
        return "var(--color-app-strong)";
    }
    return short ? "var(--color-app-spend)" : "var(--color-app-income)";
};

const barInk = (short: boolean) => (short ? "var(--color-app-spend)" : "var(--color-muted-foreground)");

/** The year the plan reads: from `period` when it names one, the running year otherwise. */
export function usePlanYear() {
    const { ledger, setFilters } = useDashboard();
    const raw = useSearch({ from: "/_account/_app", select: (search) => search.period });
    const current = Number(ledger.today.slice(0, 4));
    const earliest = ledger.rows.reduce((first, row) => (row.day < first ? row.day : first), ledger.today);
    // A method call inside Math.min's arguments here crashes the compiler's
    // codegen (babel-plugin-react-compiler 1.0.0).
    const earliestYear = Number(earliest.slice(0, 4));
    const first = Math.min(current, earliestYear);
    const last = current + 1;
    const kind = raw === undefined ? null : periodKindOf(raw);
    const asked = raw !== undefined && kind !== null ? Number(raw.slice(0, 4)) : current;
    const year = Math.min(last, Math.max(first, asked));
    const go = (next: number) => setFilters({ period: next === current ? null : String(next) });
    return { canNext: year < last, canPrev: year > first, current, go, year };
}

export function PlanCrumbs({ back, children, parent }: { back: ReactNode; children: ReactNode; parent: ReactNode }) {
    return (
        <span className="flex min-w-0 items-center gap-2">
            {back}
            {parent}
            <Glyph icon={ArrowRight01Icon} className="text-muted-foreground flex-none" size={14} />
            {children}
        </span>
    );
}

export const BACK = "text-muted-foreground size-7.5";
export const PARENT = "text-muted-foreground hover:text-foreground text-app-label font-normal";

function YearBar({ year }: { year: ReturnType<typeof usePlanYear> }) {
    const plan = useIntlayer("dashboard-budgets-plan");
    const { title } = useIntlayer("dashboard-budgets");
    return (
        <PageBar
            title={
                <PlanCrumbs
                    back={
                        <Button
                            aria-label={title.value}
                            className={BACK}
                            nativeButton={false}
                            render={
                                <Link
                                    search={(prev) => ({ ...prev, period: undefined })}
                                    to="/budgets"
                                    viewTransition={viewTransition("push-left", { back: true })}
                                />
                            }
                            size="icon"
                            variant="outline"
                        >
                            <Glyph icon={ArrowLeft01Icon} size={16} />
                        </Button>
                    }
                    parent={
                        <Link
                            className={PARENT}
                            search={(prev) => ({ ...prev, period: undefined })}
                            to="/budgets"
                            viewTransition={viewTransition("push-left", { back: true })}
                        >
                            {title}
                        </Link>
                    }
                >
                    <span className="truncate">{plan.title}</span>
                </PlanCrumbs>
            }
        >
            <Stepper
                canNext={year.canNext}
                canPrev={year.canPrev}
                label={String(year.year)}
                next={plan.nextYear.value}
                onStep={(steps) => year.go(year.year + steps)}
                previous={plan.previousYear.value}
            />
        </PageBar>
    );
}

interface CategoryLine {
    category: PlanCategoryMeta;
    planned: readonly number[];
    total: number;
    values: readonly (number | null)[];
}

interface GoalLine {
    goal: PlanGoalMeta;
    total: number;
    values: readonly (number | null)[];
}

/** Every category of one side that the year touches, heaviest first. */
function categoryLines(plan: YearPlan, income: boolean): CategoryLine[] {
    const lines: CategoryLine[] = [];
    for (const category of plan.categories.values()) {
        if (category.income !== income) {
            continue;
        }
        const cells = plan.projection.months.map((month) => {
            const entry = month.categories.find((candidate) => candidate.categoryId === category.id);
            return { planned: entry?.planned ?? 0, value: cellValueOf(month.status, entry) };
        });
        if (cells.every((cell) => cell.value === null)) {
            continue;
        }
        lines.push({
            category,
            planned: cells.map((cell) => cell.planned),
            total: cells.reduce((sum, cell) => sum + (cell.value ?? 0), 0),
            values: cells.map((cell) => cell.value),
        });
    }
    return lines.sort((left, right) => right.total - left.total);
}

function goalLines(plan: YearPlan): GoalLine[] {
    const lines: GoalLine[] = [];
    for (const goal of plan.goals.values()) {
        const values = plan.projection.months.map(
            (month) => month.goals.find((entry) => entry.goalId === goal.id)?.amount ?? null
        );
        if (values.every((value) => value === null)) {
            continue;
        }
        lines.push({
            goal,
            total: values.reduce<number>((sum, value) => sum + (value ?? 0), 0),
            values,
        });
    }
    return lines;
}

/** The monthly figure a row names beside its label: the standing budget, or the plan of the month being read. */
function limitOf(plan: YearPlan, categoryId: string): number {
    const budget = plan.input.budgets.get(categoryId);
    if (budget !== undefined && budget > 0) {
        return budget;
    }
    const current = plan.projection.months.find((month) => month.status === "current");
    const planned = current?.categories.find((entry) => entry.categoryId === categoryId)?.planned ?? 0;
    if (planned > 0) {
        return planned;
    }
    const first = plan.projection.months
        .flatMap((month) => month.categories)
        .find((entry) => entry.categoryId === categoryId && entry.planned > 0);
    return first?.planned ?? 0;
}

interface CellStyle {
    background?: string;
    shade?: Shade | null;
    tone?: string;
}

/** Only a settled month compares against its plan; a forecast cell just repeats it. */
const statusOf = (shade: Shade | null, ahead: boolean, over: string, within: string) => {
    if (shade === null || ahead) {
        return null;
    }
    return shade.tone === "over" ? over : within;
};

interface MoneyTextProps {
    label: string | null;
    money: (value: number) => string;
    value: number | null;
}

function MoneyText({ label, money, value }: MoneyTextProps) {
    return (
        <>
            {isEmptyValue(value) ? DASH : money(value)}
            {label === null ? null : <span className="sr-only">{label}</span>}
        </>
    );
}

interface SectionRowProps {
    cell?: (index: number) => CellStyle;
    current?: number;
    faded?: readonly boolean[];
    id: string;
    label: ReactNode;
    /** Month cells read in whole units so twelve of them fit; the Year column and titles keep cents. */
    figure: (value: number) => string;
    money: (value: number) => string;
    onToggle?: () => void;
    open: boolean;
    total: number;
    values: readonly number[];
}

function SectionRow({
    cell,
    current,
    faded,
    figure,
    id,
    label,
    money,
    onToggle,
    open,
    total,
    values,
}: SectionRowProps) {
    const { grid } = useIntlayer("dashboard-budgets-plan");
    return (
        <tr className="border-border bg-card border-t font-semibold">
            <th className={cn(CELL, PINNED, "text-left")} scope="rowgroup">
                {onToggle ? (
                    <button
                        aria-controls={id}
                        aria-expanded={open}
                        className="flex w-full min-w-0 items-center gap-1.5 rounded-sm text-left hover:underline"
                        onClick={onToggle}
                        type="button"
                    >
                        <Glyph
                            icon={open ? ArrowDown01Icon : ArrowRight01Icon}
                            className="text-muted-foreground flex-none"
                            size={14}
                        />
                        <span className="truncate">{label}</span>
                    </button>
                ) : (
                    <span className="flex min-w-0 items-center gap-1.5">
                        <span aria-hidden className="size-3.5 flex-none" />
                        <span className="truncate">{label}</span>
                    </span>
                )}
            </th>
            {values.map((value, index) => {
                const style = cell?.(index);
                const shade = style?.shade ?? null;
                const over = shade?.tone === "over";
                const status = statusOf(shade, faded?.[index] ?? false, grid.overPlan.value, grid.withinPlan.value);
                return (
                    <td
                        className={cn(
                            NUM,
                            MONTH,
                            style?.tone,
                            faded?.[index] && "text-muted-foreground",
                            index === current && CURRENT_EDGE,
                            isEmptyValue(value) && "text-muted-foreground/60"
                        )}
                        key={index}
                        style={{ background: style?.background, boxShadow: over ? OVER_CUE : undefined }}
                        title={isEmptyValue(value) ? undefined : money(value)}
                    >
                        <MoneyText label={status} money={figure} value={value} />
                    </td>
                );
            })}
            <td className={cn(NUM, TRAILING, isEmptyValue(total) && "text-muted-foreground/60")}>
                {isEmptyValue(total) ? DASH : money(total)}
            </td>
        </tr>
    );
}

interface GridRowProps {
    color: string | null;
    current?: number;
    faded?: readonly boolean[];
    label: string;
    limit?: number;
    figure: (value: number) => string;
    money: (value: number) => string;
    total: number;
    values: readonly (number | null)[];
    cell?: (index: number) => CellStyle;
}

function GridRow({ cell, color, current, faded, figure, label, limit, money, total, values }: GridRowProps) {
    const { grid } = useIntlayer("dashboard-budgets-plan");
    return (
        <tr className="border-border border-t">
            <th className={cn(CELL, PINNED, "text-left font-medium")} scope="row">
                <span className="flex min-w-0 items-center gap-2">
                    <span
                        aria-hidden
                        className="size-2 flex-none rounded-full"
                        style={{ background: color ?? "var(--color-app-strong)" }}
                    />
                    <span className="truncate">{label}</span>
                    {limit !== undefined && limit > 0 ? (
                        <span className="dash-figure text-app-micro text-muted-foreground ms-1 flex-none">
                            {money(limit)}
                        </span>
                    ) : null}
                </span>
            </th>
            {values.map((value, index) => {
                const style = cell?.(index);
                const shade = style?.shade ?? null;
                const over = shade?.tone === "over";
                const status = statusOf(shade, faded?.[index] ?? false, grid.overPlan.value, grid.withinPlan.value);
                return (
                    <td
                        className={cn(
                            NUM,
                            MONTH,
                            faded?.[index] && "text-muted-foreground",
                            index === current && CURRENT_EDGE,
                            style?.tone,
                            over && "font-semibold",
                            isEmptyValue(value) && "text-muted-foreground/60"
                        )}
                        key={index}
                        style={{ background: style?.background, boxShadow: over ? OVER_CUE : undefined }}
                        title={isEmptyValue(value) ? undefined : money(value)}
                    >
                        <MoneyText label={status} money={figure} value={value} />
                    </td>
                );
            })}
            <td className={cn(NUM, TRAILING, isEmptyValue(total) && "text-muted-foreground/60")}>
                {isEmptyValue(total) ? DASH : money(total)}
            </td>
        </tr>
    );
}

/** The zero line and one growing bar a month, laid in the table's own columns so both agree on where a month starts. */
function LeftChartRow({
    compact,
    projection,
    whole,
}: {
    compact: (value: number) => string;
    projection: YearProjection;
    whole: (value: number) => string;
}) {
    const copy = useIntlayer("dashboard-budgets-plan");
    const names = usePlanMonths();
    const { months } = projection;
    // Surplus and deficit read against their own peak so one deep month cannot flatten the rest.
    let up = 1;
    let down = 1;
    for (const month of months) {
        if (month.left > HALF) {
            up = Math.max(up, month.left);
        } else if (month.left < -HALF) {
            down = Math.max(down, -month.left);
        }
    }
    return (
        <tr>
            <th
                aria-label={copy.grid.chartLabel({ year: projection.year }).value}
                className={cn(PINNED, "px-2 py-2 text-left align-top")}
                scope="row"
            >
                <p className="text-app-label truncate leading-4.5 font-medium">{copy.chart.title}</p>
                <p className="dash-figure text-app-micro text-muted-foreground mt-0.5 truncate">
                    {copy.grid.leftTotal({ amount: whole(projection.unassigned) })}
                </p>
            </th>
            {months.map((month, index) => {
                const short = month.left < -HALF;
                const zero = Math.abs(month.left) <= HALF;
                const ahead = month.status === "ahead";
                const fill = barFill(zero, short);
                const peak = short ? down : up;
                const reach = short ? DEFICIT_REACH : BAR_REACH;
                const height = zero ? MIN_BAR : Math.max((Math.abs(month.left) / peak) * reach, MIN_BAR);
                const top = short ? ZERO_LINE : ZERO_LINE - height;
                const full = whole(month.left);
                const label = full.length > CHART_LABEL_LIMIT ? compact(month.left) : full;
                let textTop = ZERO_LINE - 15;
                if (short) {
                    textTop = ZERO_LINE + height + 2;
                } else if (!zero) {
                    textTop = top - 15;
                }
                let background = fill;
                if (ahead) {
                    background = "transparent";
                } else if (short) {
                    background = `repeating-linear-gradient(180deg, ${fill} 0 3px, transparent 3px 6px)`;
                }
                return (
                    <td
                        className={cn("p-0", month.status === "current" && CURRENT_EDGE)}
                        key={month.key}
                        style={{ height: CHART_HEIGHT }}
                    >
                        <span className="sr-only">{`${names.month(month.key)}: ${full}`}</span>
                        <div aria-hidden className="relative w-full" style={{ height: CHART_HEIGHT }}>
                            <div className="border-border absolute inset-x-0 border-t" style={{ top: ZERO_LINE }} />
                            <div
                                className="absolute left-1/2 -translate-x-1/2"
                                style={{ height, top, width: "min(26px, 60%)" }}
                            >
                                <div
                                    className="app-column-grow h-full w-full rounded-sm"
                                    data-down={short || undefined}
                                    style={{
                                        animationDelay: `${index * 18}ms`,
                                        background,
                                        border: ahead ? `1px dashed ${fill}` : undefined,
                                        opacity: month.status === "current" ? 1 : 0.62,
                                    }}
                                />
                            </div>
                            <span
                                className="dash-figure text-app-micro absolute -inset-x-2 text-center whitespace-nowrap"
                                style={{ color: barInk(short), top: textTop }}
                            >
                                {label}
                            </span>
                        </div>
                    </td>
                );
            })}
            <td aria-hidden className={TRAILING} />
        </tr>
    );
}

function EmptyYear({ plan }: { plan: YearPlan }) {
    const { empty } = useIntlayer("dashboard-budgets-plan");
    const months = usePlanMonths();
    const { open } = useBudgetFlows();
    const first = monthKey(plan.projection.year, 0);
    return (
        <Frame className="mt-4 mb-5 min-w-0 flex-1">
            <Frame.Panel className="flex flex-1 flex-col divide-y-0">
                <Empty
                    action={
                        <Button onClick={() => open({ categoryId: null, income: false, kind: "plan", month: first })}>
                            <Glyph icon={Add01Icon} size={16} />
                            {empty.planFirst({ month: months.month(first) })}
                        </Button>
                    }
                    body={empty.yearLine}
                    kind="panel"
                    title={empty.yearTitle({ year: plan.projection.year })}
                />
            </Frame.Panel>
        </Frame>
    );
}

type SectionKey = "in" | "out" | "setAside";

function PlanGrid({ plan }: { plan: YearPlan }) {
    const copy = useIntlayer("dashboard-budgets-plan");
    const { months } = plan.projection;
    const planName = usePlanName();
    const names = usePlanMonths();
    const { ledger } = useDashboard();
    const { compact, whole } = useWholeMoney(ledger.currency);
    const money = useMoney();
    const narrow = useNarrowLabels();
    const layout: HeatLayout = {
        ...LAYOUT,
        first: narrow ? NARROW_FIRST : LAYOUT.first,
    };
    const [collapsed, setCollapsed] = useState<readonly SectionKey[]>([]);
    const id = useId();
    const toggle = (section: SectionKey) =>
        setCollapsed((list) => (list.includes(section) ? list.filter((each) => each !== section) : [...list, section]));
    const open = (section: SectionKey) => !collapsed.includes(section);
    const inLines = categoryLines(plan, true);
    const outLines = categoryLines(plan, false);
    const goals = goalLines(plan);
    const ahead = months.map((month) => month.status === "ahead");
    const outCell =
        (line: CategoryLine) =>
        (index: number): CellStyle => {
            const shade = shadeOf(line.values[index] ?? null, line.planned[index] ?? 0);
            return {
                background: shadeTint(shade, ahead[index]),
                shade,
            };
        };
    const outTotalCell = (index: number): CellStyle => {
        const month = months[index];
        if (!month) {
            return {};
        }
        const shade = shadeOf(month.out, month.outPlanned);
        return {
            background: shadeTint(shade, month.status === "ahead"),
            shade,
            tone: month.out > month.outPlanned + HALF ? "text-app-spend" : undefined,
        };
    };
    const currentIndex = months.findIndex((month) => month.status === "current");
    const currentMonth = currentIndex === -1 ? undefined : months[currentIndex];
    const nextMonth = currentIndex === -1 ? undefined : months[currentIndex + 1];
    const firstAhead = months.find((month) => month.status === "ahead");
    let projectedNote: ReactNode = null;
    if (currentMonth) {
        projectedNote =
            nextMonth?.status === "ahead"
                ? copy.grid.projectedAhead({ month: names.short(currentMonth.key), next: names.short(nextMonth.key) })
                : copy.grid.projected({ month: names.short(currentMonth.key) });
    } else if (firstAhead) {
        projectedNote = copy.grid.forecast({ month: names.short(firstAhead.key) });
    }
    const widths: readonly (number | string)[] = [
        layout.first,
        ...months.map(() => heatColumnWidth(layout, MONTHS)),
        ...layout.trailing,
    ];
    const label = copy.grid.label({ year: plan.projection.year }).value;
    const scroller = useRef<HTMLDivElement>(null);
    const anchor = useRef<HTMLTableCellElement>(null);
    const currentHead = useRef<HTMLTableCellElement>(null);
    // On a phone the table opens on the running month, past the pinned label column.
    useLayoutMirror([plan.projection.year, narrow], () => {
        if (!narrow) {
            return;
        }
        const node = scroller.current;
        const target = currentHead.current;
        const pinned = anchor.current;
        if (!node || !target || !pinned) {
            return;
        }
        node.scrollLeft = Math.max(target.offsetLeft - pinned.offsetWidth, 0);
    });
    return (
        <Frame className="mt-4 mb-5 min-w-0">
            <Frame.Panel className="divide-y-0 p-0">
                <div className="overflow-x-auto" ref={scroller}>
                    <div style={{ minWidth: layout.minWidth }}>
                        <table
                            aria-label={label}
                            className="text-app-body w-full table-fixed border-collapse"
                            data-rows-enter=""
                        >
                            <colgroup>
                                {widths.map((width, index) => (
                                    <col key={index} style={{ width }} />
                                ))}
                            </colgroup>
                            <thead>
                                <LeftChartRow compact={compact} projection={plan.projection} whole={whole} />
                                <tr>
                                    <th
                                        className={cn(PINNED, "text-app-label h-10 px-2 text-left font-semibold")}
                                        ref={anchor}
                                        scope="col"
                                    >
                                        {plan.projection.year}
                                    </th>
                                    {months.map((month) => (
                                        <th
                                            className={cn(
                                                HEAD,
                                                "text-right",
                                                month.status === "current" && "text-foreground font-semibold",
                                                month.status === "ahead" && "text-muted-foreground/70"
                                            )}
                                            key={month.key}
                                            ref={month.status === "current" ? currentHead : undefined}
                                            scope="col"
                                        >
                                            <span className="flex h-full flex-col items-end justify-center leading-none">
                                                <Link
                                                    className="hover:text-foreground rounded-sm hover:underline"
                                                    params={{ month: periodKeyOfMonth(month.key) }}
                                                    search={(prev) => prev}
                                                    to="/budgets/plan/$month"
                                                    viewTransition={viewTransition("push-left")}
                                                >
                                                    {names.short(month.key)}
                                                </Link>
                                                {month.status === "current" ? (
                                                    <span className="text-app-micro text-muted-foreground mt-0.5 font-normal">
                                                        {copy.columns.now}
                                                    </span>
                                                ) : null}
                                            </span>
                                        </th>
                                    ))}
                                    <th className={cn(HEAD, "text-right", TRAILING)} scope="col">
                                        {copy.columns.year}
                                    </th>
                                </tr>
                            </thead>
                            <tbody id={`${id}-in`}>
                                <SectionRow
                                    current={currentIndex}
                                    faded={ahead}
                                    id={`${id}-in`}
                                    label={copy.columns.in}
                                    figure={whole}
                                    money={money}
                                    onToggle={inLines.length > 0 ? () => toggle("in") : undefined}
                                    open={open("in")}
                                    total={plan.projection.totals.in}
                                    values={months.map((month) => month.in)}
                                />
                                {open("in")
                                    ? inLines.map((line) => (
                                          <GridRow
                                              color={line.category.color}
                                              current={currentIndex}
                                              faded={ahead}
                                              key={line.category.id}
                                              label={planName(line.category)}
                                              figure={whole}
                                              money={money}
                                              total={line.total}
                                              values={line.values}
                                          />
                                      ))
                                    : null}
                            </tbody>
                            <tbody id={`${id}-out`}>
                                <SectionRow
                                    cell={outTotalCell}
                                    current={currentIndex}
                                    faded={ahead}
                                    id={`${id}-out`}
                                    label={copy.columns.out}
                                    figure={whole}
                                    money={money}
                                    onToggle={outLines.length > 0 ? () => toggle("out") : undefined}
                                    open={open("out")}
                                    total={plan.projection.totals.out}
                                    values={months.map((month) => month.out)}
                                />
                                {open("out")
                                    ? outLines.map((line) => (
                                          <GridRow
                                              cell={outCell(line)}
                                              color={line.category.color}
                                              current={currentIndex}
                                              faded={ahead}
                                              key={line.category.id}
                                              label={planName(line.category)}
                                              limit={limitOf(plan, line.category.id)}
                                              figure={whole}
                                              money={money}
                                              total={line.total}
                                              values={line.values}
                                          />
                                      ))
                                    : null}
                            </tbody>
                            <tbody id={`${id}-set-aside`}>
                                <SectionRow
                                    current={currentIndex}
                                    faded={ahead}
                                    id={`${id}-set-aside`}
                                    label={copy.columns.setAside}
                                    figure={whole}
                                    money={money}
                                    onToggle={goals.length > 0 ? () => toggle("setAside") : undefined}
                                    open={open("setAside")}
                                    total={plan.projection.totals.setAside}
                                    values={months.map((month) => month.setAside)}
                                />
                                {open("setAside")
                                    ? goals.map((line) => (
                                          <GridRow
                                              color={null}
                                              current={currentIndex}
                                              faded={ahead}
                                              key={line.goal.id}
                                              label={line.goal.name}
                                              figure={whole}
                                              money={money}
                                              total={line.total}
                                              values={line.values}
                                          />
                                      ))
                                    : null}
                            </tbody>
                        </table>
                    </div>
                </div>
                <footer className="border-border flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t px-4 py-3">
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-muted-foreground text-app-label">{copy.grid.leftAtYearEnd}</span>
                        <span
                            className={cn(
                                "dash-figure text-app-figure font-semibold",
                                plan.projection.unassigned < 0 && "text-app-spend"
                            )}
                        >
                            {money(plan.projection.unassigned)}
                        </span>
                        {plan.projection.unassigned < 0 ? (
                            <Badge className={BADGE} dot variant="destructive">
                                {copy.grid.short({ amount: money(-plan.projection.unassigned) })}
                            </Badge>
                        ) : (
                            <Badge className={BADGE} dot variant="success">
                                {copy.grid.onTrack}
                            </Badge>
                        )}
                    </span>
                    <span className="text-muted-foreground text-app-caption flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden
                                className="size-2 rounded-xs"
                                style={{ background: "color-mix(in oklab, var(--color-app-income) 30%, transparent)" }}
                            />
                            {copy.grid.under}
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden
                                className="size-2 rounded-xs"
                                style={{ background: "color-mix(in oklab, var(--color-app-spend) 40%, transparent)" }}
                            />
                            {copy.grid.over}
                        </span>
                        {projectedNote ? <span>{projectedNote}</span> : null}
                    </span>
                </footer>
            </Frame.Panel>
        </Frame>
    );
}

function PlanYearBody() {
    const year = usePlanYear();
    const plan = useYearPlan(year.year);
    const empty = plan.projection.months.every((month) => month.categories.length === 0 && month.goals.length === 0);
    return (
        <main className="@container flex min-h-full min-w-0 flex-col px-4 pb-5 sm:px-6">
            <YearBar year={year} />
            <div className="flex flex-1 flex-col" data-motion="dissolve" key={year.year}>
                {empty ? <EmptyYear plan={plan} /> : <PlanGrid plan={plan} />}
            </div>
        </main>
    );
}

export function PlanYearScreen() {
    return (
        <BudgetFlowsProvider>
            <PlanYearBody />
        </BudgetFlowsProvider>
    );
}
