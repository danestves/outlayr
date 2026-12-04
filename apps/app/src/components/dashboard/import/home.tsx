import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Tabs } from "panelui-web/tabs";
import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Empty } from "@/components/dashboard/home/empty";
import { SuggestDialog } from "@/components/dashboard/settings/about/suggest";
import { viewTransition } from "@/lib/motion";

import { handOff, kindOf, routeOf } from "./hand-off";
import { HistoryView, ImportTable, useRecordDay } from "./history";
import { NotionDialog, useExportUpload, useNotion, useNotionAllowed } from "./notion";
import { Card, DROPZONE, FilePicker, ImportBar, ImportPage, SourceTile, useFileDrop } from "./parts";
import { useImportHistory } from "./store";
import type { ImportRecord, ImportSource } from "./store";
import { importToasts } from "./toasts";
import { useImportStore, useRepairReconcile } from "./undo";

type Tab = "history" | "new";

const RECENT = 4;
const READABLE = /\.(?:csv|tsv|txt|pdf|mmbackup|xlsx|fydb)$/i;
const ZIP = /\.zip$/i;
const ACCEPT = ".csv,.tsv,.txt,.pdf,.mmbackup,.xlsx,.fydb,text/csv,application/pdf";
const NOTION_ACCEPT = `${ACCEPT},.zip,application/zip`;

function useOpenFile() {
    const navigate = useNavigate();
    const { home } = useIntlayer("dashboard-import");
    const notionAllowed = useNotionAllowed();
    const upload = useExportUpload((message) => importToasts.add({ title: message, type: "destructive" }));
    return (file: File) => {
        if (ZIP.test(file.name)) {
            if (notionAllowed) {
                void upload(file);
            } else {
                importToasts.add({ title: home.unknownFile.value, type: "destructive" });
            }
            return;
        }
        if (!READABLE.test(file.name) && file.type !== "text/csv" && file.type !== "application/pdf") {
            importToasts.add({ title: home.unknownFile.value, type: "destructive" });
            return;
        }
        handOff(file);
        const to = routeOf(file);
        void navigate(
            to === "/import/file"
                ? { search: { kind: kindOf(file) }, to, viewTransition: viewTransition("push-left") }
                : { to, viewTransition: viewTransition("push-left") }
        );
    };
}

export function ImportTabs({
    count,
    onTab,
    tab,
    variant = "underline",
}: {
    count: number;
    onTab: (tab: Tab) => void;
    tab: Tab;
    variant?: "segmented" | "underline";
}) {
    const { tabs } = useIntlayer("dashboard-import");
    return (
        <Tabs
            className="min-w-0"
            onValueChange={(value) => onTab(value === "history" ? "history" : "new")}
            value={tab}
            variant={variant}
        >
            <Tabs.List aria-label={tabs.newImport.value}>
                <Tabs.Trigger value="new">{tabs.newImport}</Tabs.Trigger>
                <Tabs.Trigger value="history">
                    {tabs.history}
                    <Tabs.Badge className="dash-figure text-muted-foreground bg-transparent! px-0">{count}</Tabs.Badge>
                </Tabs.Trigger>
            </Tabs.List>
        </Tabs>
    );
}

const lastOf = (record: ImportRecord | undefined, short: (at: number) => string) =>
    record ? `${short(record.at)} · ${record.entryIds.length.toLocaleString()}` : "–";

const GRID =
    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 sm:grid-cols-[minmax(0,1fr)_132px_150px_16px]";
const SOURCE_ROW =
    "w-full min-w-0 text-start transition-colors hover:bg-app-fill/50 focus-visible:bg-app-fill/50 focus-visible:outline-none";

interface Source {
    hint: ReactNode;
    run: () => void;
    source: ImportSource;
    title: ReactNode;
}

function SourceTable({ onNotion }: { onNotion: () => void }) {
    const { history, sources } = useIntlayer("dashboard-import");
    const navigate = useNavigate();
    const notionAllowed = useNotionAllowed();
    const notion = useNotion();
    const records = useImportHistory(useImportStore());
    const day = useRecordDay();
    const workspace = notion.sources.data?.workspaceName ?? null;
    const last = new Map<ImportSource, ImportRecord>();
    for (const record of records) {
        if (record.undoneAt === null && !last.has(record.source)) {
            last.set(record.source, record);
        }
    }
    let notionHint: ReactNode = sources.notionHint;
    if (notion.connected) {
        notionHint = workspace ? sources.notionConnected({ name: workspace }) : sources.notionConnectedPlain;
    }
    const rows: Source[] = [
        {
            hint: sources.moneyManagerHint,
            run: () => navigate({ to: "/import/money-manager", viewTransition: viewTransition("push-left") }),
            source: "moneyManager",
            title: sources.moneyManager,
        },
        ...(notionAllowed
            ? [{ hint: notionHint, run: onNotion, source: "notion" as const, title: sources.notion }]
            : []),
        {
            hint: sources.csvHint,
            run: () =>
                navigate({
                    search: { kind: "csv" },
                    to: "/import/file",
                    viewTransition: viewTransition("push-left"),
                }),
            source: "csv",
            title: sources.csv,
        },
        {
            hint: sources.pdfHint,
            run: () =>
                navigate({
                    search: { kind: "pdf" },
                    to: "/import/file",
                    viewTransition: viewTransition("push-left"),
                }),
            source: "pdf",
            title: sources.pdf,
        },
        {
            hint: sources.tuCajaHint,
            run: () => navigate({ to: "/import/tu-caja", viewTransition: viewTransition("push-left") }),
            source: "tuCaja",
            title: sources.tuCaja,
        },
        {
            hint: sources.bluecoinsHint,
            run: () => navigate({ to: "/import/bluecoins", viewTransition: viewTransition("push-left") }),
            source: "bluecoins",
            title: sources.bluecoins,
        },
    ];
    const readBy: Record<ImportSource, ReactNode> = {
        bluecoins: history.readByDevice,
        csv: history.readByDevice,
        moneyManager: history.readByDevice,
        notion: history.readByNotion,
        pdf: history.readByAi,
        tuCaja: history.readByDevice,
    };
    return (
        <div data-rows-enter>
            <div className={`${GRID} text-app-caption text-muted-foreground h-10 border-b font-medium`}>
                <span>{history.source}</span>
                <span className="max-sm:hidden">{history.readBy}</span>
                <span className="max-sm:hidden">{history.lastImport}</span>
            </div>
            {rows.map((row, index) => (
                <button
                    className={`${GRID} ${SOURCE_ROW} app-row-in border-b last:border-b-0`}
                    key={row.source}
                    // SAFETY: CSS custom properties are legal inline styles, though CSSProperties does not list them.
                    style={{ "--i": index } as CSSProperties}
                    onClick={row.run}
                    type="button"
                >
                    <span className="flex min-w-0 items-center gap-3">
                        <SourceTile size="md" source={row.source} />
                        <span className="min-w-0">
                            <b className="text-app-body block truncate leading-5 font-medium">{row.title}</b>
                            <small className="text-muted-foreground text-app-label block truncate leading-5">
                                {row.hint}
                            </small>
                        </span>
                    </span>
                    <span className="text-muted-foreground text-app-label max-sm:hidden">{readBy[row.source]}</span>
                    <span className="dash-figure text-app-label text-muted-foreground max-sm:hidden">
                        {lastOf(last.get(row.source), day.short)}
                    </span>
                    <Glyph className="text-muted-foreground flex-none" icon={ArrowRight01Icon} size={16} />
                </button>
            ))}
        </div>
    );
}

export function DropAnywhere({ over, onFile }: { over: boolean; onFile: (file: File) => void }) {
    const { flow, home } = useIntlayer("dashboard-import");
    const notionAllowed = useNotionAllowed();
    return (
        <div className="p-4">
            <div
                className={`${DROPZONE} rounded-app-sm min-h-24 gap-1 py-3 ${over ? "border-primary bg-primary/6" : ""}`}
            >
                <p className="text-app-label">
                    <b className="font-medium">{over ? home.dropHere : flow.dropBackup}</b>{" "}
                    <span className="text-muted-foreground">{flow.dropBackupHint}</span>
                </p>
                <FilePicker accept={notionAllowed ? NOTION_ACCEPT : ACCEPT} onFile={onFile}>
                    {(open) => (
                        <Button className="mt-2" onClick={open} size="sm" variant="outline">
                            {home.chooseFile}
                        </Button>
                    )}
                </FilePicker>
            </div>
        </div>
    );
}

function NewImportButton({ onClick }: { onClick: () => void }) {
    const { history } = useIntlayer("dashboard-import");
    return (
        <Button className="gap-1.5" onClick={onClick}>
            <Glyph icon={Add01Icon} size={16} />
            {history.newImport}
        </Button>
    );
}

export function ImportHome({
    notionReturn,
    onTab,
    tab,
}: {
    /** Back from Notion's consent screen, so the database picker opens on its own. */
    notionReturn: boolean;
    onTab: (tab: Tab) => void;
    tab: Tab;
}) {
    const { flow, home } = useIntlayer("dashboard-import");
    const store = useImportStore();
    const records = useImportHistory(store);
    useRepairReconcile(store, records);
    const notionAllowed = useNotionAllowed();
    const [notionOpen, setNotionOpen] = useState(notionReturn && notionAllowed);
    const [suggesting, setSuggesting] = useState(false);
    const openFile = useOpenFile();
    const drop = useFileDrop(openFile);

    if (tab === "history") {
        return (
            <ImportPage>
                <ImportBar tabs={<ImportTabs count={records.length} onTab={onTab} tab={tab} variant="segmented" />}>
                    <NewImportButton onClick={() => onTab("new")} />
                </ImportBar>
                {records.length > 0 && store ? (
                    <HistoryView records={records} store={store} />
                ) : (
                    <Card className="mt-4 flex-1">
                        <EmptyHistory onNew={() => onTab("new")} />
                    </Card>
                )}
            </ImportPage>
        );
    }

    return (
        <div className="contents" {...drop.props}>
            <ImportPage>
                <ImportBar>
                    <Button onClick={() => setSuggesting(true)} variant="outline">
                        {home.tellUs}
                    </Button>
                </ImportBar>
                <div className="border-b">
                    <ImportTabs count={records.length} onTab={onTab} tab={tab} />
                </div>
                <div className="mt-4 flex flex-col gap-4">
                    <Card footer={home.privacyText} title={flow.bringIn}>
                        <SourceTable onNotion={() => setNotionOpen(true)} />
                        <DropAnywhere onFile={openFile} over={drop.over} />
                    </Card>
                    {records.length > 0 && store ? (
                        <Card
                            action={
                                <Button onClick={() => onTab("history")} size="sm" variant="secondary">
                                    {home.seeAll}
                                </Button>
                            }
                            title={home.recent}
                        >
                            <ImportTable records={records.slice(0, RECENT)} store={store} />
                        </Card>
                    ) : null}
                </div>
            </ImportPage>
            {notionAllowed ? <NotionDialog onClose={() => setNotionOpen(false)} open={notionOpen} /> : null}
            <SuggestDialog onClose={() => setSuggesting(false)} open={suggesting} />
        </div>
    );
}

function EmptyHistory({ onNew }: { onNew: () => void }) {
    const { history } = useIntlayer("dashboard-import");
    return (
        <Empty
            action={
                <Button className="gap-1.5" onClick={onNew}>
                    <Glyph icon={Add01Icon} size={16} />
                    {history.newImport}
                </Button>
            }
            body={history.noImportsHint}
            kind="dock"
            title={history.noImports}
        />
    );
}

export type { Tab };
