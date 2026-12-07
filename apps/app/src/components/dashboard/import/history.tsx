import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import CreditCardIcon from "@hugeicons/core-free-icons/CreditCardIcon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import Note01Icon from "@hugeicons/core-free-icons/Note01Icon";
import Undo02Icon from "@hugeicons/core-free-icons/Undo02Icon";
import type { IconSvgElement } from "@hugeicons/react";
import { accountLook } from "@outlayr/money/ledger-log";
import { dayStart, isoDay, wall, wallMidnight } from "@outlayr/money/ledger-zone";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Menu } from "panelui-web/menu";
import { Table } from "panelui-web/table";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Empty } from "@/components/dashboard/home/empty";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { AccountTile } from "@/components/ledger/tiles";
import { IconButton } from "@/components/ui/icon-button";
import { MenuContent } from "@/components/ui/menu-content";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { totalsByCurrency } from "./done-totals";
import { Card, SourceTile } from "./parts";
import { undoable } from "./store";
import type { ImportRecord, ImportSource, ImportStore } from "./store";
import { UndoDialog } from "./undo";

export const HEAD = "h-10 px-3 text-app-caption! leading-4 font-medium first:ps-4 last:pe-4";
export const CELL = "h-[52px] px-3 py-0 align-middle text-app-label! first:ps-4 last:pe-4";
const FIGURE = "dash-figure text-app-body! whitespace-nowrap";
const MS_PER_DAY = 86_400_000;
const RECENT_DAYS = 30;

/** Confirmed entries only: an attempted repair keeps its ids for Undo, whether or not they landed. */
const entryCount = (record: Pick<ImportRecord, "inCount" | "outCount" | "transferIds">) =>
    record.inCount + record.outCount + record.transferIds.length;

export function useRecordDay() {
    const { locale } = useLocale();
    const { ledger } = useDashboard();
    const { offsetAt } = ledger;
    return useMemo(() => {
        const options = {
            day: "numeric",
            month: "short",
            timeZone: "UTC",
        } as const;
        const short = new Intl.DateTimeFormat(locale === "en" ? "en-US" : locale, options);
        const long = new Intl.DateTimeFormat(locale === "en" ? "en-US" : locale, {
            ...options,
            hour: "numeric",
            minute: "2-digit",
        });
        const time = new Intl.DateTimeFormat(locale === "en" ? "en-US" : locale, {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "UTC",
        });
        const at = (instant: number) => wall(instant, offsetAt(instant));
        return {
            long: (instant: number) => long.format(at(instant)),
            short: (instant: number) => short.format(at(instant)),
            time: (instant: number) => time.format(at(instant)),
        };
    }, [locale, offsetAt]);
}

function useAccountNamed() {
    const { ledger } = useDashboard();
    return (id: string) => ledger.books.accounts.find((row) => row.localId === id) ?? null;
}

export function IntoCell({ record }: { record: Pick<ImportRecord, "accountIds"> }) {
    const { home } = useIntlayer("dashboard-import");
    const named = useAccountNamed();
    const [first] = record.accountIds;
    const account = record.accountIds.length === 1 && first ? named(first) : null;
    if (account) {
        return (
            <span className="text-muted-foreground flex min-w-0 items-center gap-2">
                <AccountTile account={accountLook(account)} size="sm" />
                <span className="truncate">{account.name}</span>
                <span className="dash-figure text-app-caption flex-none">{account.currency}</span>
            </span>
        );
    }
    return (
        <span className="text-muted-foreground whitespace-nowrap">
            {record.accountIds.length > 1 ? home.accounts({ count: record.accountIds.length }) : home.noAccount}
        </span>
    );
}

export function NetFigure({ record }: { record: ImportRecord }) {
    const { money } = useDisplayFormat();
    const { ledger } = useDashboard();
    const entryIds = new Set(record.entryIds);
    const transferIds = new Set(record.transferIds);
    const rows = ledger.books.transactions
        .filter((row) => row.deletedAt === null && entryIds.has(row.localId))
        .map((row) => ({
            amount: row.amount,
            categoryId: row.categoryId ?? null,
            currency: row.currency ?? record.currency,
            income: row.income,
        }));
    for (const row of ledger.books.transfers) {
        if (row.deletedAt !== null || !transferIds.has(row.localId)) {
            continue;
        }
        rows.push(
            { amount: row.fromAmount, categoryId: null, currency: row.fromCurrency, income: false },
            { amount: row.toAmount, categoryId: null, currency: row.toCurrency, income: true }
        );
    }
    const totals = totalsByCurrency(rows);
    const undone = record.undoneAt !== null;
    if (totals.length > 1) {
        return (
            <span className={`${FIGURE} flex flex-col ${undone ? "text-muted-foreground line-through" : ""}`}>
                {totals.map((currency) => (
                    <span className={!undone && currency.net > 0 ? "text-app-income" : ""} key={currency.currency}>
                        {money(currency.net, currency.currency, "always")}
                    </span>
                ))}
            </span>
        );
    }
    const [only] = totals;
    const net = only?.net ?? record.in - record.out;
    let tone = "";
    if (undone) {
        tone = "text-muted-foreground line-through";
    } else if (net > 0) {
        tone = "text-app-income";
    }
    return <span className={`${FIGURE} ${tone}`}>{money(net, only?.currency ?? record.currency, "always")}</span>;
}

export function StatusText({ undone }: { undone: boolean }) {
    const { status } = useIntlayer("dashboard-import");
    return (
        <span className={undone ? "text-muted-foreground whitespace-nowrap" : "whitespace-nowrap"}>
            {undone ? status.undone : status.imported}
        </span>
    );
}

/** The ledger's own copy of what an import added, for "See entries" to open the right days and accounts. */
export function useSeeEntries() {
    const { ledger } = useDashboard();
    const navigate = useNavigate();
    return (record: Pick<ImportRecord, "accountIds" | "entryIds" | "transferIds">, uncategorized = false) => {
        const entryIds = new Set(record.entryIds);
        const transferIds = new Set(record.transferIds);
        const dates = [
            ...ledger.books.transactions.filter((row) => entryIds.has(row.localId)).map((row) => row.date),
            ...ledger.books.transfers.filter((row) => transferIds.has(row.localId)).map((row) => row.date),
        ];
        const first = dates.reduce((low, date) => Math.min(low, date), Number.POSITIVE_INFINITY);
        const last = dates.reduce((high, date) => Math.max(high, date), Number.NEGATIVE_INFINITY);
        void navigate({
            search: {
                ...(dates.length > 0 && {
                    from: isoDay(first, ledger.offsetAt(first)),
                    to: isoDay(last, ledger.offsetAt(last)),
                }),
                ...(record.accountIds.length > 0 && { accounts: record.accountIds.join(",") }),
                ...(uncategorized && { category: "uncategorized" }),
            },
            to: "/transactions",
        });
    };
}

function RowMenu({ record, store }: { record: ImportRecord; store: ImportStore }) {
    const { home } = useIntlayer("dashboard-import");
    const see = useSeeEntries();
    return (
        <Menu>
            <Menu.Trigger
                render={
                    <IconButton
                        className="ms-auto"
                        icon={MoreVerticalIcon}
                        label={home.importActions.value}
                        size="sm"
                    />
                }
            />
            <MenuContent align="end" className="w-60">
                {record.undoneAt === null ? <Menu.Item onClick={() => see(record)}>{home.seeEntries}</Menu.Item> : null}
                <Menu.Item onClick={() => store.forget(record.id)} variant="destructive">
                    {home.forget}
                </Menu.Item>
            </MenuContent>
        </Menu>
    );
}

const READ_BY: Record<ImportSource, "readByAi" | "readByDevice" | "readByNotion"> = {
    bluecoins: "readByDevice",
    csv: "readByDevice",
    moneyManager: "readByDevice",
    moneyPro: "readByDevice",
    notion: "readByNotion",
    pdf: "readByAi",
    tuCaja: "readByDevice",
};

function UndoButton({ record, store }: { record: ImportRecord; store: ImportStore }) {
    const { history, undo } = useIntlayer("dashboard-import");
    const standing = store.snapshot().find((row) => row.undoneAt === null) ?? null;
    const latest = undoable(store.snapshot());
    let action: ReactNode = null;
    if (latest?.id === record.id) {
        action = (
            <UndoDialog
                record={record}
                trigger={
                    <Button className="gap-1.5" size="sm" variant="outline">
                        <Glyph icon={Undo02Icon} size={14} />
                        {undo}
                    </Button>
                }
            />
        );
    } else if (standing?.id === record.id) {
        action = (
            <span
                className="text-muted-foreground text-app-caption max-w-[32ch] truncate"
                title={history.undoRepairPending.value}
            >
                {history.undoRepairPending}
            </span>
        );
    }
    return (
        <span className="ms-auto flex items-center gap-1.5">
            {action}
            <RowMenu record={record} store={store} />
        </span>
    );
}

function TimeCell({ record }: { record: ImportRecord }) {
    const day = useRecordDay();
    return (
        <span className="flex flex-col">
            <span className="text-muted-foreground dash-figure leading-4">{day.short(record.at)}</span>
            <span className="text-app-caption text-muted-foreground dash-figure leading-4">{day.time(record.at)}</span>
        </span>
    );
}

export function ImportTable({
    footer,
    records,
    showReadBy = false,
    store,
}: {
    footer?: ReactNode;
    records: readonly ImportRecord[];
    showReadBy?: boolean;
    store: ImportStore;
}) {
    const { columns, history } = useIntlayer("dashboard-import");
    const day = useRecordDay();
    return (
        <>
            <ul className="divide-border divide-y sm:hidden">
                {records.map((record) => (
                    <li className="flex min-w-0 items-start gap-3 px-4 py-3" key={record.id}>
                        <SourceTile size="sm" source={record.source} />
                        <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-baseline gap-2">
                                <b className="text-app-body min-w-0 flex-1 truncate leading-5 font-medium">
                                    {record.name}
                                </b>
                                <span className="dash-figure flex-none">{entryCount(record).toLocaleString()}</span>
                            </div>
                            <div className="text-app-label text-muted-foreground flex flex-wrap items-center gap-x-2">
                                <span className="dash-figure">{day.short(record.at)}</span>
                                <span aria-hidden>·</span>
                                <IntoCell record={record} />
                                <span aria-hidden>·</span>
                                <StatusText undone={record.undoneAt !== null} />
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                                <NetFigure record={record} />
                                <UndoButton record={record} store={store} />
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
            <div className="max-sm:hidden">
                <Table containerClassName="overflow-x-auto" density="compact">
                    <Table.Header>
                        <Table.Row className="border-b-0">
                            <Table.Head className={HEAD}>{columns.date}</Table.Head>
                            <Table.Head className={HEAD}>{columns.source}</Table.Head>
                            <Table.Head className={HEAD}>{columns.into}</Table.Head>
                            {showReadBy ? <Table.Head className={HEAD}>{history.readBy}</Table.Head> : null}
                            <Table.Head align="end" className={HEAD}>
                                {columns.entries}
                            </Table.Head>
                            <Table.Head align="end" className={HEAD}>
                                {columns.net}
                            </Table.Head>
                            <Table.Head className={HEAD}>{columns.status}</Table.Head>
                            <Table.Head className={HEAD} />
                        </Table.Row>
                    </Table.Header>
                    <Table.Body>
                        {records.map((record) => (
                            <Table.Row key={record.id}>
                                <Table.Cell className={CELL}>
                                    <TimeCell record={record} />
                                </Table.Cell>
                                <Table.Cell className={CELL}>
                                    <span className="flex min-w-0 items-center gap-2.5 font-medium">
                                        <SourceTile size="sm" source={record.source} />
                                        <span className="max-w-56 truncate">{record.name}</span>
                                    </span>
                                </Table.Cell>
                                <Table.Cell className={CELL}>
                                    <IntoCell record={record} />
                                </Table.Cell>
                                {showReadBy ? (
                                    <Table.Cell className={`${CELL} text-muted-foreground`}>
                                        {history[READ_BY[record.source]]}
                                    </Table.Cell>
                                ) : null}
                                <Table.Cell align="end" className={`${CELL} ${FIGURE}`}>
                                    {entryCount(record).toLocaleString()}
                                </Table.Cell>
                                <Table.Cell align="end" className={CELL}>
                                    <NetFigure record={record} />
                                </Table.Cell>
                                <Table.Cell className={`${CELL} text-muted-foreground`}>
                                    <StatusText undone={record.undoneAt !== null} />
                                </Table.Cell>
                                <Table.Cell align="end" className={`${CELL} w-0`}>
                                    <UndoButton record={record} store={store} />
                                </Table.Cell>
                            </Table.Row>
                        ))}
                    </Table.Body>
                </Table>
            </div>
            {footer}
        </>
    );
}

type Span = "30" | "all" | "year";

interface Filters {
    account: string | null;
    source: ImportSource | null;
    span: Span;
}

const SOURCES: readonly ImportSource[] = ["csv", "pdf", "notion", "moneyManager", "tuCaja", "bluecoins", "moneyPro"];

function FilterChip({
    active,
    children,
    icon,
    options,
}: {
    active: boolean;
    children: ReactNode;
    icon: IconSvgElement;
    options: readonly { label: ReactNode; on: boolean; pick: () => void; value: string }[];
}) {
    return (
        <Menu>
            <Menu.Trigger
                render={
                    <Button
                        className={`rounded-app-sm h-8 gap-1.5 px-3 ${active ? "border-primary/40 bg-primary/8" : ""}`}
                        size="sm"
                        variant="outline"
                    />
                }
            >
                <Glyph className="text-muted-foreground" icon={icon} size={14} />
                {children}
            </Menu.Trigger>
            <MenuContent className="max-h-80 w-60 overflow-y-auto">
                {options.map((option) => (
                    <Menu.CheckboxItem checked={option.on} key={option.value} onCheckedChange={option.pick}>
                        {option.label}
                    </Menu.CheckboxItem>
                ))}
            </MenuContent>
        </Menu>
    );
}

/** History keeps its filters in the tab's own state; only `tab` lives in the URL. */
export function HistoryView({ records, store }: { records: readonly ImportRecord[]; store: ImportStore }) {
    const { flow, history, sources } = useIntlayer("dashboard-import");
    const named = useAccountNamed();
    const [filters, setFilters] = useState<Filters>({ account: null, source: null, span: "all" });
    const { ledger } = useDashboard();
    const nowDay = isoDay(ledger.now, ledger.offsetAt(ledger.now));
    const yearStart = dayStart(wallMidnight(`${nowDay.slice(0, 4)}-01-01`), ledger.offsetAt);
    const shown = records.filter(
        (record) =>
            (filters.source === null || record.source === filters.source) &&
            (filters.account === null || record.accountIds.includes(filters.account)) &&
            (filters.span === "all" ||
                record.at >= (filters.span === "year" ? yearStart : ledger.now - RECENT_DAYS * MS_PER_DAY))
    );
    const sourceName: Record<ImportSource, ReactNode> = {
        bluecoins: sources.bluecoins,
        csv: sources.csv,
        moneyManager: sources.moneyManager,
        moneyPro: sources.moneyPro,
        notion: sources.notion,
        pdf: sources.pdf,
        tuCaja: sources.tuCaja,
    };
    const accountIds = [...new Set(records.flatMap((record) => record.accountIds))];
    const set = (change: Partial<Filters>) => setFilters((current) => ({ ...current, ...change }));
    const spans: readonly [Span, ReactNode][] = [
        ["all", history.anyTime],
        ["30", history.last30],
        ["year", history.thisYear],
    ];
    const entries = shown.reduce((sum, record) => sum + (record.undoneAt === null ? entryCount(record) : 0), 0);
    const clear = () => setFilters({ account: null, source: null, span: "all" });
    return (
        <div className="mt-4 flex flex-1 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
                <FilterChip
                    active={filters.source !== null}
                    icon={Note01Icon}
                    options={[
                        {
                            label: history.allSources,
                            on: filters.source === null,
                            pick: () => set({ source: null }),
                            value: "all",
                        },
                        ...SOURCES.filter((source) => records.some((record) => record.source === source)).map(
                            (source) => ({
                                label: sourceName[source],
                                on: filters.source === source,
                                pick: () => set({ source }),
                                value: source,
                            })
                        ),
                    ]}
                >
                    {filters.source === null ? history.source : sourceName[filters.source]}
                </FilterChip>
                <FilterChip
                    active={filters.account !== null}
                    icon={CreditCardIcon}
                    options={[
                        {
                            label: history.allAccounts,
                            on: filters.account === null,
                            pick: () => set({ account: null }),
                            value: "all",
                        },
                        ...accountIds.map((id) => ({
                            label: named(id)?.name ?? id,
                            on: filters.account === id,
                            pick: () => set({ account: id }),
                            value: id,
                        })),
                    ]}
                >
                    {filters.account === null ? history.account : (named(filters.account)?.name ?? history.account)}
                </FilterChip>
                <FilterChip
                    active={filters.span !== "all"}
                    icon={Calendar03Icon}
                    options={spans.map(([span, label]) => ({
                        label,
                        on: filters.span === span,
                        pick: () => set({ span }),
                        value: span,
                    }))}
                >
                    {filters.span === "all" ? history.date : spans.find(([span]) => span === filters.span)?.[1]}
                </FilterChip>
                <span className="text-muted-foreground text-app-label dash-figure ms-auto px-1">
                    {flow.historyImports({ count: shown.length })}, {flow.historyEntries({ count: entries })}
                </span>
            </div>
            <Card
                className="flex-1"
                footer={
                    <>
                        <span className="text-muted-foreground">{history.onlyLast}</span>
                        <span className="text-muted-foreground">{flow.filesStay}</span>
                    </>
                }
            >
                {shown.length === 0 ? (
                    <Empty
                        action={
                            <Button onClick={clear} size="sm" variant="outline">
                                {flow.clear}
                            </Button>
                        }
                        body={history.noMatch}
                        kind="panel"
                        title={history.noMatch}
                    />
                ) : (
                    <ImportTable
                        key={`${filters.source}-${filters.account}-${filters.span}`}
                        records={shown}
                        showReadBy
                        store={store}
                    />
                )}
            </Card>
        </div>
    );
}
