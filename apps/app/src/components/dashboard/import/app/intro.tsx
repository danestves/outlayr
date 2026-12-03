import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { Button } from "panelui-web/button";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import type { AppImportReadError } from "@/lib/app-import/read-backup";

import { Card, Columns, DROPZONE, DropTile, FileHead, FilePicker, ImportPage, fileSize, useFileDrop } from "../parts";
import { fill, IMPORT_APP_NAMES } from "./model";
import type { WebImportApp } from "./model";
import { AppImportBar, NavRow } from "./parts";

const MONEY_MANAGER_ACCEPT = ".mmbackup";
const TU_CAJA_ACCEPT = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const BLUECOINS_ACCEPT = ".fydb";

const ACCEPT = {
    moneyManager: MONEY_MANAGER_ACCEPT,
    tuCaja: TU_CAJA_ACCEPT,
    bluecoins: BLUECOINS_ACCEPT,
} as const satisfies Record<WebImportApp, string>;

export function Intro({
    app,
    onCancel,
    onFile,
}: {
    app: WebImportApp;
    onCancel: () => void;
    onFile: (file: File) => void;
}) {
    const { bar, intro } = useIntlayer("dashboard-import-app");
    const drop = useFileDrop(onFile);
    const appName = IMPORT_APP_NAMES[app];
    const copy = {
        bluecoins: {
            choose: intro.bluecoins.choose,
            drop: intro.bluecoins.drop,
            hint: intro.bluecoins.fileHint,
            items: intro.bluecoins.items,
            steps: intro.bluecoins.steps,
            title: intro.bluecoins.title,
        },
        moneyManager: {
            choose: intro.choose,
            drop: intro.drop,
            hint: intro.dropHint,
            items: intro.items,
            steps: intro.steps,
            title: intro.backupTitle,
        },
        tuCaja: {
            choose: intro.tuCaja.choose,
            drop: intro.tuCaja.drop,
            hint: intro.tuCaja.fileHint,
            items: intro.tuCaja.items,
            steps: intro.tuCaja.steps,
            title: intro.tuCaja.title,
        },
    }[app];
    return (
        <ImportPage>
            <AppImportBar onBack={onCancel} title={fill(bar.title.value, { app: appName })} />
            <Columns
                rail={
                    <>
                        <Card title={intro.comesOver}>
                            <ul className="divide-border divide-y">
                                {copy.items.map((item, index) => (
                                    <li
                                        className="text-muted-foreground text-app-label flex min-h-9 items-center justify-between gap-3 px-4"
                                        key={index}
                                    >
                                        {item}
                                        <Glyph className="text-muted-foreground" icon={Tick02Icon} size={14} />
                                    </li>
                                ))}
                            </ul>
                        </Card>
                        <Card title={intro.nothingFinal}>
                            <p className="text-muted-foreground text-app-label px-4 py-3 leading-5">
                                {intro.nothingFinalBody}
                            </p>
                        </Card>
                    </>
                }
            >
                <Card title={copy.title}>
                    <ol className="divide-border divide-y">
                        {copy.steps.map((step, index) => (
                            <li className="text-app-body flex min-h-14 items-center gap-3 px-4 font-medium" key={index}>
                                <span className="bg-app-fill dash-figure rounded-app-sm text-app-caption flex size-8 flex-none items-center justify-center border font-medium">
                                    {index + 1}
                                </span>
                                {step}
                            </li>
                        ))}
                    </ol>
                    <FilePicker accept={ACCEPT[app]} onFile={onFile}>
                        {(open) => (
                            <div className="p-5" {...drop.props}>
                                <div className={`${DROPZONE} h-84 ${drop.over ? "bg-app-fill" : ""}`}>
                                    <DropTile />
                                    <b className="text-app-body font-semibold">{copy.drop}</b>
                                    <small className="text-muted-foreground text-app-label mt-1.5 mb-4">
                                        {copy.hint}
                                    </small>
                                    <Button onClick={open}>{copy.choose}</Button>
                                </div>
                            </div>
                        )}
                    </FilePicker>
                </Card>
            </Columns>
        </ImportPage>
    );
}

export function Reading({
    app,
    name,
    onCancel,
    size,
}: {
    app: WebImportApp;
    name: string;
    onCancel: () => void;
    size: number;
}) {
    const { bar, reading } = useIntlayer("dashboard-import-app");
    return (
        <ImportPage>
            <AppImportBar onBack={onCancel} title={fill(bar.title.value, { app: IMPORT_APP_NAMES[app] })} />
            <Columns
                rail={
                    <Card title={reading.next}>
                        <p className="text-muted-foreground text-app-label px-4 py-3 leading-5">{reading.nextBody}</p>
                    </Card>
                }
            >
                <Card title={reading.file}>
                    <FileHead name={name} note={`${fileSize(size)}, ${reading.local}`} source={app} />
                    <NavRow title={reading.reading} />
                </Card>
            </Columns>
        </ImportPage>
    );
}

export function WrongFile({
    app,
    error,
    name,
    onCancel,
    onFile,
    size,
}: {
    app: WebImportApp;
    error: AppImportReadError;
    name: string;
    onCancel: () => void;
    onFile: (file: File) => void;
    size: number;
}) {
    const { bar, wrong } = useIntlayer("dashboard-import-app");
    const appName = IMPORT_APP_NAMES[app];
    const accept = ACCEPT[app];
    const copy = {
        damaged: { body: wrong.damagedBody, title: wrong.damagedTitle },
        newer: { body: wrong.newerBody, title: wrong.newerTitle },
        notBackup: { body: wrong.notBackupBody, title: wrong.notBackupTitle },
        notExport: {
            body: fill(wrong.notExportBody.value, { app: appName }),
            title: fill(wrong.notExportTitle.value, { app: appName }),
        },
        realbyte: { body: wrong.realbyteBody, title: wrong.realbyteTitle },
    }[error.kind];
    const bluecoinsCopy =
        error.kind === "damaged" || error.kind === "notExport"
            ? { body: wrong.bluecoinsBody, title: error.kind === "damaged" ? wrong.damagedTitle : wrong.bluecoinsTitle }
            : null;
    const shown = app === "bluecoins" && bluecoinsCopy != null ? bluecoinsCopy : copy;
    return (
        <ImportPage>
            <AppImportBar onBack={onCancel} title={fill(bar.title.value, { app: appName })} />
            <Columns
                rail={
                    <>
                        <Card title={wrong.file}>
                            <FileHead
                                name={name}
                                note={wrong.notRead.value.replace("{size}", fileSize(size))}
                                source={app}
                            />
                        </Card>
                        {error.kind === "notBackup" ? (
                            <Card title={wrong.reasons}>
                                <ul className="divide-border divide-y">
                                    {[
                                        { hint: wrong.damagedBody, label: wrong.damaged },
                                        { hint: wrong.newerBody, label: wrong.newer },
                                    ].map(({ hint, label }) => (
                                        <li
                                            className="text-app-label flex min-h-9 items-center justify-between gap-3 px-4 py-1.5"
                                            key={label.value}
                                        >
                                            <span className="text-muted-foreground flex-none">{label}</span>
                                            <span className="text-end">{hint}</span>
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        ) : null}
                    </>
                }
            >
                <Card title={wrong.title}>
                    <div className="p-5">
                        <div className={`${DROPZONE} h-105`}>
                            <DropTile bad />
                            <b className="text-app-body font-semibold">{shown.title}</b>
                            <small className="text-muted-foreground text-app-label mt-1.5 mb-4 max-w-sm leading-5">
                                {shown.body}
                            </small>
                            <FilePicker accept={accept} onFile={onFile}>
                                {(open) => <Button onClick={open}>{wrong.chooseOther}</Button>}
                            </FilePicker>
                        </div>
                    </div>
                </Card>
            </Columns>
        </ImportPage>
    );
}
