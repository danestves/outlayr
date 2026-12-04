import Alert02Icon from "@hugeicons/core-free-icons/Alert02Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import Undo02Icon from "@hugeicons/core-free-icons/Undo02Icon";
import { isoDay } from "@outlayr/money/ledger-zone";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Kpi } from "panelui-web/kpi";
import { Table } from "panelui-web/table";
import { useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Cell, DataTable } from "@/components/dashboard/accounts/accounts-screen";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { accountRows } from "@/components/dashboard/accounts/model";
import { KpiBand } from "@/components/dashboard/accounts/parts";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile } from "@/components/ledger/tiles";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AppImportResult } from "@/lib/app-import/writes";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { Card, ContextStrip, ImportBar, ImportPage, SOURCE_ICON } from "../parts";
import { useImportHistory, undoable } from "../store";
import { useImportStore } from "../undo";
import { fill, IMPORT_APP_NAMES, planOf, planSize } from "./model";
import type { Draft, WebImportApp } from "./model";

const CENT = 0.005;

function Line({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className="text-app-label flex min-h-9 items-center gap-3 border-b px-4 last:border-0">
            <span className="text-muted-foreground min-w-0 truncate">{label}</span>
            <span className="dash-figure ms-auto max-w-56 truncate">{children}</span>
        </div>
    );
}

export function Importing({ draft }: { draft: Draft }) {
    const { flow } = useIntlayer("dashboard-import");
    const { importing } = useIntlayer("dashboard-import-app");
    const plan = planOf(draft);
    const count = planSize(plan);
    return (
        <ImportPage>
            <ImportBar title={importing.heading}>
                <Button disabled>{importing.title}</Button>
            </ImportBar>
            <ContextStrip
                leading={<Glyph className="text-muted-foreground flex-none" icon={SOURCE_ICON[draft.app]} size={16} />}
            >
                <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                    <b className="min-w-0 truncate font-medium">{draft.name}</b>
                </span>
            </ContextStrip>
            <div className="mt-4">
                <Card title={importing.writing}>
                    <div className="px-4 py-4">
                        <span className="text-app-label">{flow.saving({ count: String(count) })}</span>
                        <p className="text-muted-foreground text-app-label mt-3">
                            {fill(importing.body.value, { n: count.toLocaleString() })}
                        </p>
                    </div>
                </Card>
            </div>
        </ImportPage>
    );
}

export function Failed({ onRetry }: { onRetry: () => void }) {
    const { failed } = useIntlayer("dashboard-import-app");
    const { didntFinish } = useIntlayer("dashboard-import");
    return (
        <ImportPage>
            <ImportBar title={didntFinish}>
                <Button onClick={onRetry}>{failed.retry}</Button>
            </ImportBar>
        </ImportPage>
    );
}

interface DoneProps {
    app: WebImportApp;
    at: number;
    draft: Draft;
    entryCount: number;
    imported: AppImportResult;
    onUndo: () => Promise<boolean>;
    recordId: string | null;
    undone: boolean;
}

export function Done({ app, at, draft, entryCount, imported, onUndo, recordId, undone }: DoneProps) {
    const { money } = useDisplayFormat();
    const { bar, done } = useIntlayer("dashboard-import-app");
    const { columns, flow, history, upload } = useIntlayer("dashboard-import");
    const appName = IMPORT_APP_NAMES[app];
    const date = useDateFormat();
    const { ledger, overview } = useDashboard();
    const store = useImportStore();
    const records = useImportHistory(store);
    const [asking, setAsking] = useState(false);
    const [failed, setFailed] = useState(false);
    const rows = accountRows(ledger, overview);
    const checks = Object.entries(imported.expectedBalances).flatMap(([id, expected]) => {
        const row = rows.find((candidate) => candidate.id === id);
        return row ? [{ expected, row }] : [];
    });
    const matching = checks.filter(({ expected, row }) => Math.abs(row.balance - expected) < CENT).length;
    const day = date.day(isoDay(at, ledger.offsetAt(at)));
    const canUndo = recordId !== null && undoable(records)?.id === recordId;
    const confirm = async () => {
        setFailed(false);
        // Another tab may have imported since the dialog opened; only the newest standing import can go back.
        if (recordId === null || undoable(store?.snapshot() ?? [])?.id !== recordId) {
            setAsking(false);
            setFailed(true);
            return;
        }
        const ok = await onUndo();
        setAsking(false);
        setFailed(!ok);
    };
    if (undone) {
        return (
            <ImportPage>
                <ImportBar title={done.undone}>
                    <Button render={<Link to="/transactions" />}>{done.openTransactions}</Button>
                </ImportBar>
            </ImportPage>
        );
    }
    const kpis = [
        { label: done.entries, value: entryCount.toLocaleString() },
        { label: done.accounts, value: imported.accountIds.length.toLocaleString() },
        { label: done.categories, value: imported.categoryIds.length.toLocaleString() },
        ...(imported.budgetIds.length > 0
            ? [{ label: done.budgets, value: imported.budgetIds.length.toLocaleString() }]
            : []),
    ];
    return (
        <ImportPage>
            <ImportBar title={fill(done.movedIn.value, { day })}>
                <Button render={<Link to="/transactions" />}>{done.openTransactions}</Button>
            </ImportBar>
            <ContextStrip
                leading={<Glyph className="text-app-income flex-none" icon={CheckmarkCircle02Icon} size={18} />}
                trailing={
                    checks.length > 0 ? (
                        <span className="flex items-center gap-1.5">
                            <Glyph
                                className={matching === checks.length ? "text-app-income" : "text-app-warn"}
                                icon={matching === checks.length ? CheckmarkCircle02Icon : Alert02Icon}
                                size={15}
                            />
                            <span className="text-muted-foreground text-app-label">
                                {matching === checks.length
                                    ? fill(done.balancesAll.value, { n: checks.length })
                                    : fill(done.balancesSome.value, { n: matching, total: checks.length })}
                            </span>
                        </span>
                    ) : null
                }
            >
                <span className="text-app-label flex flex-wrap items-baseline gap-x-2">
                    <b className="font-medium">{appName}</b>
                    <span className="text-muted-foreground dash-figure">
                        {flow.progress({ done: String(entryCount), total: String(entryCount) })}
                    </span>
                </span>
            </ContextStrip>
            <div className="mt-4 flex flex-col gap-4">
                <KpiBand stacked={false}>
                    {kpis.map((kpi) => (
                        <Kpi className="gap-0" key={kpi.label.value}>
                            <Kpi.Header>
                                <Kpi.Title>{kpi.label}</Kpi.Title>
                            </Kpi.Header>
                            <Kpi.Value className="dash-figure mt-2 mb-0.5 truncate leading-7 font-semibold">
                                {kpi.value}
                            </Kpi.Value>
                        </Kpi>
                    ))}
                </KpiBand>
                <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="flex min-w-0 flex-col gap-4">
                        {failed ? <p className="text-app-warn text-app-label">{done.undoFailed}</p> : null}
                        {checks.length > 0 ? (
                            <Card
                                title={
                                    matching === checks.length
                                        ? fill(done.balancesAll.value, { n: checks.length })
                                        : fill(done.balancesSome.value, { n: matching, total: checks.length })
                                }
                            >
                                <DataTable
                                    head={[done.account, fill(done.shows.value, { app: appName }), done.inOutlayr, ""]}
                                    numbers={2}
                                >
                                    {checks.map(({ expected, row }) => {
                                        const ok = Math.abs(row.balance - expected) < CENT;
                                        return (
                                            <Table.Row key={row.id}>
                                                <Cell>
                                                    <span className="flex items-center gap-2.5">
                                                        <LookTile look={row.look} />
                                                        <span className="truncate">{row.name}</span>
                                                    </span>
                                                </Cell>
                                                <Cell figure>{money(expected, row.currency)}</Cell>
                                                <Cell figure>{money(row.balance, row.currency)}</Cell>
                                                <Cell>
                                                    <Glyph
                                                        className={ok ? "text-app-income" : "text-app-warn"}
                                                        icon={ok ? CheckmarkCircle02Icon : Alert02Icon}
                                                        size={16}
                                                    />
                                                </Cell>
                                            </Table.Row>
                                        );
                                    })}
                                </DataTable>
                            </Card>
                        ) : (
                            <Card title={fill(done.noCheck.value, { app: appName })} />
                        )}
                    </div>
                    <div className="flex min-w-0 flex-col gap-4">
                        <Card title={fill(done.undoTitle.value, { app: appName })}>
                            <Line label={upload.file}>{draft.name}</Line>
                            <Line label={columns.source}>{appName}</Line>
                            <Line label={history.readBy}>{history.readByDevice}</Line>
                            {canUndo ? (
                                <>
                                    <p className="text-muted-foreground text-app-label px-4 py-3 leading-5">
                                        {fill(done.undoBody.value, { day, n: entryCount.toLocaleString() })}
                                    </p>
                                    <div className="px-4 pb-4">
                                        <Button
                                            className="w-full gap-1.5"
                                            onClick={() => setAsking(true)}
                                            size="sm"
                                            variant="outline"
                                        >
                                            <Glyph icon={Undo02Icon} size={14} />
                                            {done.undo}
                                        </Button>
                                    </div>
                                </>
                            ) : null}
                        </Card>
                    </div>
                </div>
            </div>
            <ConfirmDialog
                action={done.undo}
                body={fill(done.undoBody.value, { day, n: entryCount.toLocaleString() })}
                cancel={bar.cancel}
                onAction={confirm}
                onOpenChange={setAsking}
                open={asking}
                title={fill(done.undoConfirm.value, { app: appName })}
                tone="destructive"
            />
        </ImportPage>
    );
}
