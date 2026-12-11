import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
import Download04Icon from "@hugeicons/core-free-icons/Download04Icon";
import FolderOpenIcon from "@hugeicons/core-free-icons/FolderOpenIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { isoDay, wallNoon } from "@outlayr/money/ledger-zone";
import { transactionsToCsv } from "@outlayr/money/transaction-csv";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouteContext, useSearch } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Dialog } from "panelui-web/dialog";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Table } from "panelui-web/table";
import { Tabs } from "panelui-web/tabs";
import { useId, useRef, useState } from "react";
import type { DragEvent } from "react";
import { useIntlayer } from "react-intlayer";
import { Skeleton } from "skullet/react";

import { Empty } from "@/components/dashboard/home/empty";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { MerchantTile } from "@/components/ledger/tiles";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DateRangeField } from "@/components/ui/date-range-field";
import type { DateRangePreset } from "@/components/ui/date-range-field";
import { DialogContent } from "@/components/ui/dialog-content";
import { LoadError, StaleLine, useKeptFailure } from "@/components/ui/load-error";
import { RadioGroup } from "@/components/ui/radio";
import { shiftPeriodKey } from "@/lib/dashboard-series-period";
import { addDays } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { pushRows } from "@/lib/ledger-write";
import { settleJob } from "@/lib/settle";

import { settingsNotices, settingsToasts } from "../categories/write";
import { ChoiceRow, Row, SectionHead, SettingsCard, Tray } from "../parts";
import {
    archiveFileName,
    archivePushes,
    archiveRowCount,
    buildArchive,
    csvFileName,
    deletedEntries,
    eraseRows,
    inRange,
    parseArchive,
    restoreEntryRows,
    serializeArchive,
} from "./model";
import type { ArchiveDocument, EraseScope, PulledRow, Range, RangeKey } from "./model";
import { DATA_TABS } from "./tabs";
import { download, pullRows } from "./write";

const DELETED_TABLES = [
    "transactions",
    "installmentPlans",
    "installments",
    "outsidePayments",
    "installmentAllocations",
] as const;
const DELETED_KEY = ["settings.deletedEntries"];
const CELL = "whitespace-nowrap";
const WIDE = "max-md:hidden";
const nowMs = () => Date.now();
const monthLabel = (key: string) =>
    new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" }).format(wallNoon(`${key}-15`));
const PLACEHOLDER_ROWS: readonly PulledRow[] = ["a", "b", "c"].map((localId) => ({
    deletedAt: 0,
    fields: { amount: 10_000, date: 0, income: false, note: "Placeholder" },
    localId,
    restoredAt: null,
    table: "transactions",
    updatedAt: 0,
}));

const useLiveEntries = () => {
    const { ledger } = useDashboard();
    return ledger.books.transactions.filter((row) => row.deletedAt === null);
};

const FileTile = () => (
    <span className="bg-muted text-muted-foreground rounded-app-sm flex size-7 shrink-0 items-center justify-center">
        <HugeiconsIcon icon={FolderOpenIcon} size={16} />
    </span>
);

/** Its own hook so switching between CSV and archive doesn't refilter and reserialize every entry. */
function useExportCsv(entries: ReturnType<typeof useLiveEntries>, from: string, to: string) {
    const { ledger } = useDashboard();
    const { today } = ledger;
    const nameOf = new Map(ledger.books.categories.map((row) => [row.localId, row.name]));
    const picked = entries
        .filter((row) => inRange(row.date, { from, key: "custom", to }, today, ledger.offsetAt))
        .toSorted((a, b) => b.date - a.date)
        .map((row) => ({
            amount: row.amount,
            categoryName: nameOf.get(row.categoryId ?? "") ?? null,
            currency: row.currency,
            date: new Date(row.date),
            exchangeRate: row.exchangeRate ?? null,
            exchangeRateType: row.exchangeRateType ?? null,
            income: row.income,
            note: row.note,
        }));
    return {
        body: transactionsToCsv(picked, ledger.currency),
        count: picked.length,
        first: picked.at(-1)?.date.getTime(),
        last: picked[0]?.date.getTime(),
    };
}

function ExportTab() {
    const copy = useIntlayer("dashboard-data").export;
    const { ledger } = useDashboard();
    const entries = useLiveEntries();
    const [format, setFormat] = useState("csv");
    const [range, setRange] = useState<Range>({ from: "", key: "all", to: "" });
    const [busy, setBusy] = useState(false);
    const date = useDateFormat();
    const [now] = useState(() => new Date());
    const { today } = ledger;
    const year = today.slice(0, 4);
    const monthKey = today.slice(0, 7);
    const monthStart = `${monthKey}-01`;
    let earliestAt: number | null = null;
    let latestAt: number | null = null;
    for (const row of entries) {
        if (earliestAt === null || row.date < earliestAt) {
            earliestAt = row.date;
        }
        if (latestAt === null || row.date > latestAt) {
            latestAt = row.date;
        }
    }
    const earliest = earliestAt === null ? today : isoDay(earliestAt, ledger.offsetAt(earliestAt));
    const latest = latestAt === null ? today : isoDay(latestAt, ledger.offsetAt(latestAt));
    const ceiling = latest > today ? latest : today;
    const nextMonthStart = `${shiftPeriodKey(monthKey, 1)}-01`;
    const presets: readonly DateRangePreset<RangeKey>[] = [
        { from: "", key: "all", label: copy.allTime, to: "" },
        { from: `${year}-01-01`, key: "year", label: year, to: `${year}-12-31` },
        { from: monthStart, key: "month", label: monthLabel(monthKey), to: addDays(nextMonthStart, -1) },
        {
            from: `${shiftPeriodKey(monthKey, -1)}-01`,
            key: "lastMonth",
            label: monthLabel(shiftPeriodKey(monthKey, -1)),
            to: addDays(monthStart, -1),
        },
    ];
    const rangePreset = range.key === "custom" ? undefined : presets.find((preset) => preset.key === range.key);
    const rangeValue = {
        from: range.key === "custom" ? range.from : (rangePreset?.from ?? ""),
        key: range.key,
        to: range.key === "custom" ? range.to : (rangePreset?.to ?? ""),
    };
    const csv = useExportCsv(entries, rangeValue.from, rangeValue.to);
    const isArchive = format === "archive";
    const exportLabel = isArchive ? copy.exportArchive : copy.exportCsv;
    const save = () => {
        if (!isArchive) {
            download(csvFileName(now), csv.body, "text/csv;charset=utf-8");
            return;
        }
        setBusy(true);
        return settleJob(
            async () => {
                const document = buildArchive(await pullRows(), nowMs());
                download(archiveFileName(now), serializeArchive(document), "application/json");
            },
            {
                done: () => setBusy(false),
                failed: () => settingsToasts.add({ title: copy.failed.value, type: "destructive" }),
            }
        );
    };
    const footer = (
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <span className="text-app-muted text-app-label">
                {isArchive ? (
                    <span className="font-app-mono">{archiveFileName(now)}</span>
                ) : (
                    copy.entries({ count: csv.count })
                )}
            </span>
            <Button aria-busy={busy} disabled={busy} onClick={save}>
                <HugeiconsIcon icon={Download04Icon} size={16} />
                {busy ? copy.preparing : exportLabel}
            </Button>
        </div>
    );
    return (
        <Tray>
            <SettingsCard title={copy.format}>
                <RadioGroup aria-label={copy.format.value} className="gap-0" onValueChange={setFormat} value={format}>
                    <ChoiceRow hint={copy.csvHint} label={copy.csv} value="csv" />
                    <ChoiceRow hint={copy.archiveHint} label={copy.archive} value="archive" />
                </RadioGroup>
            </SettingsCard>
            <SettingsCard
                action={
                    isArchive || csv.first === undefined || csv.last === undefined ? null : (
                        <span className="dash-figure text-app-muted text-app-label">
                            {date.day(isoDay(csv.first, ledger.offsetAt(csv.first)))} -{" "}
                            {date.day(isoDay(csv.last, ledger.offsetAt(csv.last)))}
                        </span>
                    )
                }
                footer={footer}
                title={isArchive ? copy.archive : copy.range}
            >
                {isArchive ? (
                    <Row
                        hint={
                            <>
                                <span className="block">{copy.wholeLedger}</span>
                                <span className="block">{copy.photosOut}</span>
                            </>
                        }
                        label={copy.archive}
                    />
                ) : (
                    <div className="px-4 py-3">
                        <DateRangeField
                            max={ceiling}
                            min={earliest}
                            onValue={(next) =>
                                setRange(
                                    next.key === "custom"
                                        ? { from: next.from, key: next.key, to: next.to }
                                        : { from: "", key: next.key, to: "" }
                                )
                            }
                            presets={presets}
                            value={rangeValue}
                        />
                    </div>
                )}
            </SettingsCard>
            {isArchive ? null : (
                <SettingsCard title={copy.notInFile}>
                    <Row label={copy.leftOut} />
                    {(
                        [
                            [copy.leftNotes, copy.inArchive],
                            [copy.leftPhotos, copy.photosOut],
                            [copy.leftLooks, copy.inArchive],
                            [copy.leftSchedules, copy.inArchive],
                        ] as const
                    ).map(([label, note]) => (
                        <Row key={label.value} label={label}>
                            <span className="text-app-muted text-app-caption">{note}</span>
                        </Row>
                    ))}
                </SettingsCard>
            )}
        </Tray>
    );
}

function RestoreTab({ onExport }: { onExport: () => void }) {
    const copy = useIntlayer("dashboard-data").restore;
    const { export: exportLabel } = useIntlayer("dashboard-data").tabs;
    const { dbClient } = useRouteContext({ from: "__root__" });
    const queryClient = useQueryClient();
    const { ledger } = useDashboard();
    const { books } = ledger;
    const entries = useLiveEntries();
    const input = useRef<HTMLInputElement>(null);
    const [badName, setBadName] = useState<string | null>(null);
    const [picked, setPicked] = useState<{ document: ArchiveDocument; name: string } | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const [progress, setProgress] = useState({ done: 0, total: 0 });

    const read = async (file: File | undefined) => {
        if (!file) {
            return;
        }
        const document = parseArchive(await file.text());
        setBadName(document === null ? file.name : null);
        setPicked(document && { document, name: file.name });
        setConfirming(document !== null);
    };
    const onDrop = (event: DragEvent) => {
        event.preventDefault();
        read(event.dataTransfer.files[0]);
    };
    const replace = () => {
        if (!picked) {
            return;
        }
        setConfirming(false);
        setRestoring(true);
        return settleJob(
            async () => {
                const pushes = archivePushes(picked.document, await pullRows(), nowMs());
                if (pushes === null) {
                    setBadName(picked.name);
                    setPicked(null);
                    return;
                }
                setProgress({ done: 0, total: pushes.length });
                await pushRows(dbClient, pushes, (done) => setProgress({ done, total: pushes.length }));
                queryClient.removeQueries({ queryKey: DELETED_KEY });
                setPicked(null);
                settingsToasts.add({ title: copy.done.value });
            },
            {
                done: () => setRestoring(false),
                failed: () => settingsToasts.add({ title: copy.failed.value, type: "destructive" }),
            }
        );
    };
    const chooser = (
        <input
            accept=".json,application/json"
            aria-label={copy.choose.value}
            className="hidden"
            onChange={(event) => {
                read(event.target.files?.[0]);
                event.target.value = "";
            }}
            ref={input}
            type="file"
        />
    );
    const counts = [
        [copy.transactions, entries.length],
        [copy.categories, books.categories.filter((row) => row.deletedAt === null).length],
        [copy.budgets, books.budgets.filter((row) => row.deletedAt === null).length],
        [copy.accounts, books.accounts.filter((row) => row.deletedAt === null).length],
    ] as const;
    const restoreFooter = badName ? (
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <span className="dash-figure text-muted-foreground text-app-label truncate">{badName}</span>
            <Button onClick={() => input.current?.click()} size="sm" variant="outline">
                {copy.another}
            </Button>
        </div>
    ) : (
        restoring && <span className="text-muted-foreground text-app-label">{copy.keepOpen}</span>
    );
    const ledgerStatus = badName ? copy.notChanged : copy.replaced;
    return (
        <>
            <Tray>
                <SettingsCard footer={restoreFooter} title={copy.title}>
                    <p className="text-muted-foreground text-app-label px-4 py-3">{copy.intro}</p>
                    {chooser}
                    {badName ? (
                        <Row
                            hint={copy.badBody}
                            label={copy.badTitle}
                            leading={
                                <span className="bg-destructive/10 text-destructive rounded-app-sm flex size-7 shrink-0 items-center justify-center">
                                    <HugeiconsIcon icon={AlertCircleIcon} size={16} />
                                </span>
                            }
                        />
                    ) : null}
                    {restoring ? (
                        <Row
                            hint={
                                <>
                                    <span className="flex items-baseline justify-between gap-2">
                                        <span className="min-w-0 truncate font-mono">{picked?.name}</span>
                                        <span className="dash-figure">
                                            {progress.done} / {progress.total}
                                        </span>
                                    </span>
                                    {/* PanelUI has no progress part. */}
                                    <span className="bg-muted mt-1.5 block h-1 overflow-hidden rounded-full">
                                        <span
                                            className="bg-primary block h-full rounded-full"
                                            style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }}
                                        />
                                    </span>
                                </>
                            }
                            label={copy.restoringRows({ count: picked ? archiveRowCount(picked.document) : 0 })}
                            leading={<FileTile />}
                        />
                    ) : null}
                    {!badName && picked && !restoring ? (
                        <Row
                            hint={`${archiveRowCount(picked.document)} ${copy.rows.value}`}
                            label={<span className="font-mono">{picked.name}</span>}
                            leading={<FileTile />}
                        >
                            <Button onClick={() => input.current?.click()} size="sm" variant="outline">
                                {copy.another}
                            </Button>
                        </Row>
                    ) : null}
                    {badName || picked || restoring ? null : (
                        // PanelUI has no file drop target.
                        <div
                            className="border-border rounded-app-lg m-4 flex flex-col items-center gap-1 border border-dashed px-4 py-8 text-center"
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={onDrop}
                        >
                            <HugeiconsIcon className="text-muted-foreground mb-1" icon={FolderOpenIcon} size={20} />
                            <b className="text-app-body font-medium">{copy.action}</b>
                            <span className="text-muted-foreground text-app-label mb-3">{copy.drop}</span>
                            <Button onClick={() => input.current?.click()} size="sm">
                                {copy.choose}
                            </Button>
                        </div>
                    )}
                </SettingsCard>
                <SettingsCard
                    action={
                        <span className="dash-figure text-muted-foreground text-app-label">
                            {restoring ? copy.beingReplaced : ledgerStatus}
                        </span>
                    }
                    footer={
                        restoring || badName ? null : (
                            <div className="flex w-full flex-wrap items-center justify-between gap-2">
                                <span className="text-muted-foreground text-app-label">{copy.exportFirst}</span>
                                <Button onClick={onExport} size="sm" variant="outline">
                                    <HugeiconsIcon icon={Download04Icon} size={16} />
                                    {exportLabel}
                                </Button>
                            </div>
                        )
                    }
                    title={copy.ledger}
                >
                    {counts.map(([label, count]) => (
                        <Row key={label.value} label={label}>
                            <span className="dash-figure text-app-body">{count}</span>
                        </Row>
                    ))}
                </SettingsCard>
            </Tray>
            <ConfirmDialog
                action={copy.replace}
                body={copy.confirmBody({ count: picked ? archiveRowCount(picked.document) : 0 })}
                cancel={copy.cancel}
                onAction={replace}
                onOpenChange={setConfirming}
                open={confirming}
                title={copy.confirmTitle}
                tone="destructive"
            />
        </>
    );
}

function DeletedTab() {
    const copy = useIntlayer("dashboard-data").deleted;
    const committer = useLedgerCommitter(settingsNotices);
    const queryClient = useQueryClient();
    const { ledger } = useDashboard();
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const query = useDeletedRows();
    const accounts = useDeletedAccounts();
    const firstLoad = useKeptFailure(query.error, query.isPending);
    const list = deletedEntries(query.data ?? [], accounts);
    const categoryNames = new Map(ledger.books.categories.map((row) => [row.localId, row.name]));
    const restore = async (id: string) => {
        const rows = query.data ?? [];
        const push = restoreEntryRows(rows, id, accounts, nowMs());
        if (push.length === 0) {
            return;
        }
        const lifted = new Set(push.map((row) => `${row.table}:${row.localId}`));
        queryClient.setQueryData<readonly PulledRow[]>(DELETED_KEY, (current) =>
            current?.filter((row) => !lifted.has(`${row.table}:${row.localId}`))
        );
        await committer.commit(push, { failed: copy.failed.value });
        queryClient.invalidateQueries({ queryKey: DELETED_KEY });
    };
    const failure = query.error ?? new Error("The deleted entries did not load");
    if (query.data === undefined && firstLoad.error) {
        return (
            <SettingsCard title={copy.title}>
                <LoadError
                    error={firstLoad.error}
                    kind="dock"
                    onRetry={() => query.refetch()}
                    retrying={firstLoad.retrying}
                    title={copy.loadFailed}
                    works={copy.works}
                />
            </SettingsCard>
        );
    }
    const loading = query.isPending;
    return (
        <SettingsCard
            action={
                list.length === 0 ? null : (
                    <span className="dash-figure text-muted-foreground text-app-label">{list.length}</span>
                )
            }
            footer={
                list.length > 0 ? <span className="text-muted-foreground text-app-label">{copy.footer}</span> : null
            }
            title={copy.title}
        >
            {query.isError ? (
                <StaleLine
                    at={query.dataUpdatedAt}
                    error={failure}
                    onRetry={() => query.refetch()}
                    retrying={query.isFetching}
                    works={copy.works}
                />
            ) : null}
            <div>
                {list.length === 0 && !loading ? (
                    <Empty
                        body={copy.emptyBody}
                        columns={[
                            { bar: "w-32", lead: true },
                            { bar: "w-24" },
                            { bar: "w-20" },
                            { bar: "w-16" },
                            { bar: "w-16" },
                            { align: "end", bar: "w-20" },
                            { bar: "w-6" },
                        ]}
                        head={[copy.merchant, copy.category, copy.account, copy.date, copy.deletedOn, copy.amount, ""]}
                        kind="list"
                        title={copy.emptyTitle}
                    />
                ) : (
                    <Skeleton loading={loading}>
                        <Table aria-label={copy.title.value} framed maxHeight="none">
                            <Table.Header className="in-data-[sticky]:bg-card">
                                <Table.Row>
                                    <Table.Head>{copy.merchant}</Table.Head>
                                    <Table.Head className={WIDE}>{copy.category}</Table.Head>
                                    <Table.Head className={WIDE}>{copy.account}</Table.Head>
                                    <Table.Head className={WIDE}>{copy.date}</Table.Head>
                                    <Table.Head className={WIDE}>{copy.deletedOn}</Table.Head>
                                    <Table.Head align="end">{copy.amount}</Table.Head>
                                    <Table.Head />
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {(loading ? PLACEHOLDER_ROWS : list).map((row) => {
                                    const note = String(row.fields.note ?? "");
                                    const category = categoryNames.get(String(row.fields.categoryId));
                                    const amount = money(
                                        Number(row.fields.amount),
                                        String(row.fields.currency ?? ledger.currency)
                                    );
                                    return (
                                        <Table.Row key={row.localId}>
                                            <Table.Cell className={`${CELL} max-w-56 font-medium`}>
                                                <span className="flex min-w-0 items-center gap-2.5">
                                                    <MerchantTile name={note} />
                                                    <span className="truncate">{note}</span>
                                                </span>
                                            </Table.Cell>
                                            <Table.Cell className={`${CELL} ${WIDE} text-muted-foreground`}>
                                                {category ? (
                                                    <Badge dot variant="outline">
                                                        {category}
                                                    </Badge>
                                                ) : null}
                                            </Table.Cell>
                                            <Table.Cell
                                                className={`${CELL} ${WIDE} text-muted-foreground max-w-44 truncate`}
                                            >
                                                {ledger.accounts.get(String(row.fields.accountId))?.name}
                                            </Table.Cell>
                                            <Table.Cell className={`${CELL} ${WIDE} dash-figure text-muted-foreground`}>
                                                {date.day(
                                                    isoDay(
                                                        Number(row.fields.date),
                                                        ledger.offsetAt(Number(row.fields.date))
                                                    )
                                                )}
                                            </Table.Cell>
                                            <Table.Cell className={`${CELL} ${WIDE} dash-figure text-muted-foreground`}>
                                                {date.day(
                                                    isoDay(row.deletedAt ?? 0, ledger.offsetAt(row.deletedAt ?? 0))
                                                )}
                                            </Table.Cell>
                                            <Table.Cell align="end" className={`${CELL} dash-figure font-medium`}>
                                                <span className="text-app-body">
                                                    {row.fields.income ? amount : `-${amount}`}
                                                </span>
                                            </Table.Cell>
                                            <Table.Cell align="end" className={CELL}>
                                                {loading ? null : (
                                                    <Button
                                                        aria-label={`${copy.restore.value} ${note}`}
                                                        onClick={() => restore(row.localId)}
                                                        size="sm"
                                                        variant="outline"
                                                    >
                                                        {copy.restore}
                                                    </Button>
                                                )}
                                            </Table.Cell>
                                        </Table.Row>
                                    );
                                })}
                            </Table.Body>
                        </Table>
                    </Skeleton>
                )}
            </div>
        </SettingsCard>
    );
}

function EraseBody({
    busy,
    onBusy,
    onClose,
    scope,
}: {
    busy: boolean;
    onBusy: (busy: boolean) => void;
    onClose: () => void;
    scope: EraseScope;
}) {
    const { erase: copy, restore: restoreCopy } = useIntlayer("dashboard-data");
    const committer = useLedgerCommitter(settingsNotices);
    const queryClient = useQueryClient();
    const count = useLiveEntries().length;
    const [typed, setTyped] = useState("");
    const formId = useId();
    const word = copy.word.value;
    const erase = async () => {
        onBusy(true);
        const rows = await pullRows().catch(() => null);
        if (rows === null || !(await committer.commit(eraseRows(rows, scope, nowMs())))) {
            committer.notify({ failed: true, text: copy.failed.value });
            onBusy(false);
            return;
        }
        queryClient.removeQueries({ queryKey: DELETED_KEY });
        onClose();
    };
    return (
        <>
            <Dialog.Header>
                <Dialog.Title>
                    {scope === "everything" ? copy.confirmEverythingTitle : copy.confirmTransactionsTitle}
                </Dialog.Title>
                <Dialog.Description>
                    {scope === "everything" ? copy.confirmEverythingBody : copy.confirmTransactionsBody}
                </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
                <form
                    id={formId}
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (typed === word && !busy) {
                            erase();
                        }
                    }}
                >
                    <Field>
                        <Field.Label>
                            <span>
                                {copy.typeBefore} <span className="text-destructive">{word}</span> {copy.typeAfter}
                            </span>
                        </Field.Label>
                        <Input
                            autoComplete="off"
                            onChange={(event) => setTyped(event.target.value)}
                            placeholder={word}
                            value={typed}
                        />
                    </Field>
                </form>
            </Dialog.Body>
            <Dialog.Footer>
                <Dialog.Close disabled={busy} render={<Button variant="secondary" />}>
                    {restoreCopy.cancel}
                </Dialog.Close>
                <Button
                    aria-busy={busy}
                    disabled={typed !== word || busy}
                    form={formId}
                    type="submit"
                    variant="destructive"
                >
                    {busy ? copy.erasing : copy.confirmAction({ count })}
                </Button>
            </Dialog.Footer>
        </>
    );
}

function EraseDialog({
    busy,
    onBusy,
    onClose,
    open,
    scope,
}: {
    busy: boolean;
    onBusy: (busy: boolean) => void;
    onClose: () => void;
    open: boolean;
    scope: EraseScope | null;
}) {
    return (
        <Dialog onOpenChange={(next) => next || busy || onClose()} open={open}>
            <DialogContent>
                {scope ? <EraseBody busy={busy} onBusy={onBusy} onClose={onClose} scope={scope} /> : null}
            </DialogContent>
        </Dialog>
    );
}

function EraseTab({ onExport }: { onExport: () => void }) {
    const { erase: copy, export: exportCopy } = useIntlayer("dashboard-data");
    const count = useLiveEntries().length;
    const [scope, setScope] = useState<EraseScope | null>(null);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const show = (next: EraseScope) => {
        setScope(next);
        setBusy(false);
        setOpen(true);
    };
    return (
        <>
            <Tray>
                <SettingsCard
                    action={
                        <span className="dash-figure text-app-muted text-app-label">
                            {count} {copy.logged}
                        </span>
                    }
                    footer={<span className="text-app-muted text-app-label">{copy.footer}</span>}
                    title={copy.title}
                >
                    <Row hint={copy.transactionsOnlyHint} label={copy.transactionsOnly}>
                        <Button onClick={() => show("transactions")} size="sm" variant="outline">
                            <span className="text-destructive">{copy.action}</span>
                        </Button>
                    </Row>
                    <Row hint={copy.everythingHint} label={copy.everything}>
                        <Button onClick={() => show("everything")} size="sm" variant="outline">
                            <span className="text-destructive">{copy.action}</span>
                        </Button>
                    </Row>
                </SettingsCard>
                <SettingsCard title={copy.before}>
                    <Row
                        hint={
                            <>
                                <span className="block">{copy.archiveHint}</span>
                                <span className="block">{exportCopy.photosOut}</span>
                            </>
                        }
                        label={copy.archive}
                        leading={<FileTile />}
                    >
                        <Button onClick={onExport} size="sm" variant="outline">
                            <HugeiconsIcon icon={Download04Icon} size={16} />
                            {copy.export}
                        </Button>
                    </Row>
                </SettingsCard>
            </Tray>
            <EraseDialog busy={busy} onBusy={setBusy} onClose={() => setOpen(false)} open={open} scope={scope} />
        </>
    );
}

const useDeletedRows = () => useQuery({ queryFn: () => pullRows(DELETED_TABLES), queryKey: DELETED_KEY });

function useDeletedAccounts() {
    const { accounts } = useDashboard().ledger.books;
    return new Set(accounts.filter((row) => row.deletedAt !== null).map((row) => row.localId));
}

export function DataSettings() {
    const { sections } = useIntlayer("dashboard-settings");
    const { tabs } = useIntlayer("dashboard-data");
    const search: { tab?: (typeof DATA_TABS)[number] } = useSearch({ strict: false });
    const navigate = useNavigate();
    const tab = search.tab ?? "export";
    const open = (next: (typeof DATA_TABS)[number]) =>
        navigate({ replace: true, search: { tab: next }, to: "/settings/data" });
    const deleted = useDeletedRows();
    const accounts = useDeletedAccounts();
    const held = deletedEntries(deleted.data ?? [], accounts).length;
    return (
        <Tray>
            <SectionHead title={sections.data} />
            <Tabs onValueChange={(next) => open(next)} value={tab} variant="underline">
                <div className="overflow-x-auto">
                    <Tabs.List aria-label={sections.data.value}>
                        {DATA_TABS.map((name) => (
                            <Tabs.Trigger key={name} value={name}>
                                {tabs[name]}
                                {name === "deleted" && held > 0 ? (
                                    <Badge className="ms-1.5" variant="secondary">
                                        {held}
                                    </Badge>
                                ) : null}
                            </Tabs.Trigger>
                        ))}
                    </Tabs.List>
                </div>
            </Tabs>
            <div data-motion="dissolve" key={tab}>
                {tab === "export" ? <ExportTab /> : null}
                {tab === "restore" ? <RestoreTab onExport={() => open("export")} /> : null}
                {tab === "deleted" ? <DeletedTab /> : null}
                {tab === "erase" ? <EraseTab onExport={() => open("export")} /> : null}
            </div>
        </Tray>
    );
}
