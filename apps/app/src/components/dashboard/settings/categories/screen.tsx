import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import DragDropVerticalIcon from "@hugeicons/core-free-icons/DragDropVerticalIcon";
import Idea01Icon from "@hugeicons/core-free-icons/Idea01Icon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import PencilEdit02Icon from "@hugeicons/core-free-icons/PencilEdit02Icon";
import PlusSignIcon from "@hugeicons/core-free-icons/PlusSignIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { suggestionsNotAdded } from "@outlayr/money/category-rules";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Chip } from "panelui-web/chip";
import { Frame } from "panelui-web/frame";
import { Menu } from "panelui-web/menu";
import { Table } from "panelui-web/table";
import { Tabs } from "panelui-web/tabs";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Empty } from "@/components/dashboard/home/empty";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile } from "@/components/ledger/tiles";
import { MenuContent } from "@/components/ui/menu-content";
import { liveCategories } from "@/lib/category-writes";
import { categoryBudgets } from "@/lib/dashboard-series";
import { metaFlag, useDisplayFormat, useMeta } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { SectionHead, SettingsCard, Tray, useSaveSettings } from "../parts";
import { CategoryEditor } from "./editor";
import type { EditorTarget } from "./editor";
import { categoryLines, categoryShare, categoryTree, INCOME_COLOR, MAX_EXPENSE_CATEGORIES } from "./model";
import type { Category } from "./model";
import { usePresetLabel } from "./preset-label";
import { ReorderList } from "./reorder";
import { useCategoryWrites } from "./write";

const CELL = "whitespace-nowrap";
const FIGURE = `${CELL} dash-figure text-muted-foreground`;
const PUSH = viewTransition("push-left");
const PHONE_COLUMNS =
    "max-sm:[&_tr>*:nth-child(2)]:hidden max-sm:[&_tr>*:nth-child(3)]:hidden max-sm:[&_tr>*:nth-child(4)]:hidden max-sm:[&_tr>*:nth-child(5)]:hidden";

function RowActions({ onEdit, onSubcategory, row }: { onEdit: () => void; onSubcategory?: () => void; row: Category }) {
    const copy = useIntlayer("dashboard-categories");
    const navigate = useNavigate();
    const writes = useCategoryWrites();
    return (
        <Menu>
            <Menu.Trigger
                aria-label={copy.more({ name: row.name ?? "" }).value}
                render={
                    <Button
                        className="text-app-muted -mr-1 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100"
                        size="icon-sm"
                        variant="ghost"
                    />
                }
            >
                <HugeiconsIcon icon={MoreVerticalIcon} size={17} />
            </Menu.Trigger>
            <MenuContent align="end" className="w-60" sideOffset={4}>
                <Menu.Item
                    onClick={() =>
                        navigate({
                            params: { categoryId: row.localId },
                            to: "/settings/categories/$categoryId",
                            viewTransition: PUSH,
                        })
                    }
                >
                    <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} />
                    {copy.open}
                    <Menu.Shortcut>Enter</Menu.Shortcut>
                </Menu.Item>
                <Menu.Item onClick={onEdit}>
                    <HugeiconsIcon icon={PencilEdit02Icon} size={16} />
                    {copy.edit}
                </Menu.Item>
                {onSubcategory ? (
                    <Menu.Item onClick={onSubcategory}>
                        <HugeiconsIcon icon={PlusSignIcon} size={16} />
                        {copy.addSubcategory}
                    </Menu.Item>
                ) : null}
                <Menu.Separator />
                <Menu.Item onClick={() => writes.remove(row.localId)} variant="destructive">
                    <HugeiconsIcon icon={Delete02Icon} size={16} />
                    {copy.delete}
                </Menu.Item>
            </MenuContent>
        </Menu>
    );
}

function TabbedCard({ children, header }: { children: ReactNode; header?: ReactNode }) {
    return (
        <Frame className="app-row-in min-w-0">
            {header ? <Frame.Header>{header}</Frame.Header> : null}
            <Frame.Panel>{children}</Frame.Panel>
        </Frame>
    );
}

function Left({
    currency,
    index,
    limit,
    over,
    remaining,
}: {
    currency: string;
    index: number;
    limit: number;
    over: boolean;
    remaining: number;
}) {
    const { money } = useDisplayFormat();
    let filled = 0;
    if (over) {
        filled = 100;
    } else if (limit > 0) {
        filled = Math.max(0, Math.min(100, (remaining / limit) * 100));
    }
    return (
        <span className="flex items-center justify-end gap-2">
            <span className={cn("dash-figure text-app-label whitespace-nowrap", over && "text-app-spend")}>
                {money(remaining, currency)}
            </span>
            <span className="bg-app-fill h-1 w-12 overflow-hidden rounded-full">
                <span
                    className={cn("app-segment-in block h-full rounded-full", over ? "bg-app-spend" : "bg-app-tint")}
                    style={{ "--i": index, width: `${filled}%` }}
                />
            </span>
        </span>
    );
}

/** Its own hook so the compiler keys the ledger scans on the side and period, not on reorder or editor state. */
function useCategoryFigures(income: boolean) {
    const { filters, ledger } = useDashboard();
    return { budgets: categoryBudgets(ledger, filters.period), lines: categoryLines(ledger, income, filters.period) };
}

export function Categories() {
    const copy = useIntlayer("dashboard-categories");
    const labelOf = usePresetLabel();
    const save = useSaveSettings();
    const { filters, ledger } = useDashboard();
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const meta = useMeta();
    const writes = useCategoryWrites();
    const [income, setIncome] = useState(false);
    const [reordering, setReordering] = useState(false);
    const { budgets, lines } = useCategoryFigures(income);
    const [editing, setEditing] = useState<EditorTarget | null>(null);
    const [editorOpen, setEditorOpen] = useState(false);
    const edit = (target: EditorTarget) => {
        setEditing(target);
        setEditorOpen(true);
    };

    const { period } = filters;
    const rows = ledger.books.categories;
    const tree = categoryTree(rows, income);
    const counts = [false, true].map((side) =>
        categoryTree(rows, side).reduce((sum, node) => sum + 1 + node.children.length, 0)
    );
    const showSuggestions = metaFlag(meta, "categorySuggestions", true);
    const atExpenseCap = !income && liveCategories(rows).filter((row) => !row.income).length >= MAX_EXPENSE_CATEGORIES;
    const suggestions = suggestionsNotAdded(
        income,
        rows.filter((row) => row.deletedAt === null && row.income === income),
        labelOf
    );
    const children = tree.reduce((sum, node) => sum + node.children.length, 0);
    const spent = tree.reduce((sum, node) => sum + (lines.get(node.localId)?.spent ?? 0), 0);

    const tabs = (
        <Tabs
            onValueChange={(side) => setIncome(side === "income")}
            value={income ? "income" : "expense"}
            variant="underline"
        >
            <Tabs.List aria-label={copy.type.value}>
                {(["expense", "income"] as const).map((side, index) => (
                    <Tabs.Trigger key={side} value={side}>
                        {copy[side]} <span className="dash-figure text-muted-foreground ml-1">{counts[index]}</span>
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
        </Tabs>
    );

    if (reordering) {
        return (
            <Tray wide>
                <SectionHead
                    action={
                        <Button onClick={() => setReordering(false)} size="sm">
                            {copy.done}
                        </Button>
                    }
                    title={copy.reorderTitle}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                    {tabs}
                    <span className="text-app-caption text-app-muted font-app-mono tabular-nums">
                        {copy.census({ categories: tree.length, subcategories: children })}
                    </span>
                </div>
                <TabbedCard>
                    <ReorderList tree={tree} />
                </TabbedCard>
            </Tray>
        );
    }

    const lineCells = (row: Category, index: number, child = false) => {
        const line = lines.get(row.localId);
        const budget = budgets.get(row.localId);
        let budgetText: ReactNode = child ? null : copy.noBudget;
        if (budget) {
            budgetText = money(budget.limit, ledger.currency);
        }
        return (
            <>
                <Table.Cell align="end" className={FIGURE}>
                    {line?.entries ?? 0}
                </Table.Cell>
                <Table.Cell align="end" className={`${CELL} dash-figure font-medium max-sm:hidden`}>
                    <span className={child ? "text-app-muted" : "text-app-body"}>
                        {money(line?.spent ?? 0, ledger.currency)}
                    </span>
                </Table.Cell>
                <Table.Cell align="end" className={FIGURE}>
                    {budgetText}
                </Table.Cell>
                <Table.Cell align="end" className={CELL}>
                    {budget ? (
                        <Left
                            currency={ledger.currency}
                            index={index}
                            limit={budget.effectiveLimit}
                            over={budget.overBudget}
                            remaining={budget.remaining}
                        />
                    ) : null}
                </Table.Cell>
            </>
        );
    };

    return (
        <Tray wide>
            <SectionHead
                action={
                    <div className="flex items-center gap-2">
                        <Button
                            aria-pressed={showSuggestions}
                            className="max-sm:hidden"
                            onClick={() => save({ categorySuggestions: String(!showSuggestions) })}
                            size="sm"
                            variant="ghost"
                        >
                            <HugeiconsIcon icon={Idea01Icon} size={16} />
                            {copy.suggestions}
                        </Button>
                        <Button onClick={() => setReordering(true)} size="sm" variant="outline">
                            <HugeiconsIcon icon={DragDropVerticalIcon} size={16} />
                            <span className="max-sm:sr-only">{copy.reorder}</span>
                        </Button>
                        {tree.length === 0 ? null : (
                            <Button onClick={() => edit({ income, parentId: null })} size="sm">
                                <HugeiconsIcon icon={PlusSignIcon} size={16} />
                                <span className="max-sm:sr-only">{copy.newCategory}</span>
                            </Button>
                        )}
                    </div>
                }
                title={copy.title}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
                {tabs}
                <span className="text-app-caption text-app-muted font-app-mono tabular-nums">
                    {copy.census({ categories: tree.length, subcategories: children })}
                </span>
            </div>
            <TabbedCard
                header={
                    <>
                        <Frame.Title as="h2">{date.month(period.key)}</Frame.Title>
                        <Frame.Action>
                            <span className="dash-figure text-app-muted text-app-label">
                                {income
                                    ? copy.receivedOnCard({ amount: money(spent, ledger.currency) })
                                    : copy.spentOnCard({ amount: money(spent, ledger.currency) })}
                            </span>
                        </Frame.Action>
                    </>
                }
            >
                <div data-motion="dissolve" key={income ? "income" : "expense"}>
                    {tree.length === 0 ? (
                        <Empty
                            action={
                                <Button onClick={() => edit({ income, parentId: null })}>
                                    <HugeiconsIcon icon={PlusSignIcon} size={16} />
                                    {copy.newCategory}
                                </Button>
                            }
                            body={copy.emptyLine}
                            columns={[
                                { bar: "w-32", lead: true },
                                { align: "end", bar: "w-16" },
                                { align: "end", bar: "w-20" },
                                { align: "end", bar: "w-20" },
                                { align: "end", bar: "w-20" },
                                { bar: "w-6" },
                            ]}
                            head={[copy.category, copy.entries, date.month(period.key), copy.budget, copy.left, ""]}
                            kind="list"
                            title={copy.emptyTitle}
                        />
                    ) : (
                        <Table
                            framed
                            aria-label={copy.title.value}
                            className="max-sm:table-fixed"
                            containerClassName={PHONE_COLUMNS}
                            data-rows-enter
                            maxHeight="none"
                        >
                            <Table.Header className="in-data-[sticky]:bg-card">
                                <Table.Row>
                                    <Table.Head>{copy.category}</Table.Head>
                                    <Table.Head align="end">{copy.entries}</Table.Head>
                                    <Table.Head align="end" className="max-sm:hidden">
                                        {date.month(period.key)}
                                    </Table.Head>
                                    <Table.Head align="end">{copy.budget}</Table.Head>
                                    <Table.Head align="end">{copy.left}</Table.Head>
                                    <Table.Head className="w-10" />
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {tree.flatMap((node, index) => {
                                    const line = lines.get(node.localId);
                                    const share = Math.round(
                                        categoryShare(ledger, income, period, line?.spent ?? 0) * 100
                                    );
                                    const shareLabel = income
                                        ? copy.ofIncome({ percent: share })
                                        : copy.ofSpending({ percent: share });
                                    return [
                                        <Table.Row className="group/row h-11 max-sm:h-auto" key={node.localId}>
                                            <Table.Cell className={CELL}>
                                                <Link
                                                    className="flex min-w-0 items-center gap-2.5 font-medium"
                                                    params={{ categoryId: node.localId }}
                                                    to="/settings/categories/$categoryId"
                                                    viewTransition={PUSH}
                                                >
                                                    <LookTile look={node} />
                                                    <span className="truncate">{node.name}</span>
                                                    <span className="text-app-caption text-app-muted font-app-mono shrink-0 tabular-nums max-sm:hidden">
                                                        {shareLabel}
                                                    </span>
                                                </Link>
                                                <span className="text-app-caption text-app-muted font-app-mono mt-1 flex flex-wrap items-center gap-x-2 tabular-nums sm:hidden">
                                                    <span className="text-app-body font-medium">
                                                        {money(line?.spent ?? 0, ledger.currency)}
                                                    </span>
                                                    <span>{shareLabel}</span>
                                                </span>
                                            </Table.Cell>
                                            {lineCells(node, index)}
                                            <Table.Cell align="end" className={CELL}>
                                                <RowActions
                                                    onEdit={() => edit({ doc: node })}
                                                    onSubcategory={() =>
                                                        edit({ income: node.income, parentId: node.localId })
                                                    }
                                                    row={node}
                                                />
                                            </Table.Cell>
                                        </Table.Row>,
                                        ...node.children.map((child) => {
                                            const childLine = lines.get(child.localId);
                                            return (
                                                <Table.Row className="group/row h-11 max-sm:h-auto" key={child.localId}>
                                                    <Table.Cell className={CELL}>
                                                        <Link
                                                            className="before:border-border text-app-caption relative flex min-w-0 items-center gap-2.5 pl-8 before:absolute before:top-[-9px] before:left-3.5 before:h-[22px] before:w-3.5 before:rounded-bl-md before:border-b before:border-l"
                                                            params={{ categoryId: child.localId }}
                                                            to="/settings/categories/$categoryId"
                                                            viewTransition={PUSH}
                                                        >
                                                            <LookTile look={child} />
                                                            <span className="truncate">{child.name}</span>
                                                        </Link>
                                                        <span className="text-app-caption text-app-muted font-app-mono mt-1 block pl-8 tabular-nums sm:hidden">
                                                            {money(childLine?.spent ?? 0, ledger.currency)}
                                                        </span>
                                                    </Table.Cell>
                                                    {lineCells(child, index, true)}
                                                    <Table.Cell align="end" className={CELL}>
                                                        <RowActions onEdit={() => edit({ doc: child })} row={child} />
                                                    </Table.Cell>
                                                </Table.Row>
                                            );
                                        }),
                                    ];
                                })}
                            </Table.Body>
                        </Table>
                    )}
                </div>
            </TabbedCard>
            {showSuggestions && suggestions.length > 0 && !atExpenseCap ? (
                <SettingsCard
                    action={<span className="dash-figure text-app-muted text-app-label">{suggestions.length}</span>}
                    title={copy.suggested}
                >
                    <div className="flex flex-wrap gap-2 p-4">
                        {suggestions.map((preset) => (
                            <Chip
                                key={preset.name}
                                onClick={() =>
                                    writes.add({
                                        color: income ? INCOME_COLOR : preset.color,
                                        emoji: null,
                                        icon: preset.icon,
                                        income,
                                        name: labelOf(preset.name),
                                        parentId: null,
                                        preset: preset.name,
                                    })
                                }
                            >
                                <HugeiconsIcon icon={PlusSignIcon} size={14} />
                                {labelOf(preset.name)}
                            </Chip>
                        ))}
                    </div>
                </SettingsCard>
            ) : null}
            <CategoryEditor onClose={() => setEditorOpen(false)} open={editorOpen} target={editing} />
        </Tray>
    );
}
