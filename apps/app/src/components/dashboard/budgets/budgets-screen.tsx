import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import Alert02Icon from "@hugeicons/core-free-icons/Alert02Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import Coins01Icon from "@hugeicons/core-free-icons/Coins01Icon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import PieChartIcon from "@hugeicons/core-free-icons/PieChartIcon";
import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import Wallet01Icon from "@hugeicons/core-free-icons/Wallet01Icon";
import { useOnMount } from "@outlayr/shared/lifecycle";
import { Link, useNavigate } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Menu } from "panelui-web/menu";
import { Table } from "panelui-web/table";
import { Tabs } from "panelui-web/tabs";
import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { DataTable, INCOME, MUTED, SPEND } from "@/components/dashboard/accounts/accounts-ui";
import { useAccountFlows } from "@/components/dashboard/accounts/flows";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { KpiBand, KpiCell, Trend } from "@/components/dashboard/accounts/parts";
import { Empty } from "@/components/dashboard/home/empty";
import { useCategoryName, useDateFormat, useWholeMoney } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { MenuContent } from "@/components/ui/menu-content";
import { viewTransition } from "@/lib/motion";

import { useDocked } from "../insights/use-wide";
import { BudgetFlowsProvider } from "./budget-flows";
import { cadenceOf } from "./cadence";
import { BudgetPanel } from "./dock";
import { useBudgetFlows } from "./flow-context";
import { budgetsOverview, headline, linePace, topSpenders } from "./model";
import type { BudgetLine, BudgetsOverview, OpenLine } from "./model";
import {
    BADGE,
    BudgetMenu,
    CardHead,
    Dot,
    MonthStepper,
    StatusBadge,
    TINT,
    UsedBar,
    quiet,
    useBudgetMonth,
    useMoney,
    useMonthNames,
} from "./parts";
import { BUDGET_TABS, OVERALL, allRowOf, openId, openRowOf, rowFor, rowOf, tabOf } from "./search";
import type { BudgetRow, BudgetTab, BudgetsSearch, SetBudgetsSearch } from "./search";

const PERCENT = 100;
const SPARK_WIDTH = 72;
const SPARK_HEIGHT = 22;
// The docked panel already draws the history, so the narrow table gives the spark column back.
const SPARK_FOLD = "@max-[52rem]:[&_tr>*:nth-child(6)]:hidden";
const SPENT_COLUMN = 2;

const percent = (ratio: number) => `${Math.round(ratio * PERCENT)}%`;

const ROW = "group relative hover:bg-app-hover aria-selected:bg-app-tint/10";

// A pseudo-element on a table row lays out as an extra cell in Chrome, so the edge lives on the first cell.
const FIRST =
    "max-w-60 group-aria-selected:shadow-[inset_2px_0_0_var(--color-app-tint)] rtl:group-aria-selected:shadow-[inset_-2px_0_0_var(--color-app-tint)]";

const NAME =
    "flex w-full min-w-0 items-center gap-2.25 text-start text-app-body font-medium outline-none after:absolute after:inset-0 focus-visible:underline";

const PLAIN_NAME = "flex min-w-0 items-center gap-2.25 text-app-body font-medium";

const FIGURE = "dash-figure text-app-label!";

const tabsMemo = new WeakMap<BudgetsOverview, Record<BudgetTab, readonly BudgetRow[]>>();

/** The rows each tab draws, so the table and the panel step through the same order. */
function tabRows(model: BudgetsOverview) {
    const kept = tabsMemo.get(model);
    if (kept) {
        return kept;
    }
    const rows = buildTabRows(model);
    tabsMemo.set(model, rows);
    return rows;
}

function buildTabRows(model: BudgetsOverview): Record<BudgetTab, readonly BudgetRow[]> {
    const limited = model.lines.map(rowOf);
    let head: readonly BudgetRow[] = [];
    if (model.overall) {
        head = [rowOf(model.overall)];
    } else if (model.lines.length > 0) {
        head = [allRowOf()];
    }
    const open = model.open.map(openRowOf);
    return {
        budgets: [...head, ...limited, ...open],
        open,
        over: [...(model.overall ? [rowOf(model.overall)] : []), ...limited].filter(
            (row) => row.line.status === "over"
        ),
    };
}

/** The rows already on the first paint must not animate; only rows that arrive later do. */
function useRowsEnter() {
    const [entered, setEntered] = useState(false);
    useOnMount(() => {
        setEntered(true);
    });
    return entered ? { "data-rows-enter": "" } : {};
}

function NewBudgetMenu() {
    const copy = useIntlayer("dashboard-budgets");
    const { open } = useBudgetFlows();
    const { ledger } = useDashboard();
    const overall = ledger.books.mainBudget.find((row) => row.deletedAt === null);
    return (
        <Menu>
            <Menu.Trigger render={<Button />}>
                <Glyph icon={Add01Icon} size={16} />
                {copy.newBudget}
            </Menu.Trigger>
            <MenuContent align="end" className="w-60" sideOffset={4}>
                <Menu.Item onClick={() => open({ categoryId: null, kind: "new" })}>
                    <Glyph icon={Tag01Icon} size={16} />
                    {copy.menu.category}
                </Menu.Item>
                <Menu.Item
                    onClick={() => open(overall ? { budgetId: overall.localId, kind: "edit" } : { kind: "overall" })}
                >
                    <Glyph icon={PieChartIcon} size={16} />
                    {copy.menu.overall}
                </Menu.Item>
            </MenuContent>
        </Menu>
    );
}

export function PlanButton() {
    const copy = useIntlayer("dashboard-budgets");
    return (
        <Button
            nativeButton={false}
            render={<Link search={(prev) => prev} to="/budgets/plan" viewTransition={viewTransition("push-left")} />}
            variant="outline"
        >
            <Glyph icon={Calendar03Icon} className="text-muted-foreground" size={16} />
            {copy.plan}
        </Button>
    );
}

function Kpis({ model }: { model: BudgetsOverview }) {
    const { ledger } = useDashboard();
    const { kpi } = useIntlayer("dashboard-budgets");
    const money = useMoney();
    const { whole } = useWholeMoney(ledger.currency);
    const date = useDateFormat();
    const { lines, pace, period, phase, totals } = model;
    const { limit, spent } = headline(model);
    const count = lines.length === 1 ? kpi.oneCategory : kpi.categories({ count: lines.length });
    const limits = (
        <KpiCell color={MUTED} icon={PieChartIcon} label={kpi.limits} value={money(limit)}>
            {quiet(count)}
        </KpiCell>
    );
    if (phase === "ahead") {
        return (
            <KpiBand>
                {limits}
                <KpiCell color={TINT} icon={ArrowUpRight01Icon} label={kpi.spent} value={money(0)}>
                    {quiet(kpi.ofLimits)}
                </KpiCell>
                <KpiCell color={INCOME} icon={Wallet01Icon} label={kpi.left} value={money(limit)}>
                    {quiet(kpi.perDay({ amount: whole(limit / period.days) }))}
                </KpiCell>
                <KpiCell color={MUTED} icon={Calendar03Icon} label={kpi.starts} value={date.day(period.from)}>
                    {quiet(kpi.days({ count: period.days }))}
                </KpiCell>
            </KpiBand>
        );
    }
    const over = spent > limit;
    const ratio = limit > 0 ? spent / limit : 0;
    let paceBadge: ReactNode = null;
    if (pace?.even !== null && pace?.even !== undefined) {
        paceBadge =
            pace.spent <= pace.even ? (
                <Badge className={BADGE} dot variant="success">
                    {kpi.underPace}
                </Badge>
            ) : (
                <Badge className={BADGE} dot variant="warning">
                    {kpi.overPace}
                </Badge>
            );
    } else if (limit > 0) {
        paceBadge = (
            <Badge className={BADGE} dot variant="success">
                {kpi.held}
            </Badge>
        );
    }
    let daysNote: ReactNode = kpi.closed;
    if (phase === "current" && pace) {
        daysNote = pace.daysLeft === 1 ? kpi.dayLeft : kpi.daysLeft({ count: pace.daysLeft });
    }
    return (
        <KpiBand>
            {limits}
            <KpiCell color={TINT} icon={ArrowUpRight01Icon} label={kpi.spent} value={money(spent)}>
                <span className="flex min-w-0 items-center gap-2">
                    <Trend goodWhenUp={false} value={ratio > 1 ? 1 : 0}>
                        {percent(ratio)}
                    </Trend>
                    {quiet(kpi.ofLimits)}
                </span>
            </KpiCell>
            {over ? (
                <KpiCell color={SPEND} icon={Alert02Icon} label={kpi.over} value={money(spent - limit)}>
                    <Badge className={BADGE} dot variant="destructive">
                        {totals.over === 1 ? kpi.oneCategory : kpi.categories({ count: totals.over })}
                    </Badge>
                </KpiCell>
            ) : (
                <KpiCell color={INCOME} icon={Coins01Icon} label={kpi.left} value={money(limit - spent)}>
                    {paceBadge}
                </KpiCell>
            )}
            <KpiCell
                color={INCOME}
                icon={Tick02Icon}
                label={kpi.onTrack}
                value={kpi.count({ count: totals.onTrack, total: lines.length }).value}
            >
                {quiet(daysNote)}
            </KpiCell>
        </KpiBand>
    );
}

function Spark({ color, values }: { color: string; values: readonly number[] }) {
    if (values.length < 2) {
        return null;
    }
    const top = Math.max(...values);
    const bottom = Math.min(...values);
    const path = values
        .map((value, index) => {
            const x = (index / (values.length - 1)) * SPARK_WIDTH;
            const y = SPARK_HEIGHT - 2 - ((value - bottom) / (top - bottom || 1)) * (SPARK_HEIGHT - 4);
            return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join("");
    return (
        <svg aria-hidden className="block overflow-visible" height={SPARK_HEIGHT} width={SPARK_WIDTH}>
            <path d={path} fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} />
        </svg>
    );
}

/** The muted second line of a row: how often the limit renews, or where the month is heading. */
function LineNote({ line }: { line: BudgetLine }) {
    const copy = useIntlayer("dashboard-budgets");
    const { ledger } = useDashboard();
    const money = useMoney();
    const date = useDateFormat();
    if (line.pace.runOut !== null) {
        return <span className="text-app-warn">{copy.budgetLine.runsOut({ date: date.day(line.pace.runOut) })}</span>;
    }
    if (line.status === "notStarted") {
        return <>{copy.budgetLine.starts({ date: date.day(line.standing.from) })}</>;
    }
    return (
        <>
            {copy.budgetLine.cadence[cadenceOf(line.budget.type)]}
            {line.budget.rollover && line.carry !== 0 ? (
                <>
                    {", "}
                    {copy.budgetLine.carry({ amount: money(line.carry, ledger.currency, "always") })}
                </>
            ) : null}
        </>
    );
}

function RowName({
    color,
    id,
    name,
    note,
    onOpen,
    selected,
}: {
    color: string;
    id: string;
    name: string;
    note?: ReactNode;
    onOpen: () => void;
    selected: boolean;
}) {
    return (
        <button
            aria-current={selected ? "true" : undefined}
            className={NAME}
            data-recurring-opener={id}
            onClick={onOpen}
            type="button"
        >
            <Dot color={color} />
            <span className="min-w-0">
                <b className="block truncate font-medium">{name}</b>
                {note === undefined ? null : (
                    <small className="text-muted-foreground text-app-caption block truncate">{note}</small>
                )}
            </span>
        </button>
    );
}

function LineRow({
    line,
    model,
    onOpen,
    selected,
}: {
    line: BudgetLine;
    model: BudgetsOverview;
    onOpen: () => void;
    selected: boolean;
}) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    const categoryName = useCategoryName();
    const { standing } = line;
    const ahead = model.phase === "ahead";
    const name =
        line.customName ??
        (line.categoryId === null
            ? copy.allSpending.value
            : categoryName({ id: line.categoryId, name: line.categoryName }));
    return (
        <Table.Row aria-selected={selected} className={ROW}>
            <Table.Cell className={FIRST}>
                <RowName
                    color={line.color}
                    id={line.categoryId === null ? OVERALL : line.id}
                    name={name}
                    note={<LineNote line={line} />}
                    onOpen={onOpen}
                    selected={selected}
                />
            </Table.Cell>
            <Table.Cell className={ahead ? "w-82.5" : "w-57.5"}>
                <UsedBar
                    color={line.color}
                    even={line.pace.even}
                    limit={standing.effectiveLimit}
                    projected={line.pace.projected}
                    spent={standing.spent}
                />
            </Table.Cell>
            <Table.Cell className={FIGURE}>{money(standing.spent)}</Table.Cell>
            <Table.Cell className={`${FIGURE} text-muted-foreground`}>{money(standing.effectiveLimit)}</Table.Cell>
            <Table.Cell className={`${FIGURE} ${standing.remaining < 0 ? "text-app-spend" : ""}`}>
                {money(standing.remaining)}
            </Table.Cell>
            {ahead ? null : (
                <Table.Cell>
                    <Spark color={line.color} values={line.history} />
                </Table.Cell>
            )}
            <Table.Cell>
                <StatusBadge amount={money(standing.spent - standing.effectiveLimit)} status={line.status} />
            </Table.Cell>
            <Table.Cell className="relative z-10 w-10 text-end">
                <BudgetMenu line={line} />
            </Table.Cell>
        </Table.Row>
    );
}

/** Every limit read together while no overall one exists, so the table still has a pace to open. */
function AllRow({ model, onOpen, selected }: { model: BudgetsOverview; onOpen: () => void; selected: boolean }) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    const { ledger } = useDashboard();
    const { limit, spent } = headline(model);
    const ahead = model.phase === "ahead";
    // Through today, like every category row, rather than the KPI pace that stops at the start of today.
    const { even } = linePace(
        { effectiveLimit: limit, from: model.period.from, spent, to: model.period.to },
        ledger.today
    );
    return (
        <Table.Row aria-selected={selected} className={ROW}>
            <Table.Cell className={FIRST}>
                <RowName color={MUTED} id={OVERALL} name={copy.allBudgets.value} onOpen={onOpen} selected={selected} />
            </Table.Cell>
            <Table.Cell className={ahead ? "w-82.5" : "w-57.5"}>
                <UsedBar color={MUTED} even={even} limit={limit} spent={spent} />
            </Table.Cell>
            <Table.Cell className={FIGURE}>{money(spent)}</Table.Cell>
            <Table.Cell className={`${FIGURE} text-muted-foreground`}>{money(limit)}</Table.Cell>
            <Table.Cell className={`${FIGURE} ${limit - spent < 0 ? "text-app-spend" : ""}`}>
                {money(limit - spent)}
            </Table.Cell>
            {ahead ? null : <Table.Cell />}
            <Table.Cell />
            <Table.Cell />
        </Table.Row>
    );
}

function AddLimit({ categoryId }: { categoryId: string }) {
    const copy = useIntlayer("dashboard-budgets");
    const { open } = useBudgetFlows();
    return (
        <Button
            className="text-app-tint h-auto gap-1 p-0"
            onClick={() => open({ categoryId, kind: "new" })}
            size="sm"
            type="button"
            variant="link"
        >
            <Glyph icon={Add01Icon} size={14} />
            <span className="text-app-label">{copy.addLimit}</span>
        </Button>
    );
}

function OpenMenu({ line }: { line: OpenLine }) {
    const copy = useIntlayer("dashboard-budgets");
    const { open } = useBudgetFlows();
    const navigate = useNavigate();
    return (
        <Menu>
            <Menu.Trigger
                aria-label={copy.menu.more({ name: line.name }).value}
                render={<Button className="text-muted-foreground -mx-1 size-6" size="icon-sm" variant="ghost" />}
            >
                <Glyph icon={MoreVerticalIcon} size={17} />
            </Menu.Trigger>
            <MenuContent align="end" alignOffset={-4} className="w-60" sideOffset={4}>
                <Menu.Item
                    onClick={() =>
                        navigate({
                            params: { categoryId: line.categoryId },
                            search: (prev) => prev,
                            to: "/budgets/$categoryId",
                            viewTransition: viewTransition("push-left"),
                        })
                    }
                >
                    <Glyph icon={ArrowUpRight01Icon} size={16} />
                    {copy.menu.open}
                </Menu.Item>
                <Menu.Item onClick={() => open({ categoryId: line.categoryId, kind: "new" })}>
                    <Glyph icon={Add01Icon} size={16} />
                    {copy.addLimit}
                </Menu.Item>
            </MenuContent>
        </Menu>
    );
}

function OpenRow({
    line,
    model,
    onOpen,
    selected,
}: {
    line: OpenLine;
    model: BudgetsOverview;
    onOpen: () => void;
    selected: boolean;
}) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    const categoryName = useCategoryName();
    return (
        <Table.Row aria-selected={selected} className={ROW}>
            <Table.Cell className={FIRST}>
                <RowName
                    color={line.color}
                    id={openId(line.categoryId)}
                    name={categoryName({ id: line.categoryId, name: line.name })}
                    onOpen={onOpen}
                    selected={selected}
                />
            </Table.Cell>
            <Table.Cell>
                {model.phase === "closed" ? (
                    <span className="text-muted-foreground text-app-label">{copy.status.noLimit}</span>
                ) : (
                    <AddLimit categoryId={line.categoryId} />
                )}
            </Table.Cell>
            <Table.Cell className={FIGURE}>{money(line.spent)}</Table.Cell>
            <Table.Cell className={`${FIGURE} text-muted-foreground`}>{copy.none}</Table.Cell>
            <Table.Cell className={`${FIGURE} text-muted-foreground whitespace-nowrap`}>
                {copy.shareOf({ percent: percent(line.share) })}
            </Table.Cell>
            <Table.Cell>
                <Spark color={line.color} values={line.history} />
            </Table.Cell>
            <Table.Cell>
                <StatusBadge amount="" status="noLimit" />
            </Table.Cell>
            <Table.Cell className="relative z-10 w-10 text-end">
                <OpenMenu line={line} />
            </Table.Cell>
        </Table.Row>
    );
}

function GroupRow({ columns, count, total }: { columns: number; count: number; total: string }) {
    const { footer } = useIntlayer("dashboard-budgets");
    // One cell per column, so the phone and narrow column folds hide the same cells as in the other rows.
    return (
        <Table.Row className="bg-muted/40 hover:bg-muted/40">
            {Array.from({ length: columns }, (_, index) => {
                if (index === 0) {
                    return (
                        <Table.Cell
                            className="text-app-label overflow-visible font-medium whitespace-nowrap"
                            key={index}
                        >
                            {footer.noLimit}
                            <span className="dash-figure text-muted-foreground ms-2 font-normal">{count}</span>
                        </Table.Cell>
                    );
                }
                if (index === SPENT_COLUMN) {
                    return (
                        <Table.Cell className={`${FIGURE} text-muted-foreground whitespace-nowrap`} key={index}>
                            {total}
                        </Table.Cell>
                    );
                }
                return <Table.Cell key={index} />;
            })}
        </Table.Row>
    );
}

function Footnote({ label, value }: { label: ReactNode; value: string }) {
    return (
        <span className="text-muted-foreground text-app-label me-2 whitespace-nowrap">
            {label}
            <span className="dash-figure text-foreground ms-1.5 font-medium">{value}</span>
        </span>
    );
}

function BudgetTabs({
    counts,
    onTab,
    tab,
}: {
    counts: Record<BudgetTab, number>;
    onTab: (tab: BudgetTab) => void;
    tab: BudgetTab;
}) {
    const copy = useIntlayer("dashboard-budgets");
    return (
        <Tabs
            className="min-w-0 flex-1"
            onValueChange={(value: string) => {
                const picked = BUDGET_TABS.find((each) => each === value);
                if (picked) {
                    onTab(picked);
                }
            }}
            value={tab}
            variant="underline"
        >
            <Tabs.List
                aria-label={copy.title.value}
                className="w-full max-w-full flex-nowrap overflow-x-auto border-b-0"
            >
                {BUDGET_TABS.map((each) => (
                    <Tabs.Trigger key={each} value={each}>
                        {copy.tabs[each]}
                        <Tabs.Badge className="dash-figure">{counts[each]}</Tabs.Badge>
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
        </Tabs>
    );
}

function BudgetTable({
    counts,
    model,
    onOpen,
    onTab,
    rows,
    selected,
    tab,
}: {
    counts: Record<BudgetTab, number>;
    model: BudgetsOverview;
    onOpen: (row: BudgetRow) => void;
    onTab: (tab: BudgetTab) => void;
    rows: readonly BudgetRow[];
    selected: BudgetRow | null;
    tab: BudgetTab;
}) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    const names = useMonthNames();
    const rowsEnter = useRowsEnter();
    const { columns, footer } = copy;
    const { limit, spent } = headline(model);
    const ahead = model.phase === "ahead";
    const [first] = model.sparkMonths;
    const last = model.sparkMonths.at(-1);
    const range = first && last ? columns.range({ from: names.short(first), to: names.short(last) }) : "";
    const head = [
        columns.category,
        columns.used,
        columns.spent,
        columns.limit,
        columns.left,
        ...(ahead ? [] : [range]),
        columns.status,
        "",
    ];
    const openAt = rows.findIndex((row) => row.kind === "open");
    const openCount = rows.filter((row) => row.kind === "open").length;
    const view = (row: BudgetRow) => {
        const onRow = () => onOpen(row);
        const picked = selected?.id === row.id;
        if (row.kind === "all") {
            return <AllRow model={model} onOpen={onRow} selected={picked} />;
        }
        if (row.kind === "open") {
            return <OpenRow line={row.line} model={model} onOpen={onRow} selected={picked} />;
        }
        return <LineRow line={row.line} model={model} onOpen={onRow} selected={picked} />;
    };
    return (
        <Frame className={`mb-5 min-w-0 ${ahead ? "" : "mt-4 flex-1"}`}>
            <Frame.Panel className="flex-1 p-0">
                <div className="flex min-w-0 items-end gap-2 px-3">
                    <BudgetTabs counts={counts} onTab={onTab} tab={tab} />
                </div>
                <div
                    className={`@container flex min-w-0 flex-col ${ahead ? "" : SPARK_FOLD}`}
                    data-budgets-list
                    tabIndex={-1}
                    {...rowsEnter}
                >
                    <DataTable density="comfortable" head={head} numbers={0} phoneHidden={[2, 4, 5]}>
                        {rows.map((row, index) => (
                            <Fragment key={row.id}>
                                {tab === "budgets" && index === openAt ? (
                                    <GroupRow
                                        columns={head.length}
                                        count={openCount}
                                        total={money(model.totals.open)}
                                    />
                                ) : null}
                                {view(row)}
                            </Fragment>
                        ))}
                    </DataTable>
                </div>
            </Frame.Panel>
            <Frame.Footer className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground text-app-label">{footer.withLimit}</span>
                <span className="dash-figure text-app-label font-medium">
                    {footer.of({ limit: money(limit), spent: money(spent) })}
                </span>
                {ahead ? null : (
                    <span className="ms-auto flex flex-wrap items-center">
                        <Footnote
                            label={model.phase === "closed" ? footer.categories : footer.noLimit}
                            value={money(model.totals.open)}
                        />
                        <Footnote label={footer.total} value={money(model.totals.total)} />
                    </span>
                )}
            </Frame.Footer>
        </Frame>
    );
}

function AheadCard({ model }: { model: BudgetsOverview }) {
    const { ahead } = useIntlayer("dashboard-budgets");
    const names = useMonthNames();
    return (
        <Frame className="my-4 min-w-0 flex-1">
            <Frame.Panel className="flex flex-1 flex-col divide-y-0">
                <Empty body={ahead.line} kind="panel" title={ahead.title({ month: names.month(model.period.key) })} />
            </Frame.Panel>
        </Frame>
    );
}

function NoBudgets({ model }: { model: BudgetsOverview }) {
    const copy = useIntlayer("dashboard-budgets");
    const { open } = useBudgetFlows();
    const money = useMoney();
    const names = useMonthNames();
    const categoryName = useCategoryName();
    const top = topSpenders(model).map((each) => categoryName(each));
    const month = names.month(model.period.key);
    const [first = "", second = "", third = ""] = top;
    let line: ReactNode = copy.noBudgets.quiet;
    if (top.length >= 3) {
        line = copy.noBudgets.three({ first, month, second, third });
    } else if (top.length === 2) {
        line = copy.noBudgets.two({ first, month, second });
    } else if (top.length === 1) {
        line = copy.noBudgets.one({ first, month });
    }
    return (
        <>
            <Frame className="mb-4 min-w-0">
                <Frame.Panel className="flex flex-col divide-y-0">
                    <Empty
                        action={
                            <Button onClick={() => open({ categoryId: null, kind: "new" })}>
                                <Glyph icon={Add01Icon} size={16} />
                                {copy.newBudget}
                            </Button>
                        }
                        body={line}
                        kind="panel"
                        title={copy.noBudgets.title}
                    />
                </Frame.Panel>
            </Frame>
            {model.open.length > 0 ? (
                <Frame className="mb-5 min-w-0 flex-1">
                    <CardHead
                        aside={
                            <span className="dash-figure text-muted-foreground text-app-label">
                                {money(model.totals.total)}
                            </span>
                        }
                        title={copy.noBudgets.card}
                    />
                    <Frame.Panel className="flex-1 p-0">
                        <DataTable
                            density="comfortable"
                            head={[
                                copy.columns.category,
                                copy.columns.shareOfSpending,
                                copy.columns.spent,
                                copy.columns.share,
                                copy.columns.limit,
                            ]}
                            numbers={0}
                            phoneHidden={[2, 4]}
                        >
                            {model.open.map((each) => (
                                <Table.Row key={each.categoryId}>
                                    <Table.Cell className="max-w-60">
                                        <Link
                                            className={`${PLAIN_NAME} hover:underline`}
                                            params={{ categoryId: each.categoryId }}
                                            search={(prev) => prev}
                                            to="/budgets/$categoryId"
                                            viewTransition={viewTransition("push-left")}
                                        >
                                            <Dot color={each.color} />
                                            <span className="truncate">
                                                {categoryName({ id: each.categoryId, name: each.name })}
                                            </span>
                                        </Link>
                                    </Table.Cell>
                                    <Table.Cell className="w-65">
                                        <UsedBar color={each.color} limit={1} spent={each.share} />
                                    </Table.Cell>
                                    <Table.Cell className={FIGURE}>{money(each.spent)}</Table.Cell>
                                    <Table.Cell className={`${FIGURE} text-muted-foreground`}>
                                        {percent(each.share)}
                                    </Table.Cell>
                                    <Table.Cell className="text-end">
                                        <AddLimit categoryId={each.categoryId} />
                                    </Table.Cell>
                                </Table.Row>
                            ))}
                        </DataTable>
                    </Frame.Panel>
                </Frame>
            ) : null}
        </>
    );
}

function NoData() {
    const copy = useIntlayer("dashboard-budgets").noData;
    const { open } = useAccountFlows();
    return (
        <Frame className="mb-5 min-w-0 flex-1">
            <Frame.Panel className="flex flex-1 flex-col divide-y-0">
                <Empty
                    action={
                        <Button onClick={() => open({ kind: "entry" })}>
                            <Glyph icon={Add01Icon} size={16} />
                            {copy.add}
                        </Button>
                    }
                    body={copy.line}
                    kind="panel"
                    title={copy.title}
                />
            </Frame.Panel>
        </Frame>
    );
}

function BudgetsBody({ search, setSearch }: { search: BudgetsSearch; setSearch: SetBudgetsSearch }) {
    const copy = useIntlayer("dashboard-budgets");
    const { ledger } = useDashboard();
    const { period } = useBudgetMonth();
    const docked = useDocked();
    const [step, setStep] = useState<{ dir: "next" | "prev"; id: string } | undefined>(undefined);
    const model = budgetsOverview(ledger, period);
    const byTab = tabRows(model);
    const hasBudgets = model.lines.length > 0 || model.overall !== null;
    const tab = tabOf(search);
    const rows = byTab[tab];
    const counts = { budgets: model.lines.length, open: byTab.open.length, over: byTab.over.length };
    const selected = rowFor(rows, search.budget);
    const index = selected === null ? -1 : rows.findIndex((row) => row.id === selected.id);

    const openRow = (row: BudgetRow) => {
        setStep(undefined);
        setSearch({ budget: row.id });
    };
    const onTab = (next: BudgetTab) => {
        setStep(undefined);
        const kept = rowFor(byTab[next], search.budget) === null ? null : (search.budget ?? null);
        setSearch({ budget: kept, tab: next === "budgets" ? null : next });
    };
    const stepPanel = (by: 1 | -1) => {
        if (rows.length < 2 || index === -1) {
            return;
        }
        const next = rows[(index + by + rows.length) % rows.length];
        if (next === undefined) {
            return;
        }
        setStep({ dir: by === 1 ? "next" : "prev", id: next.id });
        setSearch({ budget: next.id }, { replace: true });
    };
    const closePanel = () => {
        const id = selected?.id ?? null;
        setStep(undefined);
        setSearch({ budget: null });
        const target =
            id === null ? null : document.querySelector<HTMLElement>(`[data-recurring-opener="${CSS.escape(id)}"]`);
        (target ?? document.querySelector<HTMLElement>("[data-budgets-list]"))?.focus();
    };

    let body: ReactNode = <NoData />;
    if (hasBudgets) {
        body = (
            <>
                <Kpis model={model} />
                {model.phase === "ahead" ? <AheadCard model={model} /> : null}
                <BudgetTable
                    counts={counts}
                    model={model}
                    onOpen={openRow}
                    onTab={onTab}
                    rows={rows}
                    selected={selected}
                    tab={tab}
                />
            </>
        );
    } else if (model.hasData) {
        body = <NoBudgets model={model} />;
    }
    const panelPosition =
        index === -1 ? null : copy.panel.position({ at: String(index + 1), total: String(rows.length) });
    return (
        <main className="flex min-h-dvh min-w-0 items-start gap-4 px-4 pb-6 sm:px-6">
            <div className="@container flex min-h-dvh min-w-0 flex-1 flex-col">
                <PageBar title={copy.title}>
                    <MonthStepper />
                    <PlanButton />
                    {hasBudgets ? <NewBudgetMenu /> : null}
                </PageBar>
                <div className="flex flex-1 flex-col" data-motion="dissolve" key={period.key}>
                    {body}
                </div>
            </div>
            <BudgetPanel
                docked={docked}
                model={model}
                onClose={closePanel}
                onStep={rows.length > 1 ? stepPanel : null}
                period={period}
                position={panelPosition}
                row={selected}
                step={step !== undefined && step.id === selected?.id ? step.dir : undefined}
            />
        </main>
    );
}

export function BudgetsScreen({ search, setSearch }: { search: BudgetsSearch; setSearch: SetBudgetsSearch }) {
    return (
        <BudgetFlowsProvider>
            <BudgetsBody search={search} setSearch={setSearch} />
        </BudgetFlowsProvider>
    );
}
