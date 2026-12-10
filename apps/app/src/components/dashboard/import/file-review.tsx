import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { Tabs } from "panelui-web/tabs";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { heldBalance } from "@/components/dashboard/accounts/model";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { MerchantTile } from "@/components/ledger/tiles";
import { Checkbox } from "@/components/ui/checkbox";
import { FormError } from "@/components/ui/form-error";
import { openAccounts } from "@/lib/dashboard-series-ledger";
import { balanceCheckable, net, tidyLabel } from "@/lib/import-file";
import type { StatementCheck } from "@/lib/import-file";
import type { CategoryChoice } from "@/lib/import-plan";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { changeIntoAccount } from "./draft";
import type { Draft, DraftStore } from "./draft";
import { AccountPick, CategoryPick, NONE, Pager, useEntryDay } from "./file-parts";
import { HEAD, useRecordDay } from "./history";
import type { FileModel, ModelRow } from "./model";
import { Card, ContextStrip, ImportBar, ImportPage, SOURCE_ICON, StepLine } from "./parts";

const PAGE = 16;
const ROW = "h-[52px] px-3 py-0 align-middle text-app-label! first:ps-4 last:pe-4";
const MATCHED = 0.005;

type Filter = "all" | "duplicates" | "new" | "pick";

const EXTENSION = { csv: ".csv", notion: "", pdf: ".pdf" } as const;
const HAS_EXTENSION = /\.[^./\\]+$/;
export const fileLabel = (draft: Pick<Draft, "name" | "source">) => {
    const extension = EXTENSION[draft.source];
    return extension !== "" && !HAS_EXTENSION.test(draft.name) ? `${draft.name}${extension}` : draft.name;
};

/** Rows bound for an account the user chose to leave out never get written. */
export function importable(model: FileModel) {
    const skipped = new Set(model.accounts.flatMap((row) => (row.choice.kind === "skip" ? [row.value] : [])));
    return model.rows.filter((row) => row.ticked && (row.fileAccount === null || !skipped.has(row.fileAccount)));
}

/** A lost plan cannot be replayed with the same ids, so a fresh Import stays off until the person starts over. */
function importState({
    failed,
    importing,
    lost,
    retryCount,
}: {
    failed: boolean;
    importing: number;
    lost: boolean;
    retryCount: number | null;
}) {
    if (lost) {
        return { disabled: true, empty: false, retry: false };
    }
    if (failed) {
        return { disabled: retryCount === 0, empty: retryCount === 0, retry: true };
    }
    return { disabled: importing === 0, empty: importing === 0, retry: false };
}

export function useAccountCurrency() {
    const { ledger } = useDashboard();
    return (id: string | null) =>
        openAccounts(ledger.books).find((row) => row.localId === id)?.currency ?? ledger.currency;
}

const filterOf = (row: ModelRow): Exclude<Filter, "all"> => {
    if (row.duplicate) {
        return "duplicates";
    }
    return row.category.kind === "none" ? "pick" : "new";
};

/** A filter whose tab has gone reads as All, so the list never waits on a row type that is gone. */
const filterShown = (filter: Filter, duplicates: number): Filter =>
    filter === "duplicates" && duplicates === 0 ? "all" : filter;

/** The balance check as one line in the context strip, or as the warn line on Done. */
export function BalanceLine({
    accountId,
    added,
    count,
    missing,
    statement,
}: {
    accountId: string;
    /** What this import adds; when it is already written the account balance includes it. */
    added: { net: number; written: boolean };
    count: number;
    /** Rows that didn't make it, named in the notice when they explain the gap. */
    missing: number;
    statement: StatementCheck;
}) {
    const { done, review } = useIntlayer("dashboard-import");
    const { money } = useDisplayFormat();
    const { ledger } = useDashboard();
    const currency = useAccountCurrency()(accountId);
    const account = openAccounts(ledger.books).find((row) => row.localId === accountId);
    const balance = heldBalance(ledger, accountId);
    const after = added.written ? balance : balance + added.net;
    const off = after - statement.end;
    const matches = Math.abs(off) < MATCHED;
    const name = account?.name ?? "";
    let notice: ReactNode = review.matchesBalance({ account: name });
    if (matches) {
        notice = `${money(after, currency)} · ${review.matchesBalance({ account: name })}`;
    } else if (missing > 0) {
        notice = done.offByRows({ amount: money(Math.abs(off), currency) });
    } else {
        notice = review.offBalance({ account: name, amount: money(Math.abs(off), currency) });
    }
    return (
        <span className="flex min-w-0 items-center gap-1.5">
            <Glyph
                className={`flex-none ${matches ? "text-app-income" : "text-app-warn"}`}
                icon={matches ? Tick02Icon : AlertCircleIcon}
                size={15}
            />
            <span className={`min-w-0 truncate ${matches ? "text-muted-foreground" : "text-app-warn"}`}>{notice}</span>
            <span className="sr-only">{count}</span>
        </span>
    );
}

function FoundLabel({ found, duplicate }: { found: ModelRow["found"]; duplicate: boolean }) {
    const { flow, resolve } = useIntlayer("dashboard-import");
    if (duplicate) {
        return <span className="text-muted-foreground whitespace-nowrap">{flow.foundDuplicate}</span>;
    }
    if (found === "none") {
        return <span className="text-app-warn whitespace-nowrap">{flow.foundNone}</span>;
    }
    const label: Record<Exclude<ModelRow["found"], "none">, ReactNode> = {
        ai: resolve.fromAi,
        entries: flow.foundDevice,
        file: flow.foundFile,
        rule: resolve.found.rule,
        you: resolve.found.you,
    };
    return <span className="text-muted-foreground whitespace-nowrap">{label[found]}</span>;
}

function StatusCell({
    locked,
    onInclude,
    onLeave,
    row,
}: {
    locked: boolean;
    onInclude: () => void;
    onLeave: () => void;
    row: ModelRow;
}) {
    const { resolve, review } = useIntlayer("dashboard-import");
    if (row.duplicate) {
        let action = null;
        if (!locked) {
            action = row.ticked ? (
                <button
                    className="text-muted-foreground hover:text-foreground text-app-caption cursor-pointer font-medium hover:underline"
                    onClick={onLeave}
                    type="button"
                >
                    {resolve.leaveOut}
                </button>
            ) : (
                <button
                    className="text-primary text-app-caption cursor-pointer font-medium hover:underline"
                    onClick={onInclude}
                    type="button"
                >
                    {review.importAnyway}
                </button>
            );
        }
        return (
            <span className="flex items-center gap-2 whitespace-nowrap">
                <span className="text-app-warn">{review.duplicate}</span>
                {action}
            </span>
        );
    }
    if (row.ticked) {
        return <span className="whitespace-nowrap">{review.new}</span>;
    }
    return (
        <span className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-muted-foreground">{review.leftOut}</span>
            {locked ? null : (
                <button
                    className="text-primary text-app-caption cursor-pointer font-medium hover:underline"
                    onClick={onInclude}
                    type="button"
                >
                    {review.include}
                </button>
            )}
        </span>
    );
}

function failedImportCopy({
    blocked,
    didntFinish,
    lost,
    partlySaved,
    storageBlocked,
}: {
    blocked: boolean;
    didntFinish: ReactNode;
    lost: boolean;
    partlySaved: ReactNode;
    storageBlocked: ReactNode;
}): ReactNode {
    if (blocked) {
        return storageBlocked;
    }
    return lost ? partlySaved : didntFinish;
}

function SelectAllBox({
    all,
    disabled,
    onSelect,
    some,
}: {
    all: boolean;
    disabled: boolean;
    onSelect: (checked: boolean) => void;
    some: boolean;
}) {
    const { review } = useIntlayer("dashboard-import");
    return (
        <Checkbox
            aria-label={review.selectAll.value}
            checked={all}
            disabled={disabled}
            indeterminate={some && !all}
            onCheckedChange={onSelect}
        />
    );
}

export function ReviewStep({
    blocked,
    draft,
    failed,
    lost,
    model,
    onBack,
    onImport,
    onStartOver,
    restored,
    retryCount,
    startOverDisabled,
    store,
}: {
    blocked: boolean;
    draft: Draft;
    /** The last write didn't finish, so some of its rows may already be in the ledger. */
    failed: boolean;
    /** The attempt's plan never reached storage, so its ids cannot be replayed. */
    lost: boolean;
    model: FileModel;
    onBack: () => void;
    onImport: () => void;
    onStartOver: () => void;
    restored: boolean;
    /** The frozen plan's rows, when a failed write waits to be replayed. */
    retryCount: number | null;
    /** A resumed send or a ledger still loading would leave the recovered record incomplete. */
    startOverDisabled: boolean;
    store: DraftStore;
}) {
    const copy = useIntlayer("dashboard-import");
    const { columns, done, flow, review, upload } = copy;
    const { money } = useDisplayFormat();
    const day = useEntryDay();
    const recordDay = useRecordDay();
    const [filter, setFilter] = useState<Filter>("all");
    const [selected, setSelected] = useState<readonly number[]>([]);
    const [page, setPage] = useState(0);
    const hasAccountColumn = draft.targets.includes("account");
    const accountId = hasAccountColumn ? null : draft.intoAccountId;
    const currency = useAccountCurrency()(accountId);
    const count = (which: Exclude<Filter, "all">) => model.rows.filter((row) => filterOf(row) === which).length;
    const effective = filterShown(filter, count("duplicates"));
    const visible = effective === "all" ? model.rows : model.rows.filter((row) => filterOf(row) === effective);
    const rows = importable(model);
    const statementRows = model.rows.filter((row) => row.balance !== null);
    const balanced = balanceCheckable([...rows, ...statementRows], currency);
    const newCount = rows.filter((row) => row.duplicate === null).length;
    const duplicateCount = rows.filter((row) => row.duplicate !== null).length;
    const importing = rows.length;
    const label = importing === 1 ? review.importOne : review.importCount({ count: importing.toLocaleString() });
    let retryLabel: ReactNode = copy.tryAgain;
    if (retryCount === 1) {
        retryLabel = done.retryOne;
    } else if (retryCount !== null) {
        retryLabel = done.retryRows({ count: retryCount.toLocaleString() });
    }
    const state = importState({ failed, importing, lost, retryCount });
    let buttonLabel: ReactNode = label;
    if (state.retry) {
        buttonLabel = retryLabel;
    } else if (state.empty) {
        buttonLabel = review.nothingSelected;
    }
    const tabs: { count: number; label: ReactNode; value: Filter }[] = [
        { count: model.rows.length, label: review.all, value: "all" },
        { count: count("new"), label: review.new, value: "new" },
        { count: count("pick"), label: review.pickCategory, value: "pick" },
        ...(count("duplicates") > 0
            ? [{ count: count("duplicates"), label: review.duplicates, value: "duplicates" as const }]
            : []),
    ];
    const pages = Math.max(1, Math.ceil(visible.length / PAGE));
    const current = Math.min(page, pages - 1);
    const shown = visible.slice(current * PAGE, current * PAGE + PAGE);
    const chosen = new Set(selected);
    const picked = model.rows.filter((row) => chosen.has(row.index));
    const allChosen = visible.length > 0 && visible.every((row) => chosen.has(row.index));
    const someChosen = visible.some((row) => chosen.has(row.index));
    const willImport = new Set(rows.map((row) => row.index));
    const entering = picked.filter((row) => willImport.has(row.index));
    const mixed = new Set(entering.map((row) => row.income)).size > 1;
    const first = entering[0]?.category;
    const shared =
        first && entering.every((row) => JSON.stringify(row.category) === JSON.stringify(first)) ? first : null;

    const tick = (row: ModelRow, on: boolean) => {
        if (row.duplicate) {
            store.change({
                forced: on
                    ? [...new Set([...draft.forced, row.index])]
                    : draft.forced.filter((index) => index !== row.index),
            });
            return;
        }
        store.change({
            unticked: on ? draft.unticked.filter((index) => index !== row.index) : [...draft.unticked, row.index],
        });
    };

    const select = (row: ModelRow, on: boolean) => {
        setSelected((indexes) => (on ? [...indexes, row.index] : indexes.filter((index) => index !== row.index)));
    };
    const selectAll = (on: boolean) => setSelected(on ? visible.map((row) => row.index) : []);

    const failedCopy = failedImportCopy({
        blocked,
        didntFinish: copy.didntFinish,
        lost,
        partlySaved: review.partlySaved,
        storageBlocked: review.storageBlocked,
    });

    const applyCategory = (choice: CategoryChoice) => {
        store.change({
            rowCategories: {
                ...draft.rowCategories,
                ...Object.fromEntries(entering.map((row) => [String(row.index), choice])),
            },
        });
        setSelected([]);
    };

    const pickInto = (value: string) => {
        changeIntoAccount(store, draft, value === NONE ? null : value);
    };

    const leaveOut = () => {
        const next = new Set(draft.unticked);
        for (const row of picked) {
            if (row.duplicate) {
                continue;
            }
            next.add(row.index);
        }
        store.change({
            forced: draft.forced.filter((index) => !picked.some((row) => row.index === index)),
            unticked: [...next],
        });
        setSelected([]);
    };

    const switchFilter = (next: Filter) => {
        setFilter(next);
        setPage(0);
        setSelected([]);
    };

    const sum = picked.reduce((totals, row) => {
        const code = row.currency;
        totals.set(code, (totals.get(code) ?? 0) + (row.income ? row.amount : -row.amount));
        return totals;
    }, new Map<string, number>());

    const head =
        picked.length > 0 ? (
            <div className="app-bulk-in flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
                <span className="text-app-label flex items-baseline gap-2">
                    <b className="font-medium">{flow.selectedCount({ count: String(picked.length) })}</b>
                    <span className="dash-figure text-muted-foreground flex flex-col">
                        {[...sum].map(([code, total]) => (
                            <span key={code}>{money(total, code, "always")}</span>
                        ))}
                    </span>
                </span>
                <span className="ms-auto flex flex-wrap items-center gap-2">
                    <span className="w-48">
                        <CategoryPick
                            choice={shared ?? { kind: "none" }}
                            disabled={failed || mixed || entering.length === 0}
                            income={entering[0]?.income ?? true}
                            newName={shared?.kind === "new" ? shared.name : null}
                            onPick={applyCategory}
                        />
                    </span>
                    {mixed ? <span className="text-muted-foreground text-app-caption">{review.bulkMixed}</span> : null}
                    <Button disabled={failed} onClick={leaveOut} size="sm" variant="outline">
                        {copy.resolve.leaveOut}
                    </Button>
                    <Button onClick={() => setSelected([])} size="sm" variant="ghost">
                        {flow.clear}
                    </Button>
                </span>
            </div>
        ) : (
            <Tabs
                className="min-w-0"
                onValueChange={(value) => switchFilter(tabs.find((tab) => tab.value === value)?.value ?? "all")}
                value={effective}
                variant="underline"
            >
                <Tabs.List aria-label={review.all.value}>
                    {tabs.map((tab) => (
                        <Tabs.Trigger key={tab.value} value={tab.value}>
                            {tab.label}
                            <Tabs.Badge className="dash-figure text-muted-foreground bg-transparent! px-0">
                                {tab.count}
                            </Tabs.Badge>
                        </Tabs.Trigger>
                    ))}
                </Tabs.List>
            </Tabs>
        );

    return (
        <ImportPage>
            <ImportBar step="review">
                <Button disabled={failed} onClick={onBack} variant="outline">
                    {copy.back}
                </Button>
                {failed ? <FormError>{failedCopy}</FormError> : null}
                <Button disabled={state.disabled} onClick={onImport}>
                    {buttonLabel}
                </Button>
            </ImportBar>
            <ContextStrip
                leading={
                    <Glyph className="text-muted-foreground flex-none" icon={SOURCE_ICON[draft.source]} size={16} />
                }
                trailing={
                    accountId !== null && model.statement && balanced ? (
                        <BalanceLine
                            accountId={accountId}
                            added={{ net: net(rows), written: false }}
                            count={rows.length}
                            missing={0}
                            statement={model.statement}
                        />
                    ) : null
                }
            >
                <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                    {hasAccountColumn ? null : (
                        <span className="flex items-center gap-1.5">
                            <span className="text-muted-foreground">{columns.into}</span>
                            <span className="w-52 min-w-0">
                                <AccountPick
                                    disabled={failed}
                                    extra={[{ label: copy.match.none.value, value: NONE }]}
                                    onPick={pickInto}
                                    placeholder={copy.resolve.pickAccount.value}
                                    value={draft.intoAccountId}
                                    withCode
                                />
                            </span>
                        </span>
                    )}
                    <b className="min-w-0 truncate font-medium">{fileLabel(draft)}</b>
                    <span className="text-muted-foreground dash-figure">
                        {review.newEntries({ count: newCount })}
                        {duplicateCount > 0 ? (
                            <>
                                <span aria-hidden>, </span>
                                {review.duplicateEntries({ count: duplicateCount })}
                            </>
                        ) : null}
                    </span>
                </span>
                <StepLine className="block pt-0.5" step="review" />
            </ContextStrip>
            {restored ? (
                <div className="text-app-label app-rise-in flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b py-2">
                    <Glyph className="flex-none" icon={RefreshIcon} size={16} />
                    <b className="font-medium">{review.pickingUp}</b>
                    <span className="text-muted-foreground">{review.keptNote}</span>
                    <Button
                        className="ms-auto"
                        disabled={startOverDisabled}
                        onClick={onStartOver}
                        size="sm"
                        variant="outline"
                    >
                        {review.startOver}
                    </Button>
                </div>
            ) : null}
            <div className="mt-4 flex flex-col gap-4">
                <Card
                    className="min-w-0 flex-1"
                    footer={
                        <>
                            <Pager
                                label={review.showing({ shown: shown.length, total: visible.length })}
                                onNext={() => setPage(current + 1)}
                                onPrevious={() => setPage(current - 1)}
                                page={current}
                                pages={pages}
                            />
                            {draft.source === "pdf" ? (
                                <span className="text-muted-foreground max-sm:hidden">{upload.privacyPdf}</span>
                            ) : null}
                            {draft.source !== "pdf" && draft.suggestions !== null ? (
                                <span className="text-muted-foreground max-sm:hidden">{copy.resolve.privacyLine}</span>
                            ) : null}
                        </>
                    }
                    head={<div className="flex min-h-10 w-full items-center ps-4">{head}</div>}
                >
                    <div data-rows-enter>
                        <Table containerClassName="overflow-x-auto max-sm:hidden">
                            <Table.Header>
                                <Table.Row className="border-b-0">
                                    <Table.Head className={`${HEAD} w-10`}>
                                        <SelectAllBox
                                            all={allChosen}
                                            disabled={failed || visible.length === 0}
                                            onSelect={selectAll}
                                            some={someChosen}
                                        />
                                    </Table.Head>
                                    <Table.Head className={`${HEAD} w-full`}>{columns.merchant}</Table.Head>
                                    <Table.Head className={HEAD}>{columns.category}</Table.Head>
                                    <Table.Head className={`${HEAD} max-lg:hidden`}>{columns.foundBy}</Table.Head>
                                    <Table.Head className={HEAD}>{columns.date}</Table.Head>
                                    <Table.Head align="end" className={HEAD}>
                                        {columns.amount}
                                    </Table.Head>
                                    <Table.Head className={`${HEAD} w-0`}>{columns.status}</Table.Head>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {shown.map((row) => {
                                    const duplicate = row.duplicate !== null;
                                    const dim = duplicate && !row.ticked;
                                    return (
                                        <Table.Row
                                            aria-selected={chosen.has(row.index)}
                                            className={chosen.has(row.index) ? "bg-app-tint/10" : undefined}
                                            key={row.index}
                                        >
                                            <Table.Cell className={ROW}>
                                                <Checkbox
                                                    aria-label={row.name}
                                                    checked={chosen.has(row.index)}
                                                    disabled={failed}
                                                    onCheckedChange={(checked) => select(row, checked)}
                                                />
                                            </Table.Cell>
                                            <Table.Cell className={`${ROW} w-full max-w-0`}>
                                                <span
                                                    className={`flex min-w-0 items-center gap-2 ${dim ? "text-muted-foreground" : ""}`}
                                                >
                                                    <MerchantTile name={row.name} />
                                                    <span className="min-w-0">
                                                        <b className="text-app-body block truncate leading-4 font-medium">
                                                            {row.name}
                                                        </b>
                                                        <small
                                                            aria-hidden={row.label === row.name}
                                                            className="dash-figure text-muted-foreground text-app-caption block truncate leading-4"
                                                        >
                                                            {row.label}
                                                        </small>
                                                        {duplicate ? (
                                                            <small className="text-muted-foreground text-app-caption block truncate leading-4">
                                                                {flow.alreadyInNote({
                                                                    when: row.duplicate
                                                                        ? recordDay.short(row.duplicate.at)
                                                                        : "",
                                                                })}
                                                            </small>
                                                        ) : null}
                                                    </span>
                                                </span>
                                            </Table.Cell>
                                            <Table.Cell className={`${ROW} w-52 ${dim ? "opacity-50" : ""}`}>
                                                <CategoryPick
                                                    choice={row.category}
                                                    disabled={dim || failed}
                                                    income={row.income}
                                                    newName={
                                                        row.fileCategory === null ? null : tidyLabel(row.fileCategory)
                                                    }
                                                    onPick={(choice) => {
                                                        const key = String(row.index);
                                                        store.change({
                                                            rowCategories: {
                                                                ...draft.rowCategories,
                                                                [key]: choice,
                                                            },
                                                        });
                                                    }}
                                                />
                                            </Table.Cell>
                                            <Table.Cell className={`${ROW} max-lg:hidden`}>
                                                <FoundLabel duplicate={duplicate} found={row.found} />
                                            </Table.Cell>
                                            <Table.Cell className={`${ROW} text-muted-foreground whitespace-nowrap`}>
                                                {day(row.at)}
                                            </Table.Cell>
                                            <Table.Cell
                                                align="end"
                                                className={`${ROW} dash-figure text-app-body! whitespace-nowrap ${dim ? "text-muted-foreground/70" : ""} ${row.income && !dim ? "text-app-income" : ""}`}
                                            >
                                                {money(row.income ? row.amount : -row.amount, row.currency, "always")}
                                            </Table.Cell>
                                            <Table.Cell className={`${ROW} w-0`}>
                                                <StatusCell
                                                    locked={failed}
                                                    onInclude={() => tick(row, true)}
                                                    onLeave={() => tick(row, false)}
                                                    row={row}
                                                />
                                            </Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table>
                        <div className="flex min-h-10 items-center gap-2 border-b px-4 sm:hidden">
                            <SelectAllBox
                                all={allChosen}
                                disabled={failed || visible.length === 0}
                                onSelect={selectAll}
                                some={someChosen}
                            />
                            <span className="text-app-label text-muted-foreground">{review.selectAll}</span>
                        </div>
                        <ul className="divide-border divide-y sm:hidden">
                            {shown.map((row) => {
                                const duplicate = row.duplicate !== null;
                                const dim = duplicate && !row.ticked;
                                return (
                                    <li
                                        className={`flex items-start gap-3 px-4 py-3 ${chosen.has(row.index) ? "bg-app-tint/10" : ""}`}
                                        key={row.index}
                                    >
                                        <Checkbox
                                            aria-label={row.name}
                                            checked={chosen.has(row.index)}
                                            className="mt-0.5"
                                            disabled={failed}
                                            onCheckedChange={(checked) => select(row, checked)}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex min-w-0 items-baseline gap-2">
                                                <b
                                                    className={`text-app-body min-w-0 flex-1 truncate font-medium ${dim ? "text-muted-foreground" : ""}`}
                                                >
                                                    {row.name}
                                                </b>
                                                <span
                                                    className={`dash-figure flex-none ${dim ? "text-muted-foreground/70" : ""} ${row.income && !dim ? "text-app-income" : ""}`}
                                                >
                                                    {money(
                                                        row.income ? row.amount : -row.amount,
                                                        row.currency,
                                                        "always"
                                                    )}
                                                </span>
                                            </div>
                                            <div className="text-app-label text-muted-foreground flex min-w-0 items-center gap-1.5">
                                                <span className="max-w-40 min-w-0">
                                                    <CategoryPick
                                                        choice={row.category}
                                                        disabled={dim || failed}
                                                        income={row.income}
                                                        newName={
                                                            row.fileCategory === null
                                                                ? null
                                                                : tidyLabel(row.fileCategory)
                                                        }
                                                        onPick={(choice) => {
                                                            const key = String(row.index);
                                                            store.change({
                                                                rowCategories: {
                                                                    ...draft.rowCategories,
                                                                    [key]: choice,
                                                                },
                                                            });
                                                        }}
                                                    />
                                                </span>
                                                <span aria-hidden>·</span>
                                                <span className="dash-figure flex-none">{day(row.at)}</span>
                                                <span className="ms-auto">
                                                    <StatusCell
                                                        locked={failed}
                                                        onInclude={() => tick(row, true)}
                                                        onLeave={() => tick(row, false)}
                                                        row={row}
                                                    />
                                                </span>
                                            </div>
                                            {duplicate ? (
                                                <div className="text-app-caption text-muted-foreground flex items-center gap-2">
                                                    <span className="truncate">
                                                        {flow.alreadyInNote({
                                                            when: row.duplicate
                                                                ? recordDay.short(row.duplicate.at)
                                                                : "",
                                                        })}
                                                    </span>
                                                </div>
                                            ) : null}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </Card>
            </div>
        </ImportPage>
    );
}
