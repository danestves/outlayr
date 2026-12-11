import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowDownLeft01Icon from "@hugeicons/core-free-icons/ArrowDownLeft01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import CreditCardIcon from "@hugeicons/core-free-icons/CreditCardIcon";
import Sorting05Icon from "@hugeicons/core-free-icons/Sorting05Icon";
import UserGroup02Icon from "@hugeicons/core-free-icons/UserGroup02Icon";
import { useOnChange, useOnMount } from "@outlayr/shared/lifecycle";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Menu } from "panelui-web/menu";
import { Table } from "panelui-web/table";
import { Tabs } from "panelui-web/tabs";
import { Fragment, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Cell, DataTable, INCOME, MUTED, SPEND } from "@/components/dashboard/accounts/accounts-ui";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { KpiBand, KpiCell } from "@/components/dashboard/accounts/parts";
import { Empty } from "@/components/dashboard/home/empty";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { MenuContent } from "@/components/ui/menu-content";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { DebtDock } from "./debt-detail";
import { DebtFlowsProvider } from "./debt-flows";
import { useDebtFlows } from "./flow-context";
import { askOf, debtSchedule, dueRows, nextPayment, payWindow, rowSections } from "./model";
import type { DebtRow, DebtsModel, DueRow } from "./model";
import { DebtMenu, MoneyBar, useDebts } from "./parts";
import type { DebtsSearch, SetDebtsSearch } from "./search";

type Tab = "open" | "owesYou" | "youOwe" | "settled";
type Sort = "due" | "who";

const TABS: readonly Tab[] = ["open", "owesYou", "youOwe", "settled"];
const NOOP: SetDebtsSearch = () => undefined;
const EMPTY_SEARCH: DebtsSearch = {};
const EMPTY_COUNTS: Record<Tab, number | null> = { open: null, owesYou: null, settled: null, youOwe: null };
const EMPTY_IDS: ReadonlySet<string> = new Set();
// Base UI measures the underline's right edge against `scrollWidth`, which shrinks it once
// the row scrolls at phone width.
const TAB_LIST =
    "max-w-full gap-0! overflow-x-auto max-sm:[&_button]:px-2! [&>[data-slot=tabs-indicator]]:right-auto! [&>[data-slot=tabs-indicator]]:w-(--active-tab-width)!";

const quiet = (children: ReactNode) => (
    <span className="text-muted-foreground text-app-caption min-w-0 truncate leading-5">{children}</span>
);

// SAFETY: `--i` is a custom property the stagger keyframes read, which CSSProperties does not list.
const rowStyle = (index: number): CSSProperties => ({ "--i": Math.min(index, 12) }) as CSSProperties;

const openRowsOf = (model: DebtsModel) => [...model.owesYou, ...model.youOwe, ...model.cards];

function Kpis({ model }: { model: DebtsModel }) {
    const { ledger } = useDashboard();
    const { kpi, v2 } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const window = payWindow(ledger, dueRows(ledger, openRowsOf(model), ledger.today), ledger.today);
    const people = (count: number) => {
        if (count === 0) {
            return quiet(v2.nobody);
        }
        return quiet(count === 1 ? kpi.person : kpi.people({ count }));
    };
    let payNote: ReactNode =
        window.pay.count === 0
            ? quiet(v2.nothingDue)
            : quiet(window.pay.count === 1 ? v2.paymentsOne : v2.payments({ count: window.pay.count }));
    if (window.pay.late > 0) {
        payNote = quiet(v2.paymentsLate({ amount: money(window.pay.late, ledger.currency), count: window.pay.count }));
    }
    let getNote: ReactNode = quiet(v2.nothingDue);
    if (window.get.next) {
        getNote = quiet(`${window.get.next.name}, ${date.day(window.get.next.day)}`);
    } else if (window.get.late > 0) {
        getNote = quiet(v2.paymentsLate({ amount: money(window.get.late, ledger.currency), count: window.get.count }));
    }
    return (
        <KpiBand stacked={false}>
            <KpiCell
                color={SPEND}
                icon={ArrowUpRight01Icon}
                label={v2.youPay}
                tone={window.pay.total === 0 ? "text-muted-foreground" : ""}
                value={
                    <span className="app-rise-in">
                        {window.pay.exact ? "" : "~"}
                        {money(window.pay.total, ledger.currency)}
                    </span>
                }
            >
                {payNote}
            </KpiCell>
            <KpiCell
                color={INCOME}
                icon={ArrowDownLeft01Icon}
                label={v2.youGet}
                tone={window.get.total === 0 ? "text-muted-foreground" : ""}
                value={
                    <span className="app-rise-in">
                        {window.get.exact ? "" : "~"}
                        {money(window.get.total, ledger.currency)}
                    </span>
                }
            >
                {getNote}
            </KpiCell>
            <KpiCell
                color={MUTED}
                icon={UserGroup02Icon}
                label={kpi.youOwe}
                tone={model.totals.youOwe === 0 ? "text-muted-foreground" : ""}
                value={<span className="app-rise-in">{money(model.totals.youOwe, ledger.currency)}</span>}
            >
                {people(model.youOwe.length)}
            </KpiCell>
            <KpiCell
                color={MUTED}
                icon={CreditCardIcon}
                label={kpi.owesYou}
                tone={model.totals.owesYou === 0 ? "text-muted-foreground" : ""}
                value={<span className="app-rise-in">{money(model.totals.owesYou, ledger.currency)}</span>}
            >
                {people(model.owesYou.length)}
            </KpiCell>
        </KpiBand>
    );
}

function useCaption() {
    const { kpi, plan, v2 } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    return (row: DebtRow): ReactNode => {
        const { currency } = row.account;
        const line = row.line?.endedOn === null ? row.line : null;
        if (line) {
            const day = date.day(line.targetDay);
            if (row.card) {
                return `${v2.card.value}, ${plan.payOffBy.value} ${day}`;
            }
            const side = row.standing === "owesYou" ? kpi.owesYou.value : kpi.youOwe.value;
            const monthly = line.pace?.perMonth ?? 0;
            if (monthly > 0 && (line.pace?.monthsLeft ?? 0) > 0) {
                return `${side}, ${plan.perMonth({ amount: money(monthly, currency), date: day }).value}`;
            }
            return `${side}, ${plan.by({ amount: money(monthly > 0 ? monthly : row.amount, currency), date: day }).value}`;
        }
        const ended = row.line?.endedOn ?? row.facts.since;
        if ((row.standing === "settled" || (row.card && row.amount <= 0)) && ended) {
            return (row.card ? plan.paidOff : plan.paidBack)({ date: date.day(ended) }).value;
        }
        const since = row.facts.movements.at(-1)?.day ?? row.facts.since ?? row.lastDay;
        return `${row.standing === "owesYou" ? kpi.owesYou.value : kpi.youOwe.value} ${v2.since({ date: date.day(since) }).value}`;
    };
}

function PersonAvatar({ row }: { row: DebtRow }) {
    if (row.card) {
        return (
            <span className="bg-app-fill text-muted-foreground rounded-app-md flex size-8 shrink-0 items-center justify-center">
                <Glyph icon={CreditCardIcon} size={15} />
            </span>
        );
    }
    return (
        <span className="bg-app-fill text-muted-foreground text-app-caption flex size-8 shrink-0 items-center justify-center rounded-full font-medium">
            {row.account.name.trim().charAt(0).toLocaleUpperCase()}
        </span>
    );
}

function DueCell({ item }: { item: DueRow }) {
    const date = useDateFormat();
    if (item.day === null) {
        return null;
    }
    return (
        <span className={`dash-figure text-app-label ${item.late ? "text-app-warn font-medium" : ""}`}>
            {date.day(item.day)}
        </span>
    );
}

function ScheduleCell({ item }: { item: DueRow }) {
    const { ledger } = useDashboard();
    const { v2 } = useIntlayer("dashboard-debts");
    const schedule = debtSchedule(item, ledger.today);
    if (schedule === null) {
        return <span className="text-muted-foreground text-app-caption">{v2.noPlan}</span>;
    }
    return (
        <span className="flex items-center gap-2">
            {schedule.progress ? <MoneyBar className="w-10 shrink-0" progress={schedule.progress} /> : null}
            <span className="dash-figure text-muted-foreground text-app-caption">
                {v2.leftCount({ count: schedule.rows.length })}
            </span>
        </span>
    );
}

function NextCell({ item }: { item: DueRow }) {
    const { money } = useDisplayFormat();
    if (item.next === 0) {
        return <span className="text-muted-foreground">–</span>;
    }
    const signed = item.account.standing === "owesYou" ? item.next : -item.next;
    // A catch-up names late money, which rule 4 keeps in warn rather than the spend red.
    let tone = "";
    if (item.behind > 0) {
        tone = "text-app-warn";
    } else if (signed > 0) {
        tone = "text-app-income";
    }
    return (
        <span className={`dash-figure text-app-label font-medium ${tone}`}>
            {money(signed, item.account.account.currency, "always")}
        </span>
    );
}

function DebtRowView({
    enter,
    index,
    item,
    onOpen,
    selected,
}: {
    enter: boolean;
    index: number;
    item: DueRow;
    onOpen: (row: DebtRow) => void;
    selected: boolean;
}) {
    const { money } = useDisplayFormat();
    const caption = useCaption();
    const row = item.account;
    return (
        <Table.Row
            aria-selected={selected}
            className={`group hover:bg-app-hover relative h-13.5 ${enter ? "app-row-in" : ""} ${selected ? "app-tint-flash bg-app-tint/10" : ""}`}
            style={rowStyle(index)}
        >
            <Cell>
                <DueCell item={item} />
            </Cell>
            <Cell className="w-full max-w-0">
                <button
                    aria-current={selected ? "true" : undefined}
                    className="flex w-full min-w-0 items-center gap-2.5 text-start outline-none after:absolute after:inset-0 focus-visible:underline"
                    data-recurring-opener={row.account.id}
                    onClick={() => onOpen(row)}
                    type="button"
                >
                    <PersonAvatar row={row} />
                    <span className="flex min-w-0 flex-col">
                        <span className="text-app-label block truncate font-medium">{row.account.name}</span>
                        <span className="text-muted-foreground text-app-micro block min-w-0 truncate">
                            {caption(row)}
                        </span>
                    </span>
                </button>
            </Cell>
            <Cell>
                <ScheduleCell item={item} />
            </Cell>
            <Cell figure>
                <NextCell item={item} />
            </Cell>
            <Cell className="font-normal" figure>
                <span className="dash-figure text-muted-foreground text-app-label">
                    {money(item.left, row.account.currency)}
                </span>
            </Cell>
            <Cell>
                <span
                    className={`relative z-10 flex justify-end group-focus-within:opacity-100 group-hover:opacity-100 ${selected ? "opacity-100" : "opacity-0"}`}
                >
                    <DebtMenu next={askOf(item)} row={row} />
                </span>
            </Cell>
        </Table.Row>
    );
}

function GroupRow({ count, label }: { count?: number; label: ReactNode }) {
    return (
        <Table.Row className="bg-app-fill/50 hover:bg-app-fill/50">
            <Table.Cell className="text-muted-foreground text-app-caption h-8.5 py-0 font-semibold" colSpan={6}>
                {label}
                {count === undefined ? null : ` · ${count}`}
            </Table.Cell>
        </Table.Row>
    );
}

function settledRows(rows: readonly DebtRow[]): DueRow[] {
    return rows.map((row) => ({
        account: row,
        behind: 0,
        behindValue: 0,
        day: null,
        late: false,
        left: row.amount,
        next: 0,
        nextValue: 0,
    }));
}

const rowsIn = (which: Tab, due: readonly DueRow[], settled: readonly DueRow[]): DueRow[] => {
    if (which === "settled") {
        return [...settled];
    }
    if (which === "owesYou") {
        return due.filter((item) => item.account.standing === "owesYou");
    }
    if (which === "youOwe") {
        return due.filter((item) => item.account.standing === "youOwe");
    }
    // An overpaid card is money coming back, so it belongs under Owes you, never under Open.
    return due.filter((item) => !(item.account.card && item.account.standing === "owesYou"));
};

function TableBody({
    enter,
    enterIds,
    onOpen,
    rows,
    selected,
    sort,
    tab,
    today,
}: {
    enter: boolean;
    enterIds: ReadonlySet<string>;
    onOpen: (row: DebtRow) => void;
    rows: readonly DueRow[];
    selected: string | null;
    sort: Sort;
    tab: Tab;
    today: string;
}) {
    const { groups, kpi, v2 } = useIntlayer("dashboard-debts");
    const date = useDateFormat();
    const settled = tab === "settled";
    const sections = rowSections(rows, sort, settled, today).map((section) => {
        let label: ReactNode = v2.noDate;
        if (section.key === "settled") {
            label = groups.settled;
        } else if (section.key === "owesYou") {
            label = kpi.owesYou;
        } else if (section.key === "youOwe") {
            label = kpi.youOwe;
        } else if (section.key === "cards") {
            label = kpi.cards;
        } else if (section.bucket === "late") {
            label = v2.late;
        } else if (section.bucket === "thisWeek") {
            label = v2.thisWeek;
        } else if (section.bucket === "laterThisMonth") {
            label = v2.laterIn({ month: date.month(today.slice(0, 7)) });
        } else if (section.bucket === "later") {
            const sameYear = section.key.slice(0, 4) === today.slice(0, 4);
            label = v2.laterIn({ month: sameYear ? date.month(section.key) : date.monthYear(section.key) });
        }
        return { ...section, label };
    });
    const shown = sections.filter((section) => section.rows.length > 0);
    const offsets = shown.map((_, group) =>
        shown.slice(0, group).reduce((total, section) => total + section.rows.length, 0)
    );
    return (
        <>
            {shown.map((section, group) => (
                <Fragment key={section.key}>
                    <GroupRow count={section.rows.length} label={section.label} />
                    {section.rows.map((item, index) => (
                        <DebtRowView
                            enter={enter && enterIds.has(item.account.account.id)}
                            index={(offsets[group] ?? 0) + index}
                            item={item}
                            key={item.account.account.id}
                            onOpen={onOpen}
                            selected={selected === item.account.account.id}
                        />
                    ))}
                </Fragment>
            ))}
        </>
    );
}

function TabBar({ counts, onTab, tab }: { counts: Record<Tab, number | null>; onTab: (tab: Tab) => void; tab: Tab }) {
    const { tabs, v2 } = useIntlayer("dashboard-debts");
    const labels: Record<Tab, ReactNode> = {
        open: v2.open,
        owesYou: tabs.owesYou,
        settled: tabs.settled,
        youOwe: tabs.youOwe,
    };
    return (
        <Tabs
            className="min-w-0 max-sm:w-full sm:flex-1"
            onValueChange={(next: Tab) => onTab(next)}
            value={tab}
            variant="underline"
        >
            <Tabs.List aria-label={v2.open.value} className={TAB_LIST}>
                {TABS.map((each) => (
                    <Tabs.Trigger key={each} value={each}>
                        {labels[each]}
                        {counts[each] === null ? null : (
                            <span className="dash-figure text-muted-foreground text-app-caption ml-1">
                                {counts[each]}
                            </span>
                        )}
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
        </Tabs>
    );
}

function SortChip({ onSort, sort }: { onSort: (sort: Sort) => void; sort: Sort }) {
    const { v2 } = useIntlayer("dashboard-debts");
    const current = sort === "due" ? v2.byDueDate : v2.byWhoOwes;
    return (
        <Menu>
            <Menu.Trigger
                render={<Button className="text-muted-foreground ms-auto shrink-0" size="sm" variant="ghost" />}
            >
                <Glyph icon={Sorting05Icon} size={16} />
                {current}
                <Glyph icon={ArrowDown01Icon} size={14} />
            </Menu.Trigger>
            <MenuContent align="end" className="w-52">
                <Menu.Item onClick={() => onSort("due")}>{v2.byDueDate}</Menu.Item>
                <Menu.Item onClick={() => onSort("who")}>{v2.byWhoOwes}</Menu.Item>
            </MenuContent>
        </Menu>
    );
}

function DebtsTable({
    counts,
    enter,
    enterIds,
    onOpen,
    onSort,
    onTab,
    rows,
    selected,
    sort,
    tab,
    today,
}: {
    counts: Record<Tab, number | null>;
    enter: boolean;
    enterIds: ReadonlySet<string>;
    onOpen: (row: DebtRow) => void;
    onSort: (sort: Sort) => void;
    onTab: (tab: Tab) => void;
    rows: readonly DueRow[];
    selected: string | null;
    sort: Sort;
    tab: Tab;
    today: string;
}) {
    const { columns, v2 } = useIntlayer("dashboard-debts");
    return (
        <Frame className="app-rise-in mt-3 min-w-0 flex-1" variant="plain">
            <Frame.Panel className="rounded-app-xl">
                <div className="border-border flex min-h-12 flex-wrap items-center gap-2 border-b px-4 py-1 sm:h-12 sm:flex-nowrap sm:py-0">
                    <TabBar counts={counts} onTab={onTab} tab={tab} />
                    {tab === "settled" ? null : <SortChip onSort={onSort} sort={sort} />}
                </div>
                <div data-motion="dissolve" key={`${tab}-${sort}`}>
                    <DataTable
                        head={[v2.columns.due, columns.name, v2.columns.schedule, v2.columns.next, v2.columns.left, ""]}
                        numbers={2}
                        phoneHidden={[3, 5]}
                    >
                        <TableBody
                            enter={enter}
                            enterIds={enterIds}
                            onOpen={onOpen}
                            rows={rows}
                            selected={selected}
                            sort={sort}
                            tab={tab}
                            today={today}
                        />
                    </DataTable>
                </div>
            </Frame.Panel>
        </Frame>
    );
}

function EmptyDebts() {
    const { columns, empty, newDebt, somethingIOwe, v2 } = useIntlayer("dashboard-debts");
    const { open } = useDebtFlows();
    return (
        <Empty
            action={
                <>
                    <Button onClick={() => open({ kind: "owe" })} variant="outline">
                        <Glyph icon={Add01Icon} size={16} />
                        {somethingIOwe}
                    </Button>
                    <Button onClick={() => open({ kind: "new", personId: null, verb: "borrowed" })} variant="secondary">
                        <Glyph icon={Add01Icon} size={16} />
                        {newDebt}
                    </Button>
                </>
            }
            body={empty.line}
            columns={[
                { bar: "w-16" },
                { bar: "w-40", lead: true },
                { bar: "w-20", className: "max-sm:hidden" },
                { align: "end", bar: "w-20" },
                { align: "end", bar: "w-20", className: "max-sm:hidden" },
            ]}
            head={[v2.columns.due, columns.name, v2.columns.schedule, v2.columns.next, v2.columns.left]}
            kind="list"
            title={empty.title}
        />
    );
}

function EmptyCard() {
    const [tab, setTab] = useState<Tab>("open");
    return (
        <Frame className="app-rise-in mt-3 min-w-0 flex-1" variant="plain">
            <Frame.Panel className="rounded-app-xl">
                <div className="border-border flex h-12 items-center gap-2 border-b px-4">
                    <TabBar counts={EMPTY_COUNTS} onTab={setTab} tab={tab} />
                </div>
                <EmptyDebts />
            </Frame.Panel>
        </Frame>
    );
}

/** Its own hook so the rows are cached between ledger changes, before the list's state reads them. */
function useDueRows(model: DebtsModel) {
    const { ledger } = useDashboard();
    return dueRows(ledger, openRowsOf(model), ledger.today);
}

function DebtsList({ search, setSearch }: { search: DebtsSearch; setSearch: SetDebtsSearch }) {
    const { newDebt, somethingIOwe, title, v2 } = useIntlayer("dashboard-debts");
    const { model } = useDebts();
    const { ledger } = useDashboard();
    const { open } = useDebtFlows();
    const navigate = useNavigate();
    const date = useDateFormat();
    const due = useDueRows(model);
    const [step, setStep] = useState<1 | -1 | undefined>(undefined);
    const [sort, setSort] = useState<Sort>("due");
    // Rows animate in once. A screen that mounts empty adopts the rows its first fill brings,
    // so a sync that fills it still reveals them.
    const [enterIds, setEnterIds] = useState<ReadonlySet<string> | null>(() =>
        due.length > 0 ? new Set(due.map((item) => item.account.account.id)) : null
    );
    const [enter, setEnter] = useState(true);
    useOnChange([due], ([next]) => {
        if (enterIds !== null || next.length === 0) {
            return undefined;
        }
        setEnterIds(new Set(next.map((item) => item.account.account.id)));
        return undefined;
    });
    const settled = settledRows(model.settled);
    // A link can name a settled debt, so resolve it everywhere and open the tab that shows it.
    const tabOf = (id: string | undefined): Tab | null => {
        if (id === undefined) {
            return null;
        }
        if (settled.some((item) => item.account.account.id === id)) {
            return "settled";
        }
        const item = due.find((each) => each.account.account.id === id);
        if (!item) {
            return null;
        }
        return item.account.card && item.account.standing === "owesYou" ? "owesYou" : "open";
    };
    // A debt link that names nothing (or was deleted) is cleared rather than left in the URL.
    const resolvedTab = tabOf(search.debt);
    const clearStale = (): undefined => {
        if (search.debt !== undefined && resolvedTab === null) {
            setSearch({ debt: null }, { replace: true });
        }
        return undefined;
    };
    useOnMount(clearStale);
    useOnChange([search.debt, resolvedTab], clearStale);
    // A tab shows every row the dock may step through, cards included.
    const rowsInTab = (which: Tab): DueRow[] => rowsIn(which, due, settled);
    const preferredTab: Tab = TABS.find((each) => each === search.tab) ?? "open";
    // A debt resolves its own tab in the same render, so Back to a settled row never flashes Open first.
    const tab =
        resolvedTab !== null && !rowsInTab(preferredTab).some((item) => item.account.account.id === search.debt)
            ? resolvedTab
            : preferredTab;
    // A paid-off card has no row in any tab, so it must not hide the empty state.
    const empty = due.length + settled.length === 0;
    const counts: Record<Tab, number | null> = empty
        ? EMPTY_COUNTS
        : {
              open: rowsInTab("open").length,
              owesYou: rowsInTab("owesYou").length,
              settled: rowsInTab("settled").length,
              youOwe: rowsInTab("youOwe").length,
          };
    const dockRows = rowsInTab(tab);
    const openRow =
        search.debt === undefined ? null : (dockRows.find((item) => item.account.account.id === search.debt) ?? null);
    const nextDue = nextPayment(due, ledger.today);
    const subline = nextDue?.day
        ? v2.nextPayment({
              day: date.weekdayLong(nextDue.day).split(",")[0] ?? "",
              name: nextDue.name,
          })
        : undefined;
    const openDebt = (row: DebtRow) => {
        if (row.card) {
            navigate({
                params: { accountId: row.account.id },
                to: "/accounts/$accountId",
            });
            return;
        }
        setStep(undefined);
        setSearch({ debt: row.account.id });
    };
    const order = rowSections(dockRows, sort, tab === "settled", ledger.today).flatMap((section) =>
        section.rows.map((item) => item.account.account.id)
    );
    const at = openRow ? order.indexOf(openRow.account.account.id) : -1;
    const onStep =
        order.length > 1 && at !== -1
            ? (by: 1 | -1) => {
                  const id = order[(at + by + order.length) % order.length];
                  if (id) {
                      setStep(by === 1 ? 1 : -1);
                      setSearch({ debt: id }, { replace: true });
                  }
              }
            : null;
    const close = () => {
        setStep(undefined);
        setSearch({ debt: null });
    };
    return (
        <main className="@container flex min-h-dvh min-w-0 items-start gap-4 px-4 pb-5 sm:px-6">
            <div className="flex min-w-0 flex-1 flex-col">
                <PageBar subline={subline} title={title}>
                    <div className="flex shrink-0 items-center gap-2">
                        <Button onClick={() => open({ kind: "owe" })} size="sm" variant="outline">
                            {somethingIOwe}
                        </Button>
                        <Button onClick={() => open({ kind: "new", personId: null, verb: "borrowed" })} size="sm">
                            {newDebt}
                        </Button>
                    </div>
                </PageBar>
                <Kpis model={model} />
                {empty ? (
                    <EmptyCard />
                ) : (
                    <DebtsTable
                        counts={counts}
                        enter={enter}
                        enterIds={enterIds ?? EMPTY_IDS}
                        onOpen={openDebt}
                        onSort={(next) => {
                            setEnter(false);
                            setSort(next);
                        }}
                        onTab={(next) => {
                            setEnter(false);
                            setStep(undefined);
                            const keepsDock =
                                openRow !== null &&
                                rowsInTab(next).some((item) => item.account.account.id === openRow.account.account.id);
                            // The tab and the cleared dock are one navigation, so no frame draws them out of step.
                            setSearch(
                                { debt: keepsDock ? openRow.account.account.id : null, tab: next },
                                { replace: true }
                            );
                        }}
                        rows={dockRows}
                        selected={openRow?.account.account.id ?? null}
                        sort={sort}
                        tab={tab}
                        today={ledger.today}
                    />
                )}
            </div>
            <DebtDock
                onClose={close}
                onStep={onStep}
                position={openRow && at !== -1 ? v2.position({ at: at + 1, total: order.length }) : null}
                row={openRow}
                step={step}
            />
        </main>
    );
}

export function DebtsScreen({
    search = EMPTY_SEARCH,
    setSearch = NOOP,
}: {
    search?: DebtsSearch;
    setSearch?: SetDebtsSearch;
}) {
    return (
        <DebtFlowsProvider>
            <DebtsList search={search} setSearch={setSearch} />
        </DebtFlowsProvider>
    );
}
