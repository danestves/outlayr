import Alert02Icon from "@hugeicons/core-free-icons/Alert02Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import Undo02Icon from "@hugeicons/core-free-icons/Undo02Icon";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { useState } from "react";
import { useIntlayer } from "react-intlayer";

import { Cell, DataTable } from "@/components/dashboard/accounts/accounts-screen";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { accountRows } from "@/components/dashboard/accounts/model";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { LookTile } from "@/components/ledger/tiles";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AppImportResult } from "@/lib/app-import/writes";
import { useDisplayFormat } from "@/lib/ledger-settings";

import { Banner, Card, Columns, ImportPage } from "../parts";
import { fill, IMPORT_APP_NAMES, planOf, planSize } from "./model";
import type { Draft, WebImportApp } from "./model";
import { Figures, AppImportBar } from "./parts";

const CENT = 0.005;

export function Importing({ draft }: { draft: Draft }) {
    const { importing } = useIntlayer("dashboard-import-app");
    const plan = planOf(draft);
    const steps = [
        [importing.accounts, plan.accounts.length],
        [importing.categories, plan.categories.length],
        ...(plan.budgets.length > 0 ? [[importing.budgets, plan.budgets.length] as const] : []),
        [importing.entries, planSize(plan)],
    ] as const;
    return (
        <ImportPage>
            <AppImportBar title={importing.heading}>
                <Button aria-busy disabled>
                    {importing.title}
                </Button>
            </AppImportBar>
            <Columns
                rail={
                    <Card title={importing.steps}>
                        <ul className="divide-border divide-y">
                            {steps.map(([label, count]) => (
                                <li
                                    className="text-app-label flex min-h-9 items-center justify-between gap-3 px-4"
                                    key={label.value}
                                >
                                    <span className="text-muted-foreground">{label}</span>
                                    <span className="dash-figure">{count.toLocaleString()}</span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                }
            >
                <Card title={importing.writing}>
                    <div className="p-5">
                        <div className="rounded-app-lg text-app-body flex h-105 items-center justify-center border px-4 text-center">
                            {fill(importing.body.value, { n: planSize(plan).toLocaleString() })}
                        </div>
                    </div>
                </Card>
            </Columns>
        </ImportPage>
    );
}

export function Failed({ onBack, onRetry }: { onBack: () => void; onRetry: () => void }) {
    const { failed } = useIntlayer("dashboard-import-app");
    return (
        <ImportPage>
            <AppImportBar title={failed.title} />
            <Card>
                <Banner
                    action={
                        <span className="flex gap-2">
                            <Button onClick={onBack} size="sm" variant="outline">
                                {failed.back}
                            </Button>
                            <Button onClick={onRetry} size="sm">
                                {failed.retry}
                            </Button>
                        </span>
                    }
                    title={failed.title}
                    tone="bad"
                >
                    {failed.body}
                </Banner>
            </Card>
        </ImportPage>
    );
}

interface DoneProps {
    app: WebImportApp;
    at: number;
    entryCount: number;
    imported: AppImportResult;
    onUndo: () => Promise<boolean>;
    undone: boolean;
}

export function Done({ app, at, entryCount, imported, onUndo, undone }: DoneProps) {
    const { money } = useDisplayFormat();
    const { bar, done } = useIntlayer("dashboard-import-app");
    const appName = IMPORT_APP_NAMES[app];
    const date = useDateFormat();
    const { ledger, overview } = useDashboard();
    const [asking, setAsking] = useState(false);
    const [failed, setFailed] = useState(false);
    const rows = accountRows(ledger, overview);
    const checks = Object.entries(imported.expectedBalances).flatMap(([id, expected]) => {
        const row = rows.find((candidate) => candidate.id === id);
        return row ? [{ expected, row }] : [];
    });
    const matching = checks.filter(({ expected, row }) => Math.abs(row.balance - expected) < CENT).length;
    const day = date.day(new Date(at).toISOString().slice(0, 10));
    const confirm = async () => {
        setFailed(false);
        const ok = await onUndo();
        setAsking(false);
        setFailed(!ok);
    };
    if (undone) {
        return (
            <ImportPage>
                <AppImportBar title={done.undone}>
                    <Button render={<Link to="/transactions" />} size="sm">
                        {done.openTransactions}
                    </Button>
                </AppImportBar>
            </ImportPage>
        );
    }
    return (
        <ImportPage>
            <AppImportBar title={fill(done.movedIn.value, { day })}>
                <Button render={<Link to="/transactions" />} size="sm">
                    {done.openTransactions}
                </Button>
            </AppImportBar>
            <Figures
                items={[
                    { label: done.entries, value: entryCount },
                    { label: done.accounts, value: imported.accountIds.length },
                    { label: done.categories, value: imported.categoryIds.length },
                    ...(imported.budgetIds.length > 0
                        ? [{ label: done.budgets, value: imported.budgetIds.length }]
                        : []),
                ]}
            />
            <Columns
                rail={
                    <Card title={fill(done.undoTitle.value, { app: appName })}>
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
                    </Card>
                }
            >
                {failed ? <Banner title={done.undoFailed} tone="bad" /> : null}
                {checks.length > 0 ? (
                    <Card
                        action={
                            matching === checks.length ? (
                                <span className="text-app-income text-app-caption flex items-center gap-1.5">
                                    <span aria-hidden className="bg-app-income size-1.5 rounded-full" />
                                    {fill(done.matchesMm.value, { app: appName })}
                                </span>
                            ) : undefined
                        }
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
                                                className={ok ? "text-app-income" : "text-app-tint"}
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
                    <Card>
                        <p className="text-muted-foreground text-app-label px-4 py-3">
                            {fill(done.noCheck.value, { app: appName })}
                        </p>
                    </Card>
                )}
            </Columns>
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
