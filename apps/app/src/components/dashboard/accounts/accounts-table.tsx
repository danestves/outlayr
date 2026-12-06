import Archive02Icon from "@hugeicons/core-free-icons/Archive02Icon";
import ArrowDataTransferHorizontalIcon from "@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import InboxUploadIcon from "@hugeicons/core-free-icons/InboxUploadIcon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import TransactionHistoryIcon from "@hugeicons/core-free-icons/TransactionHistoryIcon";
import { isoDay } from "@outlayr/money/ledger-zone";
import { useOnMount } from "@outlayr/shared/lifecycle";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Menu } from "panelui-web/menu";
import { Table } from "panelui-web/table";
import { Tabs } from "panelui-web/tabs";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { Empty } from "@/components/dashboard/home/empty";
import { useDateFormat, titled, useWholeMoney } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { AccountTile } from "@/components/ledger/tiles";
import { MenuContent } from "@/components/ui/menu-content";
import { archivedAccount } from "@/lib/account-writes";
import { addDays } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { useDocked } from "../insights/use-wide";
import { Card, Cell, DataTable, ICON_TILE, ROW, rateText } from "./accounts-ui";
import { useAccountFlows } from "./flows";
import { Glyph } from "./glyph";
import {
    archivedRows,
    creditLine,
    inMain,
    isCard,
    openCycle,
    ratesFor,
    sortRows,
    statementOf,
    upcomingRows,
} from "./model";
import type { AccountRow, AccountSort, AccountsModel, ArchivedRow, UpcomingRow } from "./model";
import { Meter, Spark } from "./parts";
import type { AccountsTab } from "./search";

const OPEN = "before:absolute before:inset-y-0 before:start-0 before:w-0.5 before:bg-app-tint before:content-['']";
const TABS: readonly AccountsTab[] = ["all", "cash", "cards", "archived"];
const STRIP_ROWS = 3;
const UPCOMING_DAYS = 30;

/** The rows that were already on the first paint must not animate; only rows added later do. */
function useRowsEnter() {
    const [entered, setEntered] = useState(false);
    useOnMount(() => {
        setEntered(true);
    });
    return entered ? { "data-rows-enter": "" } : {};
}

/** A selected row on the first paint keeps a still bar; only a later selection grows one. */
function useBar(selected: string | null) {
    const [bar, setBar] = useState({ animate: false, id: selected });
    if (bar.id !== selected) {
        setBar({ animate: true, id: selected });
    }
    return (id: string) => (id === selected ? cn(OPEN, bar.animate && "app-bar-in") : "");
}

function GroupRow({ count, label, total }: { count: number; label: ReactNode; total: string }) {
    return (
        <Table.Row className="bg-muted/40 hover:bg-muted/40">
            <Table.Cell className="text-app-label overflow-visible font-medium">
                <span className="flex items-center gap-2 whitespace-nowrap">
                    {label}
                    <span className="text-muted-foreground font-mono font-normal tabular-nums">{count}</span>
                </span>
            </Table.Cell>
            <Table.Cell />
            <Table.Cell />
            <Table.Cell />
            <Table.Cell align="end" className="text-muted-foreground font-mono tabular-nums">
                {total}
            </Table.Cell>
        </Table.Row>
    );
}

function AccountNote({ row }: { row: AccountRow }) {
    const { ledger } = useDashboard();
    const { flows, table } = useIntlayer("dashboard-accounts");
    const date = useDateFormat();
    if (isCard(row)) {
        if (row.statementDay === null || row.paymentDay === null) {
            return (
                <>
                    {flows.cardOrLoan} · {row.currency}
                </>
            );
        }
        const cycle = openCycle(row.statementDay, row.paymentDay, ledger.today);
        return table.cardDates({ closes: date.day(cycle.closesOn), due: date.day(cycle.dueOn) });
    }
    const kind = row.look.icon === "Wallet01" ? flows.cash : flows.bank;
    return (
        <>
            {kind} · {row.currency}
        </>
    );
}

function MonthCell({ line, row }: { line: readonly number[]; row: AccountRow }) {
    const { card, detail } = useIntlayer("dashboard-accounts");
    const { whole } = useWholeMoney(row.currency);
    if (!isCard(row)) {
        return (
            <Cell>
                <Spark
                    className="w-30"
                    color={(line.at(-1) ?? 0) >= (line[0] ?? 0) ? "success" : "destructive"}
                    height={26}
                    values={line}
                />
            </Cell>
        );
    }
    if (row.creditLimit === null || row.creditLimit <= 0) {
        return <Cell className="text-muted-foreground">{card.noLimit}</Cell>;
    }
    const ratio = Math.max(0, -row.balance / row.creditLimit);
    return (
        <Cell>
            <Meter className="app-segment-in w-30" max={1} value={Math.min(1, ratio)} />
            <small className="text-muted-foreground mt-1 block font-mono text-xs leading-4 tabular-nums">
                {detail.ofLimit({ limit: whole(row.creditLimit), percent: String(Math.round(ratio * 100)) })}
            </small>
        </Cell>
    );
}

function BalanceCell({ row }: { row: AccountRow }) {
    const { ledger } = useDashboard();
    const { money } = useDisplayFormat();
    const foreign = row.currency !== ledger.currency;
    return (
        <Cell figure>
            <span className="block">{money(row.balance, row.currency)}</span>
            {foreign ? (
                <span className="text-muted-foreground block font-mono text-xs font-normal tabular-nums">
                    {row.exact ? "" : "~"}
                    {money(row.value, ledger.currency)}
                </span>
            ) : null}
        </Cell>
    );
}

function ArchivedMenu({ row }: { row: ArchivedRow }) {
    const { ledger } = useDashboard();
    const { actions, flows } = useIntlayer("dashboard-accounts");
    const { open } = useAccountFlows();
    const committer = useLedgerCommitter();
    const navigate = useNavigate();
    const restore = () => {
        const account = ledger.books.accounts.find((each) => each.localId === row.id);
        if (account) {
            void committer.commit([archivedAccount(account, null, Date.now())], {
                failed: flows.restoreFailed({ name: row.name }).value,
            });
        }
    };
    return (
        <Menu>
            <Menu.Trigger
                aria-label={actions.more({ name: row.name }).value}
                render={<Button className="text-muted-foreground -mx-2" size="icon-sm" variant="ghost" />}
            >
                <Glyph icon={MoreVerticalIcon} size={17} />
            </Menu.Trigger>
            <MenuContent align="end" alignOffset={-4} className="w-55" sideOffset={4}>
                <Menu.Item onClick={restore}>
                    <Glyph icon={InboxUploadIcon} size={16} />
                    {flows.restore}
                </Menu.Item>
                <Menu.Item onClick={() => navigate({ search: { accounts: row.id, span: "all" }, to: "/transactions" })}>
                    <Glyph icon={TransactionHistoryIcon} size={16} />
                    {flows.seeTransactions}
                </Menu.Item>
                <Menu.Separator />
                <Menu.Item variant="destructive" onClick={() => open({ accountId: row.id, kind: "delete" })}>
                    <Glyph icon={Delete02Icon} size={16} />
                    {actions.delete}
                </Menu.Item>
            </MenuContent>
        </Menu>
    );
}

function ArchivedRows({ rows }: { rows: readonly ArchivedRow[] }) {
    const { columns, flows } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    return (
        <DataTable
            density="comfortable"
            head={[columns.account, flows.lastEntry, columns.balance, ""]}
            phoneHidden={[2]}
        >
            {rows.map((row) => (
                <Table.Row className="hover:bg-app-hover" key={row.id}>
                    <Cell>
                        <div className="flex min-w-0 items-center gap-2.5">
                            <span className="shrink-0 opacity-60">
                                <AccountTile account={row.look} size="logo" />
                            </span>
                            <div className="min-w-0">
                                <b className="text-muted-foreground text-app-label block truncate font-medium">
                                    {row.name}
                                </b>
                                <small className="text-muted-foreground block truncate text-xs leading-4">
                                    {row.currency} · {flows.archivedOn({ date: date.day(row.archivedDay) })}
                                </small>
                            </div>
                        </div>
                    </Cell>
                    <Cell className="text-muted-foreground font-mono tabular-nums">
                        {row.lastDay === null ? "" : date.full(row.lastDay ?? row.archivedDay)}
                    </Cell>
                    <Cell className="text-muted-foreground" figure>
                        {money(row.balance, row.currency)}
                    </Cell>
                    <Cell className="w-10">
                        <ArchivedMenu row={row} />
                    </Cell>
                </Table.Row>
            ))}
        </DataTable>
    );
}

/** The archived shelf on its own, for a ledger with no open accounts to show a table for. */
export function ArchivedCard() {
    const { ledger } = useDashboard();
    const { flows } = useIntlayer("dashboard-accounts");
    const [open, setOpen] = useState(false);
    const rows = useMemo(() => archivedRows(ledger), [ledger]);
    if (rows.length === 0) {
        return null;
    }
    const toggle = (
        <Button
            aria-expanded={open}
            aria-label={flows.archived.value}
            className="text-muted-foreground -my-1.5"
            onClick={() => setOpen(!open)}
            size="icon-sm"
            variant="ghost"
        >
            <Glyph icon={open ? ArrowUp01Icon : ArrowDown01Icon} size={18} />
        </Button>
    );
    if (!open) {
        return (
            <Frame className="min-w-0" variant="plain">
                <Frame.Panel className="h-12 flex-row items-center gap-2 divide-y-0 ps-5 pe-3">
                    <Glyph icon={Archive02Icon} className="text-muted-foreground shrink-0" size={16} />
                    <h2 className="text-app-label font-medium">{flows.archived}</h2>
                    <span className="text-muted-foreground text-app-label font-mono tabular-nums">{rows.length}</span>
                    <span className="ms-auto">{toggle}</span>
                </Frame.Panel>
            </Frame>
        );
    }
    return (
        <Card
            action={toggle}
            aside={<span className="font-sans tracking-normal">{flows.archivedNote}</span>}
            className="flex-1"
            count={rows.length}
            title={
                <span className="inline-flex items-center gap-3">
                    <Glyph icon={Archive02Icon} className="shrink-0" size={16} />
                    {flows.archived}
                </span>
            }
        >
            <Skeleton loading={rows.some((row) => row.lastDay === undefined)}>
                <ArchivedRows rows={rows} />
            </Skeleton>
        </Card>
    );
}

export function AccountsTable({
    model,
    onSelect,
    selectedId,
    sort,
    tab,
    onTab,
}: {
    model: AccountsModel;
    onSelect: (id: string) => void;
    selectedId: string | null;
    sort: AccountSort;
    tab: AccountsTab;
    onTab: (tab: AccountsTab) => void;
}) {
    const { ledger } = useDashboard();
    const { columns, list, table } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const { locale } = useLocale();
    const docked = useDocked();
    const navigate = useNavigate();
    const rowsEnter = useRowsEnter();
    const bar = useBar(selectedId);
    const assets = useMemo(() => sortRows(model.assets, sort), [model.assets, sort]);
    const cards = useMemo(() => sortRows(model.cards, sort), [model.cards, sort]);
    const all = useMemo(() => [...assets, ...cards], [assets, cards]);
    const byTab = { all, cards, cash: assets } as const;
    const visible = byTab[tab === "archived" ? "all" : tab];
    const names = {
        all: table.all.value,
        archived: table.archived.value,
        cards: table.cards.value,
        cash: table.cash.value,
    } satisfies Record<AccountsTab, string>;
    const counts = {
        all: all.length,
        archived: model.archived.length,
        cards: cards.length,
        cash: assets.length,
    } satisfies Record<AccountsTab, number>;
    const rates = model.multi
        ? ratesFor(
              ledger,
              model.rows.map((row) => row.currency)
          )
        : [];
    const archivedIn = model.archived.map((row) => inMain(ledger, row.balance, row.currency));
    const archivedTotal = `${archivedIn.every((each) => each.exact) ? "" : "~"}${money(
        archivedIn.reduce((sum, each) => sum + each.value, 0),
        ledger.currency
    )}`;
    const shown = tab === "archived" ? model.archived.length : visible.length;
    const every = all.length + model.archived.length;
    const count = (value: number) => value.toLocaleString(locale);
    const openRow = (row: AccountRow) => {
        if (docked) {
            onSelect(row.id);
            return;
        }
        navigate({
            params: { accountId: row.id },
            to: "/accounts/$accountId",
            viewTransition: viewTransition("push-left"),
        });
    };
    const renderRow = (each: AccountRow) => {
        const change = model.changes.get(each.id) ?? 0;
        const valued = inMain(ledger, change, each.currency);
        const line = model.recent.get(each.id) ?? [];
        const selected = selectedId === each.id;
        const checked =
            each.checkedAt === null ? "-" : date.day(isoDay(each.checkedAt, ledger.offsetAt(each.checkedAt)));
        return (
            <Table.Row
                aria-selected={selected}
                className="hover:bg-app-hover aria-selected:bg-app-tint/10 relative"
                key={each.id}
            >
                <Table.Cell className={`w-full max-w-0 ${bar(each.id)}`}>
                    <button
                        aria-current={selected ? "true" : undefined}
                        className="flex w-full min-w-0 items-center gap-2.5 text-start outline-none after:absolute after:inset-0 focus-visible:underline"
                        onClick={() => openRow(each)}
                        type="button"
                    >
                        <AccountTile account={each.look} size="logo" />
                        <span className="min-w-0">
                            <b className="text-app-label block truncate font-medium">{each.name}</b>
                            <small className="text-muted-foreground text-app-caption block truncate">
                                <AccountNote row={each} />
                            </small>
                        </span>
                    </button>
                </Table.Cell>
                <MonthCell line={line} row={each} />
                <Cell>
                    <span
                        className={`font-mono tabular-nums ${valued.value >= 0 ? "text-app-income" : "text-app-spend"}`}
                    >
                        {valued.exact ? "" : "~"}
                        {money(valued.value, ledger.currency, "always")}
                    </span>
                </Cell>
                <Cell className="text-muted-foreground">{checked}</Cell>
                <BalanceCell row={each} />
            </Table.Row>
        );
    };
    const totalOf = (rows: readonly AccountRow[]) =>
        `${rows.every((each) => each.exact) ? "" : "~"}${money(
            rows.reduce((sum, each) => sum + each.value, 0),
            ledger.currency
        )}`;
    const body = () => {
        if (tab === "archived") {
            if (model.archived.length === 0) {
                return <EmptyTab archived />;
            }
            return (
                <Skeleton loading={model.archived.some((each) => each.lastDay === undefined)}>
                    <ArchivedRows rows={model.archived} />
                </Skeleton>
            );
        }
        if (visible.length === 0) {
            return <EmptyTab />;
        }
        return (
            <DataTable
                head={[columns.account, columns.days30, columns.change, columns.checked, columns.balance]}
                numbers={3}
                phoneHidden={[2, 4]}
            >
                {tab === "all" ? (
                    <>
                        <GroupRow count={assets.length} label={table.cash} total={totalOf(assets)} />
                        {assets.map(renderRow)}
                        <GroupRow count={cards.length} label={list.cards} total={totalOf(cards)} />
                        {cards.map(renderRow)}
                        <Table.Row className="hover:bg-app-hover relative">
                            <Table.Cell className="overflow-visible">
                                <button
                                    className="text-app-label flex w-full items-center gap-2 text-start font-medium outline-none after:absolute after:inset-0 focus-visible:underline"
                                    onClick={() => onTab("archived")}
                                    type="button"
                                >
                                    <Glyph icon={Archive02Icon} className="text-muted-foreground shrink-0" size={16} />
                                    {table.archived}
                                    <span className="text-muted-foreground font-mono font-normal tabular-nums">
                                        {count(model.archived.length)}
                                    </span>
                                </button>
                            </Table.Cell>
                            <Table.Cell />
                            <Table.Cell />
                            <Table.Cell />
                            <Table.Cell align="end" className="text-muted-foreground font-mono tabular-nums">
                                {archivedTotal}
                            </Table.Cell>
                        </Table.Row>
                    </>
                ) : (
                    visible.map(renderRow)
                )}
            </DataTable>
        );
    };
    return (
        <section className="rounded-app-xl bg-card @container flex min-w-0 flex-col overflow-hidden border">
            <div className="flex min-w-0 items-end gap-2 border-b px-3">
                <Tabs
                    className="min-w-0 flex-1"
                    onValueChange={(value: string) => {
                        const picked = TABS.find((each) => each === value);
                        if (picked) {
                            onTab(picked);
                        }
                    }}
                    value={tab}
                    variant="underline"
                >
                    <Tabs.List className="w-full max-w-full [scrollbar-width:none] flex-nowrap overflow-x-auto border-b-0 mask-r-from-[calc(100%-2rem)] pe-8 [&::-webkit-scrollbar]:hidden">
                        {TABS.map((each) => (
                            <Tabs.Trigger key={each} value={each}>
                                {names[each]}
                                <Tabs.Badge className="font-mono tabular-nums">{count(counts[each])}</Tabs.Badge>
                            </Tabs.Trigger>
                        ))}
                    </Tabs.List>
                </Tabs>
            </div>
            <div
                aria-label={names[tab]}
                className={`@container border-t ${tab === "archived" ? "" : "@max-2xl:[&_tr>*:nth-child(4)]:hidden"}`}
                role="tabpanel"
                {...rowsEnter}
            >
                {body()}
            </div>
            <Strip cards={cards} tab={tab} />
            <footer className="text-app-label flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-2">
                <span className="text-muted-foreground font-mono tabular-nums">
                    {table.showing({ shown: count(shown), total: count(every) })}
                </span>
                {rates.length === 0 ? null : (
                    <span className="text-muted-foreground ms-auto flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
                        {rates.map((rate) => (
                            <span className={rate.exact ? "" : "text-app-warn"} key={`${rate.from}${rate.to}`}>
                                {list.rateTo({ from: rate.from, to: rate.to })} {rateText(rate.rate)}
                            </span>
                        ))}
                        <span className="font-sans">
                            {list.rates} {date.day(ledger.today)}
                        </span>
                    </span>
                )}
            </footer>
        </section>
    );
}

function EmptyTab({ archived = false }: { archived?: boolean }) {
    const { columns, flows, table } = useIntlayer("dashboard-accounts");
    if (archived) {
        return (
            <Empty
                columns={[
                    { bar: "w-36", lead: true },
                    { bar: "w-24", className: "max-sm:hidden" },
                    { align: "end", bar: "w-24" },
                    { bar: "hidden" },
                ]}
                head={[columns.account, flows.lastEntry, columns.balance, ""]}
                kind="list"
                title={table.none}
            />
        );
    }
    return (
        <Empty
            columns={[
                { bar: "w-36", lead: true },
                { bar: "w-20" },
                { bar: "w-16" },
                { bar: "w-20" },
                { align: "end", bar: "w-24" },
            ]}
            head={[columns.account, columns.days30, columns.change, columns.checked, columns.balance]}
            kind="list"
            title={table.none}
        />
    );
}

function Strip({ cards, tab }: { cards: readonly AccountRow[]; tab: AccountsTab }) {
    return (
        <div className="grid grid-cols-1 border-t @2xl:grid-cols-2 @2xl:divide-x">
            {tab === "cards" ? (
                <>
                    <PaymentsDue cards={cards} />
                    <CreditAvailable cards={cards} />
                </>
            ) : (
                <>
                    <UpcomingColumn />
                    <TransfersColumn />
                </>
            )}
        </div>
    );
}

function ColumnHeader({ aside, title }: { aside?: ReactNode; title: ReactNode }) {
    return (
        <div className="mb-2 flex items-baseline gap-2">
            <h2 className="text-app-label font-semibold">{title}</h2>
            {aside ? (
                <span className="text-app-label text-muted-foreground ms-auto font-mono tabular-nums">{aside}</span>
            ) : null}
        </div>
    );
}

function UpcomingColumn() {
    const { ledger, overview } = useDashboard();
    const { list, table } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const rows = upcomingRows(ledger, overview, addDays(ledger.today, UPCOMING_DAYS)).slice(0, STRIP_ROWS);
    const unvalued = rows.some((each) => each.value === null);
    const total = rows.reduce((sum, each) => sum + (each.value ?? 0) * (each.income ? -1 : 1), 0);
    const titleOf = ({ source }: UpcomingRow) => {
        if (source.kind === "charge") {
            return source.charge.note;
        }
        if (source.kind === "statement") {
            return source.accountName;
        }
        const name = source.name || list.planFallback.value;
        return source.sequence > 0 ? list.planNth({ count: source.count, name, sequence: source.sequence }) : name;
    };
    return (
        <div className="min-w-0 px-4 py-3">
            <ColumnHeader aside={unvalued ? null : money(total, ledger.currency)} title={list.upcoming} />
            {rows.length === 0 ? (
                <p className="text-muted-foreground text-app-label py-2">{table.none}</p>
            ) : (
                rows.map((each) => (
                    <div className={ROW} key={each.id}>
                        <span className="text-muted-foreground w-12 shrink-0 font-mono font-normal tabular-nums">
                            {date.day(each.day)}
                        </span>
                        <span className="min-w-0 truncate">{titleOf(each)}</span>
                        <span
                            className={`ms-auto font-mono font-normal whitespace-nowrap tabular-nums ${each.income ? "text-app-income" : ""}`}
                        >
                            {money(each.amount, each.currency)}
                        </span>
                    </div>
                ))
            )}
        </div>
    );
}

function TransfersColumn() {
    const { ledger } = useDashboard();
    const { list, table } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const { locale } = useLocale();
    const transfers = ledger.transfers.toSorted((a, b) => b.at - a.at).slice(0, STRIP_ROWS);
    const month = titled(date.month(ledger.today.slice(0, 7)), locale);
    const inMonth = ledger.transfers.filter((each) => each.day.slice(0, 7) === ledger.today.slice(0, 7)).length;
    return (
        <div className="min-w-0 px-4 py-3">
            <ColumnHeader aside={table.transfersIn({ count: inMonth, month })} title={list.transfers} />
            {transfers.length === 0 ? (
                <p className="text-muted-foreground text-app-label py-2">{table.none}</p>
            ) : (
                transfers.map((transfer) => (
                    <div className={ROW} key={transfer.id}>
                        <span className={ICON_TILE}>
                            <Glyph icon={ArrowDataTransferHorizontalIcon} size={14} />
                        </span>
                        <span className="min-w-0 truncate">
                            {table.transferMove({
                                from: ledger.accounts.get(transfer.fromId)?.name ?? "",
                                to: ledger.accounts.get(transfer.toId)?.name ?? "",
                            })}
                        </span>
                        <span className="text-muted-foreground ms-auto font-mono font-normal whitespace-nowrap tabular-nums">
                            {date.day(transfer.day)}
                        </span>
                        <span className="font-mono whitespace-nowrap tabular-nums">
                            {money(transfer.sent, transfer.sentCurrency)}
                        </span>
                    </div>
                ))
            )}
        </div>
    );
}

function PaymentsDue({ cards }: { cards: readonly AccountRow[] }) {
    const { ledger } = useDashboard();
    const { list, table } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const rows = cards.flatMap((card) => {
        const statement = statementOf(ledger, card);
        return statement && statement.due !== null && statement.due > 0
            ? [{ card, day: statement.cycle.dueOn, due: statement.due }]
            : [];
    });
    return (
        <div className="min-w-0 px-4 py-3">
            <ColumnHeader aside={list.cardCount({ count: rows.length })} title={table.paymentsDue} />
            {rows.length === 0 ? (
                <p className="text-muted-foreground text-app-label py-2">{table.none}</p>
            ) : (
                rows.map(({ card, day, due }) => (
                    <div className={ROW} key={card.id}>
                        <span className="text-muted-foreground w-12 shrink-0 font-mono font-normal tabular-nums">
                            {date.day(day)}
                        </span>
                        <AccountTile account={card.look} size="logo" />
                        <span className="min-w-0 truncate">{card.name}</span>
                        <span className="ms-auto font-mono font-normal whitespace-nowrap tabular-nums">
                            {money(due, card.currency)}
                        </span>
                    </div>
                ))
            )}
        </div>
    );
}

function CreditAvailable({ cards }: { cards: readonly AccountRow[] }) {
    const { ledger } = useDashboard();
    const { table } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const line = creditLine(ledger, cards);
    return (
        <div className="min-w-0 px-4 py-3">
            <ColumnHeader
                aside={line ? `${line.exact ? "" : "~"}${money(line.available, ledger.currency)}` : null}
                title={table.creditAvailable}
            />
            {cards.length === 0 ? (
                <p className="text-muted-foreground text-app-label py-2">{table.none}</p>
            ) : (
                cards.map((card) => {
                    const limit = card.creditLimit;
                    const available = limit === null ? null : Math.max(0, limit + card.balance);
                    const used = limit !== null && limit > 0 ? Math.min(1, Math.max(0, -card.balance / limit)) : 0;
                    return (
                        <div className={ROW} key={card.id}>
                            <AccountTile account={card.look} size="logo" />
                            <span className="min-w-0 truncate">{card.name}</span>
                            {available === null ? (
                                <span className="text-muted-foreground ms-auto text-xs">-</span>
                            ) : (
                                <>
                                    <Meter className="app-segment-in ms-4 w-16" max={1} value={used} />
                                    <span className="ms-auto font-mono font-normal whitespace-nowrap tabular-nums">
                                        {money(available, card.currency)}
                                    </span>
                                </>
                            )}
                        </div>
                    );
                })
            )}
        </div>
    );
}
