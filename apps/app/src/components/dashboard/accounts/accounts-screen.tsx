import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowDataTransferHorizontalIcon from "@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon";
import BankIcon from "@hugeicons/core-free-icons/BankIcon";
import CalendarCheckIn01Icon from "@hugeicons/core-free-icons/CalendarCheckIn01Icon";
import CreditCardIcon from "@hugeicons/core-free-icons/CreditCardIcon";
import Upload04Icon from "@hugeicons/core-free-icons/Upload04Icon";
import { useEventListener } from "@outlayr/shared/lifecycle";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Menu } from "panelui-web/menu";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Empty } from "@/components/dashboard/home/empty";
import { useDateFormat, useWholeMoney } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile } from "@/components/ledger/tiles";
import { MenuContent } from "@/components/ui/menu-content";
import { addDays } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";

import { useDocked } from "../insights/use-wide";
import { RollingMoney } from "../transactions/rolling-money";
import { IME_KEY_CODE } from "../transactions/tag-picker";
import { AccountDock } from "./account-dock";
import { AccountsTable, ArchivedCard } from "./accounts-table";
import { Card, ICON_TILE, PERCENT, ROW } from "./accounts-ui";
import { useAccountFlows } from "./flows";
import { Glyph } from "./glyph";
import {
    accountRows,
    archivedRows,
    changeSince,
    creditLine,
    groupRows,
    recentBalances,
    sortRows,
    storedSort,
    upcomingRows,
    worthSeries,
} from "./model";
import type { AccountRow, AccountsModel, AccountsSearch, AccountsTab, AccountSort, UpcomingRow } from "./model";
import { SortMenu, Trend } from "./parts";

// Kept here so every other screen that imported these from the accounts page keeps one import path.
export { Card, Cell, DataTable, ICON_TILE, INCOME, MUTED, PERCENT, ROW, SPEND, rateText } from "./accounts-ui";

const RECENT_DAYS = 30;
const UPCOMING_DAYS = 30;
const UPCOMING_ROWS = 5;
const TYPING =
    "input, textarea, select, [contenteditable=true], [role=listbox], [role=menu], [role=dialog], [role=alertdialog]";

function useAccountsModel(): AccountsModel {
    const { ledger, overview } = useDashboard();
    return useMemo(() => {
        const rows = accountRows(ledger, overview);
        const { assets, cards } = groupRows(rows);
        const [now] = worthSeries(ledger, [ledger.today]);
        const [before] = worthSeries(ledger, [addDays(ledger.today, -RECENT_DAYS)]);
        return {
            archived: archivedRows(ledger),
            assets,
            before,
            cards,
            changes: changeSince(ledger, addDays(ledger.today, -RECENT_DAYS)),
            multi: rows.some((row) => row.currency !== ledger.currency),
            now,
            recent: recentBalances(ledger, RECENT_DAYS),
            rows,
        };
    }, [ledger, overview]);
}

const CELL = "flex min-w-0 flex-col gap-1 px-4 py-3";
const LABEL = "text-muted-foreground text-app-label";
const VALUE = "text-app-title truncate font-mono font-semibold tabular-nums";

function Kpis({ model }: { model: AccountsModel }) {
    const { ledger, overview } = useDashboard();
    const { detail, kpi, list } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const { whole } = useWholeMoney(ledger.currency);
    const date = useDateFormat();
    const net = model.now?.net ?? 0;
    const gained = net - (model.before?.net ?? 0);
    const growth = model.before && model.before.net !== 0 ? gained / Math.abs(model.before.net) : null;
    const assets = model.assets.length;
    const owed = model.cards.reduce((sum, row) => sum + Math.max(0, -row.value), 0);
    const credit = creditLine(ledger, model.cards);
    const used = model.cards.reduce((sum, row) => sum + (row.creditLimit === null ? 0 : Math.max(0, -row.value)), 0);
    const percent = credit && credit.limit > 0 ? Math.round((used / credit.limit) * PERCENT) : 0;
    const due = upcomingRows(ledger, overview, addDays(ledger.today, UPCOMING_DAYS)).filter((row) => !row.income);
    const total = due.reduce((sum, row) => sum + (row.value ?? (row.currency === ledger.currency ? row.amount : 0)), 0);
    const unvalued = due.some((row) => row.value === null && row.currency !== ledger.currency);
    const [first] = due;
    return (
        <div className="rounded-app-xl bg-card app-spark-in grid grid-cols-2 divide-x border md:grid-cols-4">
            <Link
                className={`${CELL} hover:bg-app-hover transition-colors`}
                to="/accounts/net-worth"
                viewTransition={viewTransition("push-left")}
            >
                <span className="flex h-4.5 min-w-0 items-center justify-between gap-2">
                    <span className={LABEL}>{kpi.netWorth}</span>
                    {growth === null ? null : (
                        <Trend value={growth}>{`${growth > 0 ? "+" : ""}${(growth * PERCENT).toFixed(1)}%`}</Trend>
                    )}
                </span>
                <span className={VALUE}>
                    <RollingMoney currency={ledger.currency} value={net} />
                </span>
                <span className="text-muted-foreground text-app-caption truncate">
                    {kpi.in30({ amount: money(gained, ledger.currency, "always") })}
                </span>
            </Link>
            <div className={CELL}>
                <span className={LABEL}>{kpi.assets}</span>
                <span className={VALUE}>
                    <RollingMoney currency={ledger.currency} value={model.now?.own ?? 0} />
                </span>
                <span className="text-muted-foreground text-app-caption truncate">
                    {assets === 1 ? list.oneAccount : kpi.accounts({ count: assets })}
                </span>
            </div>
            <div className={CELL}>
                <span className={LABEL}>{kpi.owedCards}</span>
                <span className={VALUE}>
                    <RollingMoney currency={ledger.currency} value={owed} />
                </span>
                <span className="text-muted-foreground text-app-caption truncate">
                    {credit ? (
                        <>
                            {credit.exact ? null : "~"}
                            {detail.ofLimit({ limit: whole(credit.limit), percent: String(percent) })}
                        </>
                    ) : (
                        kpi.noCards
                    )}
                </span>
            </div>
            <div className={CELL}>
                <span className={LABEL}>{kpi.due30}</span>
                <span className={VALUE}>
                    {unvalued ? "~" : ""}
                    <RollingMoney currency={ledger.currency} value={total} />
                </span>
                <span className="text-muted-foreground text-app-caption truncate">
                    {first ? kpi.payments({ count: due.length, date: date.day(first.day) }) : kpi.noPayments}
                </span>
            </div>
        </div>
    );
}

function UpcomingLead({ row }: { row: UpcomingRow }) {
    if (row.source.kind === "charge") {
        return <LookTile look={row.source.charge.look} plain size="lg" />;
    }
    return (
        <span className={ICON_TILE}>
            {row.source.kind === "statement" ? (
                <Glyph icon={CreditCardIcon} size={14} />
            ) : (
                <Glyph icon={CalendarCheckIn01Icon} size={14} />
            )}
        </span>
    );
}

export function UpcomingCard({ accountId, showEmpty = false }: { accountId?: string; showEmpty?: boolean }) {
    const { ledger, overview } = useDashboard();
    const { list } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const horizon = addDays(ledger.today, UPCOMING_DAYS);
    const rows = upcomingRows(ledger, overview, horizon, accountId).slice(0, UPCOMING_ROWS);
    if (rows.length === 0) {
        return showEmpty ? (
            <Card title={list.upcoming}>
                <p className="text-muted-foreground text-app-label p-4">{list.nothingScheduled}</p>
            </Card>
        ) : null;
    }
    const unvalued = rows.some((row) => row.value === null);
    const total = rows.reduce((sum, row) => sum + (row.value ?? 0) * (row.income ? -1 : 1), 0);
    const titleOf = ({ source }: UpcomingRow) => {
        if (source.kind === "charge") {
            return source.charge.note;
        }
        if (source.kind === "statement") {
            return accountId ? list.payment : source.accountName;
        }
        const name = source.name || list.planFallback.value;
        return source.sequence > 0 ? list.planNth({ count: source.count, name, sequence: source.sequence }) : name;
    };
    return (
        <Card aside={unvalued ? null : money(total, overview.upcoming.currency)} title={list.upcoming}>
            <div className="px-4 pb-1.5">
                {rows.map((row) => (
                    <div className={ROW} key={row.id}>
                        <UpcomingLead row={row} />
                        <span className="min-w-0 truncate">{titleOf(row)}</span>
                        <span
                            className={`font-mono font-normal whitespace-nowrap tabular-nums ${row.day < ledger.today ? "text-app-spend" : "text-muted-foreground"}`}
                        >
                            {date.day(row.day)}
                        </span>
                        <span
                            className={`ml-auto font-mono whitespace-nowrap tabular-nums ${row.income ? "text-app-income" : ""} ${row.day < ledger.today ? "text-app-spend" : ""}`}
                        >
                            {money(row.amount, row.currency)}
                        </span>
                    </div>
                ))}
            </div>
        </Card>
    );
}

export function EmptyAccounts() {
    const { actions, empty } = useIntlayer("dashboard-accounts");
    const { open } = useAccountFlows();
    return (
        <Frame className="min-w-0 flex-1" variant="plain">
            <Frame.Panel className="flex flex-1 flex-col">
                <Empty
                    action={
                        <Button onClick={() => open({ kind: "create", type: "bank" })}>
                            <Glyph icon={Add01Icon} size={16} />
                            {actions.addAccount}
                        </Button>
                    }
                    icon={BankIcon}
                    line={empty.line}
                    title={empty.title}
                />
            </Frame.Panel>
        </Frame>
    );
}

function AddAccountMenu() {
    const { actions, columns, flows } = useIntlayer("dashboard-accounts");
    const { open } = useAccountFlows();
    return (
        <Menu>
            <Menu.Trigger render={<Button />}>
                <Glyph icon={Add01Icon} size={16} />
                {actions.addAccount}
            </Menu.Trigger>
            <MenuContent align="end" className="w-58" sideOffset={4}>
                <Menu.Item onClick={() => open({ kind: "create", type: "bank" })}>
                    <Glyph icon={BankIcon} size={16} />
                    {columns.account}
                </Menu.Item>
                <Menu.Item onClick={() => open({ kind: "create", type: "card" })}>
                    <Glyph icon={CreditCardIcon} size={16} />
                    {flows.cardOrLoan}
                </Menu.Item>
                <Menu.Item onClick={() => open({ kind: "purchase" })}>
                    <Glyph icon={CalendarCheckIn01Icon} size={16} />
                    {flows.purchaseInInstallments}
                </Menu.Item>
            </MenuContent>
        </Menu>
    );
}

export function AccountsBar({
    children,
    subline,
    title,
}: {
    children?: ReactNode;
    subline?: ReactNode;
    title: ReactNode;
}) {
    return (
        <div className="flex min-h-16 flex-wrap items-center gap-2 py-3">
            <div className="mr-auto min-w-0">
                <h1 className="text-app-heading truncate font-semibold">{title}</h1>
                {subline ? <p className="text-muted-foreground text-app-label mt-0.5 truncate">{subline}</p> : null}
            </div>
            {children}
        </div>
    );
}

export function AccountsScreen({
    account,
    onSearch,
    tab,
}: {
    account?: string;
    onSearch: (next: AccountsSearch, options?: { replace?: boolean }) => void;
    tab: AccountsTab;
}) {
    const { ledger } = useDashboard();
    const { actions, list } = useIntlayer("dashboard-accounts");
    const model = useAccountsModel();
    const { open, sort: saveSort } = useAccountFlows();
    const sort: AccountSort = storedSort(ledger);
    const docked = useDocked();
    // Tied to the row it moved to, so a Back or tab restore never replays the slide.
    const [step, setStep] = useState<{ dir: "next" | "prev"; id: string } | undefined>(undefined);
    const assets = useMemo(() => sortRows(model.assets, sort), [model.assets, sort]);
    const cards = useMemo(() => sortRows(model.cards, sort), [model.cards, sort]);
    const all = useMemo(() => [...assets, ...cards], [assets, cards]);
    const byTab: Record<AccountsTab, readonly AccountRow[]> = { all, archived: [], cards, cash: assets };
    const visible = byTab[tab];
    const selected = visible.find((row) => row.id === account) ?? visible[0] ?? null;
    const index = selected ? visible.findIndex((row) => row.id === selected.id) : -1;
    const empty = all.length === 0;

    const onTab = (next: AccountsTab) => {
        setStep(undefined);
        const nextRows = byTab[next];
        const kept = nextRows.some((row) => row.id === account) ? account : nextRows[0]?.id;
        onSearch({ account: kept, tab: next === "all" ? undefined : next });
    };
    const select = (id: string, options?: { replace?: boolean }) => {
        setStep(undefined);
        onSearch({ account: id }, options);
    };
    const go = (by: 1 | -1) => {
        if (!docked || visible.length === 0) {
            return;
        }
        const at = index === -1 ? 0 : index + by;
        const next = visible[Math.max(0, Math.min(visible.length - 1, at))];
        if (!next || next.id === selected?.id) {
            return;
        }
        setStep({ dir: by === 1 ? "next" : "prev", id: next.id });
        onSearch({ account: next.id }, { replace: true });
    };
    useEventListener(
        (listener) => {
            document.addEventListener("keydown", listener);
            return () => document.removeEventListener("keydown", listener);
        },
        (event: KeyboardEvent) => {
            if (
                !docked ||
                event.isComposing ||
                event.keyCode === IME_KEY_CODE ||
                event.metaKey ||
                event.ctrlKey ||
                event.altKey ||
                (event.target instanceof Element && event.target.closest(TYPING))
            ) {
                return;
            }
            if (event.key === "j" || event.key === "k") {
                event.preventDefault();
                go(event.key === "j" ? 1 : -1);
            }
        }
    );

    return (
        <main className="flex min-h-dvh min-w-0 items-start gap-4 px-4 pb-6 sm:px-6">
            <div className="@container flex min-h-dvh min-w-0 flex-1 flex-col gap-4">
                <AccountsBar
                    subline={list.summary({
                        accounts: list.accountCount({ count: all.length }).value,
                        currencies: list.currencyCount({ count: new Set(all.map((row) => row.currency)).size }).value,
                    })}
                    title={list.title}
                >
                    {empty ? (
                        <Button
                            nativeButton={false}
                            render={<Link to="/import" viewTransition={viewTransition("push-left")} />}
                        >
                            <Glyph icon={Upload04Icon} className="text-muted-foreground" size={16} />
                            {actions.import}
                        </Button>
                    ) : (
                        <>
                            <SortMenu onSort={saveSort} sort={sort} />
                            <Button
                                className="max-sm:hidden"
                                onClick={() => open({ kind: "transfer" })}
                                variant="outline"
                            >
                                <Glyph
                                    icon={ArrowDataTransferHorizontalIcon}
                                    className="text-muted-foreground"
                                    size={16}
                                />
                                {actions.transfer}
                            </Button>
                        </>
                    )}
                    {empty ? null : <AddAccountMenu />}
                </AccountsBar>
                <Kpis model={model} />
                {empty ? (
                    <div className="flex flex-1 flex-col gap-4">
                        <EmptyAccounts />
                        <ArchivedCard />
                    </div>
                ) : (
                    <AccountsTable
                        model={model}
                        onSelect={select}
                        selectedId={docked ? (selected?.id ?? null) : null}
                        sort={sort}
                        tab={tab}
                        onTab={onTab}
                    />
                )}
            </div>
            {docked && selected ? (
                <AccountDock
                    change={model.changes.get(selected.id) ?? 0}
                    index={index}
                    onStep={go}
                    row={selected}
                    rows={visible}
                    step={step?.id === selected.id ? step.dir : undefined}
                />
            ) : null}
        </main>
    );
}
