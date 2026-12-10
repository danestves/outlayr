import Calendar02Icon from "@hugeicons/core-free-icons/Calendar02Icon";
import RepeatIcon from "@hugeicons/core-free-icons/RepeatIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Avatar } from "panelui-web/avatar";
import { Table } from "panelui-web/table";
import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Empty } from "@/components/dashboard/home/empty";
import type { EmptyColumn, EmptyContent } from "@/components/dashboard/home/empty";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { FeeTile, MerchantTile, TransferTile } from "@/components/ledger/tiles";
import { Checkbox } from "@/components/ui/checkbox";
import { editableDoc } from "@/lib/bulk-writes";
import { UNCATEGORIZED_ID } from "@/lib/dashboard-series-ledger";
import type { Ledger, LedgerRow, LedgerTransfer } from "@/lib/dashboard-series-ledger";
import { useNumberLocale } from "@/lib/exchange-locale";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { photoSrc } from "@/lib/photo-src";
import { cn } from "@/lib/utils";

import { useDateFormat } from "../home/format";
import { figureOf } from "../home/rows";
import type { FoldedRow } from "../home/rows";
import type { Column, LayoutControls } from "./columns";
import { CellButton, InlineCell, amountDraft } from "./inline-edit";
import type { Editing, InlineField, InlineWrites } from "./inline-edit";
import { dayRunsOf, installmentTags } from "./model";
import { CategoryPicker, RowMenu } from "./row-actions";
import type { RowWrites } from "./row-actions";
import { TagPicker } from "./tag-picker";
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
type LedgerCopy = ReturnType<typeof useIntlayer<"dashboard-ledger">>;
type TransactionsCopy = ReturnType<typeof useIntlayer<"dashboard-transactions">>;

export interface TablePicking {
    all: boolean;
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

/** Everything a row shares with every other row. One object, so a memoized row's props stay shallow-equal. */
interface TableShared {
    authors: EntryAuthors;
    bulk: TransactionsCopy["bulk"];
    columns: readonly Column[];
    date: ReturnType<typeof useDateFormat>;
    grouped: boolean;
    inline: InlineWrites;
    installmentOf: TransactionsCopy["installmentOf"];
    kind: TransactionsCopy["kind"];
    layout: LayoutControls;
    ledger: Ledger;
    list: LedgerList;
    moneyGroups: ReturnType<typeof useDisplayFormat>["moneyGroups"];
    numberLocale: string;
    onDelete: (id: string) => void;
    onEditMerchant: (id: string) => void;
    onEndEdit: () => void;
    onOpen: (row: FoldedRow) => void;
    onPick: (id: string) => void;
    onStartEdit: (field: InlineField, id: string) => void;
    onTagEscape: (id: string) => void;
    onTagFocus: (id: string) => void;
    plans: ReturnType<typeof installmentTags>;
    recurring: TransactionsCopy["recurring"];
    transfers: boolean;
    words: LedgerCopy;
    writes: RowWrites;
}

interface LedgerTableProps {
    authors: EntryAuthors;
    editing: Editing | null;
    empty?: EmptyContent;
    grouped?: boolean;
    inline: InlineWrites;
    label: string;
    layout: LayoutControls;
    list: LedgerList;
    /** Every row the paged `rows` came from, so a day cut by a page edge keeps its whole count and net. */
    listed: readonly FoldedRow[];
    onDelete: (id: string) => void;
    onEditMerchant: (id: string) => void;
    onEndEdit: () => void;
    onOpen: (row: FoldedRow) => void;
    onStartEdit: (field: InlineField, id: string) => void;
    onTagEscape: (id: string) => void;
    onTagFocus: (id: string) => void;
    picked: ReadonlySet<string>;
    picking: TablePicking;
    rows: readonly FoldedRow[];
    selected: string | null;
    tagFocus: string | null;
    transfers: boolean;
    upcoming?: readonly FoldedRow[];
    writes: RowWrites;
}

interface RowProps<Row extends FoldedRow> {
    barAnimate: boolean;
    editing: InlineField | null;
    picked: boolean;
    planned: boolean;
    row: Row;
    selected: boolean;
    shared: TableShared;
    tagFocused: boolean;
}

const dueDay = (date: TableShared["date"], today: string, day: string) =>
    day.slice(0, 4) === today.slice(0, 4) ? date.day(day) : date.full(day);

const openCell = (selected: boolean, barAnimate: boolean) =>
    cn(PICK, selected && OPEN, selected && barAnimate && "app-bar-in");

const figureText = (
    moneyGroups: TableShared["moneyGroups"],
    amount: number,
    currency: string,
    sign?: "always" | "auto"
) =>
    moneyGroups(amount, currency, sign).map((group, index, groups) => (
        <Fragment key={index}>
            <span className="whitespace-nowrap">{group}</span>
            {index < groups.length - 1 ? <wbr /> : null}
        </Fragment>
    ));

function AuthorCell({ authors, row }: { authors: EntryAuthors; row: FoldedRow }) {
    const logger = authors.authorOf(row);
    const author = authors.labelOf(logger);
    const authorName = (logger === null ? null : authors.names.get(logger)) ?? author;
    return author === null ? null : (
        <span className="flex min-w-0 items-center gap-2">
            <Avatar name={authorName ?? author} size="xs" />
            <span className="truncate">{author}</span>
        </span>
    );
}

function Caption({
    category,
    day,
    extra,
    planned = false,
    shared,
}: {
    category: ReactNode;
    day: string;
    extra?: CaptionExtra;
    planned?: boolean;
    shared: TableShared;
}) {
    const { account, color, tags } = extra ?? {};
    const { date, grouped, layout, ledger } = shared;
    const dayOf = planned ? (value: string) => dueDay(date, ledger.today, value) : (value: string) => date.day(value);
    const when = (planned && grouped) || (!grouped && layout.shown("date")) ? dayOf(day) : null;
    const what = category !== null && layout.shown("category") ? category : null;
    const shownAccount = account && layout.shown("account") ? account : null;
    const shownTags = tags && layout.shown("tags") ? tags : null;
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
                    {color ? (
                        <span
                            aria-hidden
                            className="size-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                        />
                    ) : null}
                    <span className="truncate">{what}</span>
                </span>
            ),
        });
    }
    if (shownAccount !== null) {
        parts.push({ hide: 2, key: "account", node: shownAccount });
    }
    if (shownTags !== null) {
        parts.push({ hide: 3, key: "tags", node: shownTags });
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
}

function MerchantCell({
    fee,
    name,
    planned,
    raw,
    reviewing,
    row,
    rowTags,
    selected,
    shared,
    top,
}: {
    fee: boolean;
    name: string;
    planned: boolean;
    raw: ReturnType<LedgerList["catalog"]["transaction"]>;
    reviewing: boolean;
    row: FoldedRow & LedgerRow;
    rowTags: ReturnType<LedgerList["tagsOf"]>;
    selected: boolean;
    shared: TableShared;
    top: ReturnType<Ledger["categories"]["get"]>;
}) {
    const { installmentOf, list, onOpen, plans, recurring, words } = shared;
    const plan = raw?.installmentId ? plans.get(raw.installmentId) : undefined;
    return (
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
                    <button
                        aria-current={selected ? "true" : undefined}
                        className="truncate text-start outline-none after:absolute after:inset-0 focus-visible:underline"
                        data-entry-opener={row.id}
                        onClick={() => onOpen(row)}
                        type="button"
                    >
                        {name}
                    </button>
                    {(raw?.recurringType ?? 0) > 0 ? (
                        <HugeiconsIcon
                            aria-label={recurring.value}
                            className="text-muted-foreground shrink-0"
                            icon={RepeatIcon}
                            size={12}
                        />
                    ) : null}
                </span>
                <Caption
                    category={fee ? null : list.names.category(row.topId)}
                    day={row.day}
                    extra={{
                        account: list.names.account(row.accountId),
                        color: fee ? undefined : top?.color,
                        tags: rowTags.map((tag) => `#${tag.name}`).join(" "),
                    }}
                    planned={planned}
                    shared={shared}
                />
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
    );
}

function EntryRow({
    barAnimate,
    editing,
    picked,
    planned,
    row,
    selected,
    shared,
    tagFocused,
}: RowProps<FoldedRow & LedgerRow>) {
    const {
        authors,
        bulk,
        columns,
        date,
        inline,
        ledger,
        list,
        moneyGroups,
        numberLocale,
        onDelete,
        onEditMerchant,
        onEndEdit,
        onOpen,
        onPick,
        onStartEdit,
        onTagEscape,
        onTagFocus,
        words,
        writes,
    } = shared;
    const raw = list.catalog.transaction(row.id);
    const figure = figureOf(ledger, row);
    const name = list.names.merchant(row);
    const fee = row.feeFor !== null;
    const top = ledger.categories.get(row.topId);
    const reviewing = list.review.has(row.id);
    const rowTags = list.tagsOf(row.id);
    const cell = (column: Column): ReactNode => {
        switch (column) {
            case "account": {
                return <span className="block truncate">{list.names.account(row.accountId)}</span>;
            }
            case "amount": {
                const content = (
                    <span
                        className={cn(
                            "min-w-0 text-end",
                            row.income && "text-app-income",
                            planned && "underline decoration-dashed underline-offset-4"
                        )}
                    >
                        {figureText(
                            moneyGroups,
                            row.income ? figure.amount : -figure.amount,
                            ledger.currency,
                            row.income ? "always" : "auto"
                        )}
                    </span>
                );
                const draft = amountDraft(ledger, row, numberLocale);
                if (draft === null) {
                    return content;
                }
                return (
                    <InlineCell
                        addon={draft.currency === ledger.currency ? null : draft.currency}
                        align="end"
                        code={draft.currency}
                        editing={editing === "amount"}
                        initial={draft.text}
                        label={words.inline.editAmount({ name }).value}
                        numeric
                        onCommit={(text) => inline.amount(row, text)}
                        onEnd={onEndEdit}
                        onStart={() => onStartEdit("amount", row.id)}
                    >
                        {content}
                    </InlineCell>
                );
            }
            case "category": {
                return fee ? null : (
                    <CategoryPicker
                        color={top?.color}
                        label={list.names.category(row.topId)}
                        row={row}
                        uncategorized={row.topId === UNCATEGORIZED_ID}
                        writes={writes}
                    />
                );
            }
            case "date": {
                return planned ? words.upcoming.due({ day: dueDay(date, ledger.today, row.day) }) : date.day(row.day);
            }
            case "loggedBy": {
                return <AuthorCell authors={authors} row={row} />;
            }
            case "merchant": {
                return (
                    <MerchantCell
                        fee={fee}
                        name={name}
                        planned={planned}
                        raw={raw}
                        reviewing={reviewing}
                        row={row}
                        rowTags={rowTags}
                        selected={selected}
                        shared={shared}
                        top={top}
                    />
                );
            }
            case "notes": {
                return <span className={cn(MUTED, "block")}>{raw?.details ?? ""}</span>;
            }
            case "paidVia": {
                return <span className={cn(MUTED, "block")}>{raw?.paidVia ?? ""}</span>;
            }
            case "tags": {
                const content = (
                    <span className="text-muted-foreground flex min-w-0 gap-1.5 truncate">
                        {rowTags.map((tag) => (
                            <span key={tag.localId}>#{tag.name}</span>
                        ))}
                    </span>
                );
                if (editableDoc(ledger.books, row.id) === undefined) {
                    return content;
                }
                return editing === "tags" ? (
                    <TagPicker
                        defaultOpen
                        editable
                        entryId={row.id}
                        onDismiss={onEndEdit}
                        onEscape={() => onTagEscape(row.id)}
                        triggerLabel={words.inline.editTags({ name }).value}
                    />
                ) : (
                    <CellButton
                        align="start"
                        autoFocus={tagFocused}
                        label={words.inline.editTags({ name }).value}
                        onFocus={() => onTagFocus(row.id)}
                        onStart={() => onStartEdit("tags", row.id)}
                    >
                        {content}
                    </CellButton>
                );
            }
            default: {
                return null;
            }
        }
    };
    return (
        <Table.Row
            aria-selected={planned ? selected : picked || selected}
            className={cn(ROW, planned && "bg-app-tint/5")}
            key={row.id}
        >
            {planned ? (
                <Table.Cell className={openCell(selected, barAnimate)} />
            ) : (
                <Table.Cell className={openCell(selected, barAnimate)}>
                    <Checkbox
                        aria-label={bulk.selectEntry({ name }).value}
                        checked={picked}
                        onCheckedChange={() => onPick(row.id)}
                    />
                </Table.Cell>
            )}
            {columns.map((column) => (
                <Table.Cell
                    align={column === "amount" ? "end" : "start"}
                    className={`${column === "date" || column === "amount" ? FIGURE : "max-w-0"} ${NARROW[column] ?? ""}`}
                    key={column}
                >
                    {cell(column)}
                </Table.Cell>
            ))}
            <Table.Cell className="relative z-1 w-10 ps-0">
                <RowMenu
                    canEditMerchant={row.feeFor === null}
                    name={name}
                    onDelete={onDelete}
                    onEditMerchant={onEditMerchant}
                    onOpen={onOpen}
                    reviewing={reviewing}
                    row={row}
                    writes={writes}
                />
            </Table.Cell>
        </Table.Row>
    );
}

function TransferRow({ barAnimate, picked, row, selected, shared }: RowProps<FoldedRow & LedgerTransfer>) {
    const {
        authors,
        bulk,
        columns,
        date,
        kind,
        ledger,
        list,
        moneyGroups,
        onDelete,
        onEditMerchant,
        onOpen,
        onPick,
        transfers,
        writes,
    } = shared;
    const figure = figureOf(ledger, row);
    const name = list.names.merchant(row);
    const tile = <TransferTile from={list.catalog.account(row.fromId)} to={list.catalog.account(row.toId)} />;
    const pickCell = (
        <Table.Cell className={openCell(selected, barAnimate)}>
            <Checkbox
                aria-label={bulk.selectEntry({ name }).value}
                checked={picked}
                onCheckedChange={() => onPick(row.id)}
            />
        </Table.Cell>
    );
    const menuCell = (
        <Table.Cell className="relative z-1 w-10 ps-0">
            <RowMenu
                canEditMerchant={false}
                name={name}
                onDelete={onDelete}
                onEditMerchant={onEditMerchant}
                onOpen={onOpen}
                reviewing={list.review.has(row.id)}
                row={row}
                writes={writes}
            />
        </Table.Cell>
    );
    if (!transfers) {
        const opener = (
            <button
                aria-current={selected ? "true" : undefined}
                className="truncate text-start outline-none after:absolute after:inset-0 focus-visible:underline"
                data-entry-opener={row.id}
                onClick={() => onOpen(row)}
                type="button"
            >
                {name}
            </button>
        );
        const cells: Record<Column, ReactNode> = {
            account: <span className="block truncate">{list.names.account(row.fromId)}</span>,
            amount: (
                <span className="text-muted-foreground">{figureText(moneyGroups, figure.amount, ledger.currency)}</span>
            ),
            category: <span className="text-muted-foreground">{kind.transfer}</span>,
            date: date.day(row.day),
            merchant: (
                <span className="flex min-w-0 items-center gap-3 font-medium">
                    {tile}
                    <span className="flex min-w-0 flex-col">
                        {opener}
                        <Caption
                            category={kind.transfer}
                            day={row.day}
                            extra={{
                                account: list.names.account(row.fromId),
                                tags: list
                                    .tagsOf(row.id)
                                    .map((tag) => `#${tag.name}`)
                                    .join(" "),
                            }}
                            shared={shared}
                        />
                    </span>
                </span>
            ),
            loggedBy: <AuthorCell authors={authors} row={row} />,
            notes: <span className={cn(MUTED, "block")}>{list.transferNote(row.id)}</span>,
            paidVia: null,
            tags: null,
        };
        return (
            <Table.Row aria-selected={picked || selected} className={ROW} key={row.id}>
                {pickCell}
                {columns.map((column) => (
                    <Table.Cell
                        align={column === "amount" ? "end" : "start"}
                        className={`${column === "date" || column === "amount" ? FIGURE : "max-w-0"} ${NARROW[column] ?? ""}`}
                        key={column}
                    >
                        {cells[column]}
                    </Table.Cell>
                ))}
                {menuCell}
            </Table.Row>
        );
    }
    return (
        <Table.Row aria-selected={picked || selected} className={ROW} key={row.id}>
            {pickCell}
            <Table.Cell className="max-w-0">
                <span className="flex min-w-0 items-center gap-3 font-medium">
                    {tile}
                    <span className="flex min-w-0 flex-col">
                        <button
                            aria-current={selected ? "true" : undefined}
                            className="truncate text-start outline-none after:absolute after:inset-0 focus-visible:underline"
                            data-entry-opener={row.id}
                            onClick={() => onOpen(row)}
                            type="button"
                        >
                            {list.names.account(row.fromId)}
                        </button>
                        <span className={`${CAPTION} @3xl:hidden`}>
                            <span className="@xl:hidden">{list.names.account(row.toId)} · </span>
                            {date.day(row.day)}
                        </span>
                    </span>
                </span>
            </Table.Cell>
            <Table.Cell className={`max-w-0 truncate ${NARROW.to}`}>{list.names.account(row.toId)}</Table.Cell>
            <Table.Cell className={`max-w-0 ${MUTED} ${NARROW.note}`}>{list.transferNote(row.id)}</Table.Cell>
            {authors.shared ? (
                <Table.Cell className="max-w-0">
                    <AuthorCell authors={authors} row={row} />
                </Table.Cell>
            ) : null}
            <Table.Cell className={`${FIGURE} text-muted-foreground ${NARROW.date}`}>{date.day(row.day)}</Table.Cell>
            <Table.Cell align="end" className={`${FIGURE} text-muted-foreground ${NARROW.fee}`}>
                {figure.fee === null ? "" : figureText(moneyGroups, figure.fee, ledger.currency)}
            </Table.Cell>
            <Table.Cell align="end" className={FIGURE}>
                {figureText(moneyGroups, figure.amount, ledger.currency)}
                {figure.arrived === null ? null : (
                    <span className="text-muted-foreground text-app-caption block">
                        {figureText(moneyGroups, figure.arrived, row.arrivedCurrency)}
                    </span>
                )}
            </Table.Cell>
            {menuCell}
        </Table.Row>
    );
}

function DayRow({ count, day, net, shared }: { count: number; day: string; net: number; shared: TableShared }) {
    const { columns, date, ledger, moneyGroups, words } = shared;
    const netColumn = columns.includes("amount") ? "amount" : columns.at(-1);
    return (
        <Table.Row className="bg-app-hover hover:bg-app-hover">
            {/* The label spans the pick and merchant columns the way an entry's two cells do. */}
            <Table.Head className="h-auto py-2 whitespace-normal" colSpan={2} scope="row">
                <span className="text-app-body text-app-ink flex flex-wrap items-baseline gap-x-2 font-semibold wrap-anywhere">
                    <span>{date.weekdayLong(day)}</span>
                    <span className="text-muted-foreground text-app-caption font-normal">
                        {count === 1 ? words.group.entry : words.group.entries({ count: String(count) })}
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
                            className={cn(FIGURE, NARROW[column] ?? "", net > 0 && "text-app-income")}
                            key={column}
                        >
                            {figureText(moneyGroups, net, ledger.currency, "always")}
                        </Table.Cell>
                    );
                }
                return <Table.Cell className={`max-w-0 ${NARROW[column] ?? ""}`} key={column} />;
            })}
            <Table.Cell className="w-10 ps-0" />
        </Table.Row>
    );
}

type SharedInput = Omit<
    TableShared,
    | "bulk"
    | "columns"
    | "date"
    | "installmentOf"
    | "kind"
    | "ledger"
    | "moneyGroups"
    | "numberLocale"
    | "plans"
    | "recurring"
    | "words"
>;

// A hook, so its result gets its own cache: built inline, the compiler folded it into the table's scope and remade it
// on every keystroke, which re-rendered every row.
function useTableShared(input: SharedInput): TableShared {
    const { authors, grouped, layout, transfers } = input;
    const { ledger } = useDashboard();
    const words = useIntlayer("dashboard-ledger");
    const { bulk, installmentOf, kind, recurring } = useIntlayer("dashboard-transactions");
    const { moneyGroups } = useDisplayFormat();
    const date = useDateFormat();
    const numberLocale = useNumberLocale();
    const plans = installmentTags(ledger.books);
    const columns = transfers
        ? []
        : ENTRY_COLUMNS.filter(
              (column) =>
                  (column === "merchant" || (layout.shown(column) && (column !== "loggedBy" || authors.shared))) &&
                  !(grouped && column === "date")
          );
    return {
        ...input,
        bulk,
        columns,
        date,
        installmentOf,
        kind,
        ledger,
        moneyGroups,
        numberLocale,
        plans,
        recurring,
        words,
    };
}

export function LedgerTable({
    authors,
    editing,
    empty,
    grouped = false,
    inline,
    label,
    layout,
    list,
    listed,
    onDelete,
    onEditMerchant,
    onEndEdit,
    onOpen,
    onStartEdit,
    onTagEscape,
    onTagFocus,
    picked,
    picking,
    rows,
    selected,
    tagFocus,
    transfers,
    upcoming = NO_ROWS,
    writes,
}: LedgerTableProps) {
    const shared = useTableShared({
        authors,
        grouped,
        inline,
        layout,
        list,
        onDelete,
        onEditMerchant,
        onEndEdit,
        onOpen,
        onPick: picking.onPick,
        onStartEdit,
        onTagEscape,
        onTagFocus,
        transfers,
        writes,
    });
    // A row selected on the first paint keeps a still bar; only a later selection grows one.
    const [bar, setBar] = useState({ animate: false, id: selected });
    if (bar.id !== selected) {
        setBar({ animate: true, id: selected });
    }
    const { bulk, columns, ledger, words } = shared;
    const rowNode = (row: FoldedRow, planned: boolean) => {
        const props = {
            barAnimate: selected === row.id && bar.animate,
            editing: editing?.id === row.id ? editing.field : null,
            picked: picked.has(row.id),
            planned,
            selected: selected === row.id,
            shared,
            tagFocused: tagFocus === row.id,
        };
        return "fromId" in row ? (
            <TransferRow key={row.id} {...props} row={row} />
        ) : (
            <EntryRow key={row.id} {...props} row={row} />
        );
    };
    const runs = grouped ? dayRunsOf(ledger, rows, listed) : null;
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
                {transfers ? null : upcoming.map((row) => rowNode(row, true))}
                {runs === null
                    ? rows.map((row) => rowNode(row, false))
                    : runs.flatMap((run, index) => [
                          <DayRow
                              count={run.count}
                              day={run.day}
                              key={`day-${run.day}-${index}`}
                              net={run.net}
                              shared={shared}
                          />,
                          ...run.rows.map((row) => rowNode(row, false)),
                      ])}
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
