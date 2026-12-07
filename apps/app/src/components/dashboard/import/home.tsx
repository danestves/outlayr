import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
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
import { useImportReconcile, useImportStore } from "./undo";

type Tab = "history" | "new";

const RECENT = 4;
const READABLE = /\.(?:csv|tsv|txt|pdf|mmbackup|xlsx|fydb)$/i;
const ZIP = /\.zip$/i;

function useOpenFile() {
    const navigate = useNavigate();
    const { home } = useIntlayer("dashboard-import");
    const notionAllowed = useNotionAllowed();
    const upload = useExportUpload((message) => importToasts.add({ title: message, type: "destructive" }));
    return (file: File, source: ImportSource | null = null) => {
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
        const to = routeOf(file, source);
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
    record ? `${short(record.at)} · ${(record.entryIds.length + record.transferIds.length).toLocaleString()}` : "–";

interface Source {
    hint: ReactNode;
    source: ImportSource;
    title: ReactNode;
}

const ACCEPT: Record<Exclude<ImportSource, "notion">, string> = {
    bluecoins: ".fydb",
    csv: ".csv,.tsv,.txt,text/csv",
    moneyManager: ".mmbackup",
    moneyPro: ".pdf,application/pdf",
    pdf: ".pdf,application/pdf",
    tuCaja: ".xlsx",
};

const READ = {
    bluecoins: "readOnDevice",
    csv: "readOnDevice",
    moneyManager: "readOnDevice",
    moneyPro: "readOnDevice",
    notion: "readByNotionConnection",
    pdf: "readByAiFile",
    tuCaja: "readOnDevice",
} as const;

const PICK_ROW =
    "flex w-full min-w-0 items-center gap-3 px-4 py-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

function SourceSelect({
    onNotion,
    onSelect,
    onSuggest,
    openFile,
    over,
    selected,
}: {
    onNotion: () => void;
    onSelect: (source: ImportSource) => void;
    onSuggest: () => void;
    openFile: (file: File, source: ImportSource | null) => void;
    over: boolean;
    selected: ImportSource;
}) {
    const { home, sources } = useIntlayer("dashboard-import");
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
        { hint: sources.moneyManagerHint, source: "moneyManager", title: sources.moneyManager },
        ...(notionAllowed ? [{ hint: notionHint, source: "notion" as const, title: sources.notion }] : []),
        { hint: sources.csvHint, source: "csv", title: sources.csv },
        { hint: sources.pdfHint, source: "pdf", title: sources.pdf },
        { hint: sources.tuCajaHint, source: "tuCaja", title: sources.tuCaja },
        { hint: sources.bluecoinsHint, source: "bluecoins", title: sources.bluecoins },
        { hint: sources.moneyProHint, source: "moneyPro", title: sources.moneyPro },
    ];
    const active = rows.find((row) => row.source === selected) ?? rows[0];
    if (!active) {
        return null;
    }
    const record = last.get(active.source);
    const guide = sources.guide[active.source];
    const steps = [guide.one, guide.two, guide.three];
    const fileSource = active.source === "notion" ? null : active.source;
    return (
        <div className="grid min-w-0 lg:grid-cols-[340px_minmax(0,1fr)]">
            <div className="border-border flex min-w-0 flex-col border-b lg:border-e lg:border-b-0">
                <ul data-rows-enter>
                    {rows.map((row, index) => {
                        const lastAt = last.get(row.source);
                        return (
                            <li className="border-border border-b" key={row.source}>
                                <button
                                    aria-pressed={row.source === active.source}
                                    className={`${PICK_ROW} app-row-in ${row.source === active.source ? "bg-app-tint/10" : "hover:bg-app-fill/50"}`}
                                    // SAFETY: CSS custom properties are legal inline styles.
                                    style={{ "--i": index } as CSSProperties}
                                    onClick={() => onSelect(row.source)}
                                    type="button"
                                >
                                    <SourceTile size="md" source={row.source} />
                                    <span className="min-w-0 flex-1">
                                        <b className="text-app-body block truncate leading-5 font-medium">
                                            {row.title}
                                        </b>
                                        <small className="text-muted-foreground text-app-label block truncate leading-5">
                                            {row.hint}
                                        </small>
                                    </span>
                                    {lastAt ? (
                                        <span className="dash-figure text-app-label text-muted-foreground flex-none">
                                            {day.short(lastAt.at)}
                                        </span>
                                    ) : null}
                                </button>
                            </li>
                        );
                    })}
                    <li>
                        <button
                            className="text-app-label text-muted-foreground hover:bg-app-fill/50 focus-visible:ring-ring flex w-full items-center gap-2 px-4 py-3 text-start transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
                            onClick={onSuggest}
                            type="button"
                        >
                            <Glyph icon={Add01Icon} size={16} />
                            {sources.notListed}
                        </button>
                    </li>
                </ul>
            </div>
            <div className="min-w-0 p-5 lg:p-7">
                <div className="app-rise-in max-w-[640px] min-w-0" key={active.source}>
                    <div className="flex items-center gap-3">
                        <SourceTile size="lg" source={active.source} />
                        <div className="min-w-0">
                            <h2 className="text-app-title leading-6 font-semibold">{active.title}</h2>
                            <p className="text-app-label text-muted-foreground">{sources[READ[active.source]]}</p>
                        </div>
                    </div>
                    <ol className="mt-6 flex flex-col gap-3">
                        {steps.map((step, index) => (
                            <li className="flex items-baseline gap-3" key={step.value}>
                                <span className="dash-figure text-app-label text-muted-foreground flex-none">
                                    {`0${index + 1}`}
                                </span>
                                <span className="text-app-body">{step}</span>
                            </li>
                        ))}
                    </ol>
                    {record ? (
                        <div className="border-border mt-6 flex items-center justify-between gap-3 border-t pt-3">
                            <span className="text-app-label text-muted-foreground">{home.lastImport}</span>
                            <span className="dash-figure text-app-label">{lastOf(record, day.short)}</span>
                        </div>
                    ) : null}
                    <div className="mt-6">
                        {fileSource ? (
                            <FilePicker accept={ACCEPT[fileSource]} onFile={(file) => openFile(file, fileSource)}>
                                {(open) => (
                                    <div
                                        className={`${DROPZONE} min-h-28 gap-3 px-4 py-5 ${over ? "border-primary bg-primary/6" : ""}`}
                                    >
                                        <p className="text-app-label">
                                            <b className="font-medium">{over ? home.dropHere : sources.dropFile}</b>
                                        </p>
                                        <Button onClick={open}>{sources.choose[fileSource]}</Button>
                                    </div>
                                )}
                            </FilePicker>
                        ) : (
                            <Button onClick={onNotion}>{sources.choose.notion}</Button>
                        )}
                    </div>
                </div>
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
    const { home } = useIntlayer("dashboard-import");
    const store = useImportStore();
    const records = useImportHistory(store);
    useImportReconcile(store, records);
    const notionAllowed = useNotionAllowed();
    const [notionOpen, setNotionOpen] = useState(notionReturn && notionAllowed);
    const [suggesting, setSuggesting] = useState(false);
    const openFile = useOpenFile();
    const [selected, setSelected] = useState<ImportSource>("moneyManager");
    const drop = useFileDrop((file) => openFile(file, selected));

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
                <ImportBar />
                <ImportTabs count={records.length} onTab={onTab} tab={tab} />
                <div className="mt-4 flex flex-col gap-4">
                    <Card>
                        <SourceSelect
                            onNotion={() => setNotionOpen(true)}
                            onSelect={setSelected}
                            onSuggest={() => setSuggesting(true)}
                            openFile={openFile}
                            over={drop.over}
                            selected={selected}
                        />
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
