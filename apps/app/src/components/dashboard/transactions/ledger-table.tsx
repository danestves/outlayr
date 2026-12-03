import Calendar02Icon from "@hugeicons/core-free-icons/Calendar02Icon";
import RepeatIcon from "@hugeicons/core-free-icons/RepeatIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Avatar } from "panelui-web/avatar";
import { Badge } from "panelui-web/badge";
import { Table } from "panelui-web/table";
import { Fragment, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Empty } from "@/components/dashboard/home/empty";
import type { EmptyColumn, EmptyContent } from "@/components/dashboard/home/empty";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { FeeTile, MerchantTile, TransferTile } from "@/components/ledger/tiles";
import { Checkbox } from "@/components/ui/checkbox";
import { UNCATEGORIZED_ID } from "@/lib/dashboard-series-ledger";
import type { LedgerRow, LedgerTransfer } from "@/lib/dashboard-series-ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { photoSrc } from "@/lib/photo-src";
import { cn } from "@/lib/utils";

import { useDateFormat } from "../home/format";
import { figureOf } from "../home/rows";
import type { FoldedRow } from "../home/rows";
import type { Column, LayoutControls } from "./columns";
import { dayRunsOf, installmentTags } from "./model";
import type { DayRun } from "./model";
import type { EntryAuthors } from "./use-entry-authors";
import type { LedgerList } from "./use-ledger-list";

const FIGURE = "font-mono tabular-nums";
const MUTED = "text-muted-foreground truncate";
const ROW = "group/row relative hover:bg-app-hover aria-selected:bg-app-tint/10";
const OPEN = "before:absolute before:inset-y-0 before:start-0 before:w-0.5 before:bg-app-tint before:content-['']";
const NO_ROWS: readonly FoldedRow[] = [];
const PICK = "relative z-1 w-10 pe-0";
const CAPTION = "text-muted-foreground text-app-caption block truncate font-normal";
const ENTRY_COLUMNS: readonly Column[] = [
    "merchant",
    "category",
    "tags",
    "account",
    "loggedBy",
    "date",
    "notes",
    "paidVia",
    "amount",
];

type HeadKey = Column | "fee" | "from" | "note" | "to";

export interface TablePicking {
    all: boolean;
    ids: ReadonlySet<string>;
    onPick: (id: string) => void;
    onPickAll: () => void;
    some: boolean;
}

interface CaptionExtra {
    account?: string;
    color?: string;
    tags?: string;
}

/** Ordered by the width at which a caption part hides, so separators can hide with the parts before them. */
const HIDE_AT = ["@xl:hidden", "@3xl:hidden", "@4xl:hidden", "@5xl:hidden", ""] as const;

interface CaptionPart {
    hide: number;
    key: string;
    node: ReactNode;
}

interface LedgerTableProps {
    authors: EntryAuthors;
    empty?: EmptyContent;
    renderAmount: (row: LedgerRow, content: ReactNode) => ReactNode;
    renderCategory: (row: LedgerRow, content: ReactNode) => ReactNode;
    renderTags: (row: LedgerRow, content: ReactNode) => ReactNode;
    grouped?: boolean;
    label: string;
    layout: LayoutControls;
    list: LedgerList;
    /** Every row the paged `rows` came from, so a day cut by a page edge keeps its whole count and net. */
    listed: readonly FoldedRow[];
    onOpen: (row: FoldedRow) => void;
    picking: TablePicking;
    renderMenu: (row: FoldedRow) => ReactNode;
    rows: readonly FoldedRow[];
    selected: string | null;
    transfers: boolean;
    upcoming?: readonly FoldedRow[];
}

export function LedgerTable({
    authors,
    empty,
    grouped = false,
    renderAmount,
    renderCategory,
    renderTags,
    label,
    layout,
    list,
    listed,
    onOpen,
    picking,
    renderMenu,
    rows,
    selected,
    transfers,
    upcoming = NO_ROWS,
}: LedgerTableProps) {
    const { ledger } = useDashboard();
    const words = useIntlayer("dashboard-ledger");
    const { bulk, installmentOf, kind, recurring } = useIntlayer("dashboard-transactions");
    const { moneyGroups } = useDisplayFormat();
    const date = useDateFormat();
    const plans = useMemo(() => installmentTags(ledger.books), [ledger.books]);
    // A row selected on the first paint keeps a still bar; only a later selection grows one.
    const [bar, setBar] = useState({ animate: false, id: selected });
    if (bar.id !== selected) {
        setBar({ animate: true, id: selected });
    }
    const openCell = (id: string) => cn(PICK, selected === id && OPEN, selected === id && bar.animate && "app-bar-in");
    const columns = transfers
        ? []
        : ENTRY_COLUMNS.filter(
              (column) =>
                  (column === "merchant" || (layout.shown(column) && (column !== "loggedBy" || authors.shared))) &&
                  !(grouped && column === "date")
          );
    const pickCell = (row: FoldedRow, name: string) => (
        <Table.Cell className={openCell(row.id)}>
            <Checkbox
                aria-label={bulk.selectEntry({ name }).value}
                checked={picking.ids.has(row.id)}
                onCheckedChange={() => picking.onPick(row.id)}
            />
        </Table.Cell>
    );
    const opener = (row: FoldedRow, name: string) => (
        <button
            aria-current={selected === row.id ? "true" : undefined}
            className="truncate text-start outline-none after:absolute after:inset-0 focus-visible:underline"
            data-entry-opener={row.id}
            onClick={() => onOpen(row)}
            type="button"
        >
            {name}
        </button>
    );
    const dueDay = (day: string) => (day.slice(0, 4) === ledger.today.slice(0, 4) ? date.day(day) : date.full(day));
    const figureText = (amount: number, currency: string, sign?: "always" | "auto") =>
        moneyGroups(amount, currency, sign).map((group, index, groups) => (
            <Fragment key={index}>
                <span className="whitespace-nowrap">{group}</span>
                {index < groups.length - 1 ? <wbr /> : null}
            </Fragment>
        ));
    const caption = (day: string, category: ReactNode, planned = false, extra: CaptionExtra = {}) => {
        const dayOf = planned ? dueDay : date.day;
        const when = (planned && grouped) || (!grouped && layout.shown("date")) ? dayOf(day) : null;
        const what = category !== null && layout.shown("category") ? category : null;
        const account = extra.account && layout.shown("account") ? extra.account : null;
        const tags = extra.tags && layout.shown("tags") ? extra.tags : null;
        // Grouping drops the date column, so an upcoming row's caption is the only place its due date can show.
        const dueOnly = planned && grouped;
        const parts: CaptionPart[] = [];
        if (when !== null) {
            parts.push({ hide: dueOnly ? 4 : 1, key: "date", node: when });
        }
        if (what !== null) {
            parts.push({
                hide: 0,
                key: "category",
                node: (
                    <span className="inline-flex min-w-0 items-center gap-1">
                        {extra.color ? (
                            <span
                                aria-hidden
                                className="size-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: extra.color }}
                            />
                        ) : null}
                        <span className="truncate">{what}</span>
                    </span>
                ),
            });
        }
        if (account !== null) {
            parts.push({ hide: 2, key: "account", node: account });
        }
        if (tags !== null) {
            parts.push({ hide: 3, key: "tags", node: tags });
        }
        if (parts.length === 0) {
            return null;
        }
        return (
            <span className={`${CAPTION} ${dueOnly ? "" : "@5xl:hidden"}`}>
                {parts.map((part, index) => {
                    // A separator shows only while some earlier part is still visible.
                    const before = Math.max(-1, ...parts.slice(0, index).map((each) => each.hide));
                    return (
                        <span className={HIDE_AT[part.hide]} key={part.key}>
                            {before >= 0 ? <span className={HIDE_AT[before]}> · </span> : null}
                            {part.node}
                        </span>
                    );
                })}
            </span>
        );
    };
    const menuCell = (row: FoldedRow) => <Table.Cell className="relative z-1 w-10 ps-0">{renderMenu(row)}</Table.Cell>;
    const authorCell = (row: FoldedRow) => {
        const logger = authors.authorOf(row);
        const author = authors.labelOf(logger);
        const authorName = (logger === null ? null : authors.names.get(logger)) ?? author;
        return author === null ? null : (
            <span className="flex min-w-0 items-center gap-2">
                <Avatar name={authorName ?? author} size="xs" />
                <span className="truncate">{author}</span>
            </span>
        );
    };
    const transferRow = (row: FoldedRow & LedgerTransfer) => {
        const figure = figureOf(ledger, row);
        const name = list.names.merchant(row);
        const tile = <TransferTile from={list.catalog.account(row.fromId)} to={list.catalog.account(row.toId)} />;
        if (!transfers) {
            const cells: Record<Column, ReactNode> = {
                account: <span className="block truncate">{list.names.account(row.fromId)}</span>,
                amount: <span className="text-muted-foreground">{figureText(figure.amount, ledger.currency)}</span>,
                category: <span className="text-muted-foreground">{kind.transfer}</span>,
                date: date.day(row.day),
                merchant: (
                    <span className="flex min-w-0 items-center gap-3 font-medium">
                        {tile}
                        <span className="flex min-w-0 flex-col">
                            {opener(row, name)}
                            {caption(row.day, kind.transfer, false, {
                                account: list.names.account(row.fromId),
                                tags: list
                                    .tagsOf(row.id)
                                    .map((tag) => `#${tag.name}`)
                                    .join(" "),
                            })}
                        </span>
                    </span>
                ),
                loggedBy: authorCell(row),
                notes: <span className={cn(MUTED, "block")}>{list.transferNote(row.id)}</span>,
                paidVia: null,
                tags: null,
            };
            return (
                <Table.Row aria-selected={picking.ids.has(row.id) || selected === row.id} className={ROW} key={row.id}>
                    {pickCell(row, name)}
                    {columns.map((column) => (
                        <Table.Cell
                            align={column === "amount" ? "end" : "start"}
                            className={`${column === "date" || column === "amount" ? FIGURE : "max-w-0"} ${NARROW[column] ?? ""}`}
                            key={column}
                        >
                            {cells[column]}
                        </Table.Cell>
                    ))}
                    {menuCell(row)}
                </Table.Row>
            );
        }
        return (
            <Table.Row aria-selected={picking.ids.has(row.id) || selected === row.id} className={ROW} key={row.id}>
                {pickCell(row, name)}
                <Table.Cell className="max-w-0">
                    <span className="flex min-w-0 items-center gap-3 font-medium">
                        {tile}
                        <span className="flex min-w-0 flex-col">
                            {opener(row, list.names.account(row.fromId))}
                            <span className={`${CAPTION} @3xl:hidden`}>
                                <span className="@xl:hidden">{list.names.account(row.toId)} · </span>
                                {date.day(row.day)}
                            </span>
                        </span>
                    </span>
                </Table.Cell>
                <Table.Cell className={`max-w-0 truncate ${NARROW.to}`}>{list.names.account(row.toId)}</Table.Cell>
                <Table.Cell className={`max-w-0 ${MUTED} ${NARROW.note}`}>{list.transferNote(row.id)}</Table.Cell>
                {authors.shared ? <Table.Cell className="max-w-0">{authorCell(row)}</Table.Cell> : null}
                <Table.Cell className={`${FIGURE} text-muted-foreground ${NARROW.date}`}>
                    {date.day(row.day)}
                </Table.Cell>
                <Table.Cell align="end" className={`${FIGURE} text-muted-foreground ${NARROW.fee}`}>
                    {figure.fee === null ? "" : figureText(figure.fee, ledger.currency)}
                </Table.Cell>
                <Table.Cell align="end" className={FIGURE}>
                    {figureText(figure.amount, ledger.currency)}
                    {figure.arrived === null ? null : (
                        <span className="text-muted-foreground text-app-caption block">
                            {figureText(figure.arrived, row.arrivedCurrency)}
                        </span>
                    )}
                </Table.Cell>
                {menuCell(row)}
            </Table.Row>
        );
    };
    const entryRow = (row: FoldedRow & LedgerRow, planned = false) => {
        const raw = list.catalog.transaction(row.id);
        const figure = figureOf(ledger, row);
        const name = list.names.merchant(row);
        const fee = row.feeFor !== null;
        const top = ledger.categories.get(row.topId);
        const plan = raw?.installmentId ? plans.get(raw.installmentId) : undefined;
        const reviewing = list.review.has(row.id);
        const rowTags = list.tagsOf(row.id);
        const category =
            row.topId === UNCATEGORIZED_ID && !fee ? (
                <span className="text-app-tint font-medium">{words.pickCategory}</span>
            ) : (
                <Badge className="max-w-full" variant="outline">
                    <span
                        aria-hidden
                        className="size-1.5 shrink-0 rounded-full bg-current"
                        style={{ color: top?.color }}
                    />
                    <span className="truncate">{list.names.category(row.topId)}</span>
                </Badge>
            );
        const cells: Record<Column, ReactNode> = {
            account: <span className="block truncate">{list.names.account(row.accountId)}</span>,
            amount: renderAmount(
                row,
                <span
                    className={cn(
                        "min-w-0 text-end",
                        row.income && "text-app-income",
                        planned && "underline decoration-dashed underline-offset-4"
                    )}
                >
                    {figureText(
                        row.income ? figure.amount : -figure.amount,
                        ledger.currency,
                        row.income ? "always" : "auto"
                    )}
                </span>
            ),
            category: fee ? null : renderCategory(row, category),
            date: planned ? words.upcoming.due({ day: dueDay(row.day) }) : date.day(row.day),
            merchant: (
                <span className="relative flex min-w-0 items-center gap-3 font-medium">
                    {reviewing ? (
                        <span
                            aria-label={words.review.dot.value}
                            className="bg-app-tint absolute -start-3 size-1.5 rounded-full"
                        />
                    ) : null}
                    {fee ? <FeeTile /> : <MerchantTile imageUrl={photoSrc(raw?.imageKey)} name={name} size="lg" />}
                    <span className="flex min-w-0 flex-col">
                        <span className="flex min-w-0 items-center gap-1">
                            {opener(row, name)}
                            {(raw?.recurringType ?? 0) > 0 ? (
                                <HugeiconsIcon
                                    aria-label={recurring.value}
                                    className="text-muted-foreground shrink-0"
                                    icon={RepeatIcon}
                                    size={12}
                                />
                            ) : null}
                        </span>
                        {caption(row.day, fee ? null : list.names.category(row.topId), planned, {
                            account: list.names.account(row.accountId),
                            color: fee ? undefined : top?.color,
                            tags: rowTags.map((tag) => `#${tag.name}`).join(" "),
                        })}
                        {plan ? (
                            <span className="text-muted-foreground text-app-caption flex min-w-0 items-center gap-1 font-mono font-normal">
                                <HugeiconsIcon aria-hidden className="shrink-0" icon={Calendar02Icon} size={13} />
                                <span className="min-w-0 wrap-anywhere">
                                    {installmentOf({ at: String(plan.at), of: String(plan.of) })}
                                </span>
                            </span>
                        ) : null}
                    </span>
                </span>
            ),
            notes: <span className={cn(MUTED, "block")}>{raw?.details ?? ""}</span>,
            loggedBy: authorCell(row),
            paidVia: <span className={cn(MUTED, "block")}>{raw?.paidVia ?? ""}</span>,
            tags: renderTags(
                row,
                <span className="text-muted-foreground flex min-w-0 gap-1.5 truncate">
                    {rowTags.map((tag) => (
                        <span key={tag.localId}>#{tag.name}</span>
                    ))}
                </span>
            ),
        };
        return (
            <Table.Row
                aria-selected={planned ? selected === row.id : picking.ids.has(row.id) || selected === row.id}
                className={cn(ROW, planned && "bg-app-tint/5")}
                key={row.id}
            >
                {planned ? <Table.Cell className={openCell(row.id)} /> : pickCell(row, name)}
                {columns.map((column) => (
                    <Table.Cell
                        align={column === "amount" ? "end" : "start"}
                        className={`${column === "date" || column === "amount" ? FIGURE : "max-w-0"} ${NARROW[column] ?? ""}`}
                        key={column}
                    >
                        {cells[column]}
                    </Table.Cell>
                ))}
                {menuCell(row)}
            </Table.Row>
        );
    };
    const dayRow = (run: DayRun, index: number) => {
        const netColumn = columns.includes("amount") ? "amount" : columns.at(-1);
        return (
            <Table.Row className="bg-app-hover hover:bg-app-hover" key={`day-${run.day}-${index}`}>
                {/* The label spans the pick and merchant columns the way an entry's two cells do. */}
                <Table.Head className="h-auto py-2 whitespace-normal" colSpan={2} scope="row">
                    <span className="text-app-body text-app-ink flex flex-wrap items-baseline gap-x-2 font-semibold wrap-anywhere">
                        <span>{date.weekdayLong(run.day)}</span>
                        <span className="text-muted-foreground text-app-caption font-normal">
                            {run.count === 1 ? words.group.entry : words.group.entries({ count: String(run.count) })}
                        </span>
                    </span>
                </Table.Head>
                {columns.map((column) => {
                    if (column === "merchant") {
                        return null;
                    }
                    if (column === netColumn) {
                        return (
                            <Table.Cell
                                align="end"
                                className={cn(FIGURE, NARROW[column] ?? "", run.net > 0 && "text-app-income")}
                                key={column}
                            >
                                {figureText(run.net, ledger.currency, "always")}
                            </Table.Cell>
                        );
                    }
                    return <Table.Cell className={`max-w-0 ${NARROW[column] ?? ""}`} key={column} />;
                })}
                <Table.Cell className="w-10 ps-0" />
            </Table.Row>
        );
    };
    const tableRows = (): ReactNode[] => {
        if (!grouped) {
            return rows.map((row) => ("fromId" in row ? transferRow(row) : entryRow(row)));
        }
        return dayRunsOf(ledger, rows, listed).flatMap((run, index) => [
            dayRow(run, index),
            ...run.rows.map((row) => ("fromId" in row ? transferRow(row) : entryRow(row))),
        ]);
    };
    const heads: readonly { align: "end" | "start"; key: HeadKey; name: ReactNode }[] = transfers
        ? [
              { align: "start", key: "from", name: words.columns.from },
              { align: "start", key: "to", name: words.columns.to },
              { align: "start", key: "note", name: words.columns.note },
              ...(authors.shared
                  ? [{ align: "start" as const, key: "loggedBy" as const, name: words.columns.loggedBy }]
                  : []),
              { align: "start", key: "date", name: words.columns.date },
              { align: "end", key: "fee", name: words.columns.fee },
              { align: "end", key: "amount", name: words.columns.amount },
          ]
        : columns.map((column) => ({
              align: column === "amount" ? "end" : "start",
              key: column,
              name: words.columns[column],
          }));
    const emptyColumns: readonly EmptyColumn[] = [
        { bar: "hidden", className: PICK },
        ...heads.map((head) => {
            const lead = head.key === "merchant" || head.key === "from";
            let barWidth = "w-24";
            if (lead) {
                barWidth = "w-40";
            } else if (head.align === "end") {
                barWidth = "w-20";
            }
            return {
                align: head.align,
                bar: barWidth,
                className: `${WIDTHS[head.key] ?? ""} ${NARROW[head.key] ?? ""}`,
                lead,
            };
        }),
        { bar: "w-6", className: "w-10" },
    ];
    return (
        <Table aria-label={label} className="table-fixed" density={layout.density} framed>
            <Table.Header>
                <Table.Row>
                    <Table.Head className={PICK}>
                        <Checkbox
                            aria-label={bulk.selectAll.value}
                            checked={picking.all}
                            indeterminate={!picking.all && picking.some}
                            onCheckedChange={picking.onPickAll}
                        />
                    </Table.Head>
                    {heads.map((head) => (
                        <Table.Head
                            align={head.align}
                            className={`${head.key === "date" && upcoming.length > 0 ? "w-36" : (WIDTHS[head.key] ?? "")} ${NARROW[head.key] ?? ""}`}
                            key={head.key}
                        >
                            {head.name}
                        </Table.Head>
                    ))}
                    <Table.Head className="w-10" />
                </Table.Row>
            </Table.Header>
            <Table.Body>
                {empty && rows.length === 0 && upcoming.length === 0 ? (
                    <Empty columns={emptyColumns} kind="list" {...empty} />
                ) : null}
                {transfers || upcoming.length === 0 ? null : (
                    <Table.Row className="bg-app-hover hover:bg-app-hover">
                        <Table.Cell className={PICK} />
                        {columns.map((column) => (
                            <Table.Cell className={`max-w-0 ${NARROW[column] ?? ""}`} key={column}>
                                {column === "merchant" ? (
                                    <span className="text-app-label flex min-w-0 items-baseline gap-2">
                                        <span className="font-semibold">{words.upcoming.title}</span>
                                        <span className="text-muted-foreground font-mono tabular-nums">
                                            {upcoming.length}
                                        </span>
                                        <span className="text-muted-foreground text-app-caption truncate">
                                            {words.upcoming.notCounted}
                                        </span>
                                    </span>
                                ) : null}
                            </Table.Cell>
                        ))}
                        <Table.Cell className="w-10" />
                    </Table.Row>
                )}
                {transfers ? null : upcoming.map((row) => ("fromId" in row ? transferRow(row) : entryRow(row, true)))}
                {tableRows()}
            </Table.Body>
        </Table>
    );
}

const NARROW: Partial<Record<HeadKey, string>> = {
    account: "hidden @4xl:table-cell",
    category: "hidden @xl:table-cell",
    date: "hidden @3xl:table-cell",
    fee: "hidden @xl:table-cell",
    note: "hidden @3xl:table-cell",
    notes: "hidden @7xl:table-cell",
    paidVia: "hidden @7xl:table-cell",
    tags: "hidden @5xl:table-cell",
    to: "hidden @xl:table-cell",
};

const WIDTHS: Partial<Record<HeadKey, string>> = {
    account: "w-36",
    amount: "w-32",
    category: "w-44",
    date: "w-24",
    fee: "w-24",
    loggedBy: "w-32",
    merchant: "@7xl:w-[15%]",
    notes: "w-48",
    paidVia: "w-32",
    tags: "w-36",
};
