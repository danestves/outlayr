import ArrowLeft02Icon from "@hugeicons/core-free-icons/ArrowLeft02Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import LinkSquare02Icon from "@hugeicons/core-free-icons/LinkSquare02Icon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import { Link, useNavigate } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Menu } from "panelui-web/menu";
import { Sheet } from "panelui-web/sheet";
import { Table } from "panelui-web/table";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

import { Card, Cell, DataTable, MUTED } from "@/components/dashboard/accounts/accounts-screen";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { KpiBand, KpiCell } from "@/components/dashboard/accounts/parts";
import { titled, useDateFormat } from "@/components/dashboard/home/format";
import { useDocked, useWide } from "@/components/dashboard/insights/use-wide";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { AccountTile } from "@/components/ledger/tiles";
import { SlotNotFound } from "@/components/slot-error";
import { MenuContent } from "@/components/ui/menu-content";
import { SheetContent } from "@/components/ui/sheet-content";
import { daysBetween } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";

import { PanelAside, PanelBar, useDockOpening, useDockedKeys } from "../recurring/dock";
import { useInstallmentFlows } from "./flow-context";
import { useDeleteInstallment } from "./installment-dialogs";
import { InstallmentFlowsProvider } from "./installment-flows";
import { openRows, planById, planViews } from "./model";
import type { InstallmentView, PlanView } from "./model";
import {
    BADGE,
    OrderTile,
    OverdueBadge,
    PlanBar,
    PlanMenu,
    RowStatus,
    useCadenceText,
    useDueText,
    useRowLabel,
} from "./parts";

const BAR_MENU_OVERHANG = -23;

function usePlan(planId: string) {
    const { ledger } = useDashboard();
    return useMemo(() => planById(planViews(ledger), planId), [ledger, planId]);
}

function PaidOffBadge({ view }: { view: PlanView }) {
    const { detail } = useIntlayer("dashboard-installments");
    const due = useDueText();
    return (
        <Badge className={BADGE} variant="success">
            {view.paidOff ? detail.paidOffOn({ date: due(view.paidOff) }) : detail.paid}
        </Badge>
    );
}

function DetailBar({ view }: { view: PlanView }) {
    const { back, menu, title } = useIntlayer("dashboard-installments");
    const { open } = useInstallmentFlows();
    const { money: format } = useDisplayFormat();
    const navigate = useNavigate();
    const { next } = view;
    return (
        <PageBar
            title={
                <span className="flex min-w-0 items-center gap-2">
                    <Button
                        aria-label={back.value}
                        className="text-muted-foreground -ms-1.5 size-7.5"
                        nativeButton={false}
                        render={
                            <Link to="/installments" viewTransition={viewTransition("push-left", { back: true })} />
                        }
                        size="icon"
                        variant="ghost"
                    >
                        <Glyph icon={ArrowLeft02Icon} size={18} />
                    </Button>
                    <Link
                        className="text-muted-foreground hover:text-foreground font-medium"
                        to="/installments"
                        viewTransition={viewTransition("push-left", { back: true })}
                    >
                        {title}
                    </Link>
                    <Glyph icon={ArrowRight01Icon} className="text-muted-foreground flex-none" size={14} />
                    <span className="truncate">{view.name}</span>
                </span>
            }
        >
            {view.finished || !next ? (
                <PaidOffBadge view={view} />
            ) : (
                <>
                    {view.left > next.remaining ? (
                        <Button
                            className="max-sm:hidden"
                            onClick={() => open({ kind: "payAll", planId: view.id })}
                            variant="outline"
                        >
                            {menu.payAll({ amount: format(view.left, view.currency) })}
                        </Button>
                    ) : null}
                    <Button onClick={() => open({ installmentId: next.id, kind: "pay", planId: view.id })}>
                        {menu.pay({ amount: format(next.remaining, view.currency) })}
                    </Button>
                    <Menu>
                        <Menu.Trigger
                            aria-label={menu.more({ name: view.name }).value}
                            render={<Button size="icon" variant="outline" />}
                        >
                            <Glyph icon={MoreVerticalIcon} className="text-muted-foreground" />
                        </Menu.Trigger>
                        <MenuContent align="end" alignOffset={BAR_MENU_OVERHANG} className="w-60" sideOffset={4}>
                            {view.left > next.remaining ? (
                                <Menu.Item
                                    className="sm:hidden"
                                    onClick={() => open({ kind: "payAll", planId: view.id })}
                                >
                                    {menu.payAll({ amount: format(view.left, view.currency) })}
                                </Menu.Item>
                            ) : null}
                            <Menu.Item
                                onClick={() =>
                                    navigate({
                                        params: { accountId: view.account.id },
                                        to: "/accounts/$accountId",
                                        viewTransition: viewTransition("push-left"),
                                    })
                                }
                            >
                                <Glyph icon={LinkSquare02Icon} size={16} />
                                {menu.openAccount({ name: view.account.name })}
                            </Menu.Item>
                            <Menu.Separator />
                            <Menu.Item
                                onClick={() => open({ kind: "deletePending", planId: view.id })}
                                variant="destructive"
                            >
                                <Glyph icon={Delete02Icon} size={16} />
                                {menu.deletePending}
                            </Menu.Item>
                        </MenuContent>
                    </Menu>
                </>
            )}
        </PageBar>
    );
}

const note = (children: ReactNode) => (
    <span className="text-muted-foreground text-app-label min-w-0 truncate leading-5">{children}</span>
);

const rise = (children: ReactNode) => <span className="app-rise-in">{children}</span>;

function NextCell({ view }: { view: PlanView }) {
    const { detail, kpi } = useIntlayer("dashboard-installments");
    const { today } = useDashboard().ledger;
    const { money: format } = useDisplayFormat();
    const date = useDateFormat();
    const due = useDueText();
    const cadence = useCadenceText();
    const { next, overdue } = view;
    if (overdue) {
        return (
            <KpiCell color={MUTED} loose label={kpi.overdue} value={rise(format(overdue.amount, view.currency))}>
                <OverdueBadge>{kpi.since({ date: date.day(overdue.since) })}</OverdueBadge>
            </KpiCell>
        );
    }
    if (!next) {
        const terms =
            view.each === null ? null : detail.terms({ cadence: cadence(view.cadence) ?? "", count: view.count });
        return (
            <KpiCell
                color={MUTED}
                loose
                label={detail.plan}
                value={rise(format(view.each ?? view.scheduled, view.currency))}
            >
                {note(terms)}
            </KpiCell>
        );
    }
    const days = daysBetween(today, next.day);
    let when: ReactNode = detail.nextIn({ count: days, date: due(next.day) });
    if (days === 0) {
        when = detail.nextToday({ date: due(next.day) });
    } else if (days === 1) {
        when = detail.nextTomorrow({ date: due(next.day) });
    }
    return (
        <KpiCell color={MUTED} loose label={detail.next} value={rise(format(next.remaining, view.currency))}>
            {note(when)}
        </KpiCell>
    );
}

function Kpis({ view }: { view: PlanView }) {
    const { columns, detail, kpi, progress } = useIntlayer("dashboard-installments");
    const { locale } = useLocale();
    const { money: format } = useDisplayFormat();
    const due = useDueText();
    const cadence = useCadenceText();
    const open = openRows(view).length;
    let left: ReactNode = detail.installmentsLeft({ count: open });
    if (open === 0) {
        left = detail.nothingLeft;
    } else if (open === 1) {
        left = detail.installmentsLeftOne;
    }
    const every = view.finished ? null : cadence(view.cadence);
    return (
        <KpiBand stacked={false}>
            <KpiCell
                loose
                color={MUTED}
                label={kpi.leftToPay}
                tone={view.left === 0 ? "text-muted-foreground" : ""}
                value={rise(format(view.left, view.currency))}
            >
                {note(left)}
            </KpiCell>
            <KpiCell color={MUTED} loose label={detail.paid} value={rise(format(view.paid, view.currency))}>
                {note(progress({ count: view.count, paid: view.paidCount }))}
            </KpiCell>
            <NextCell view={view} />
            <KpiCell
                loose
                color={MUTED}
                label={view.purchaseDay ? detail.boughtFor({ date: due(view.purchaseDay) }) : columns.price}
                value={rise(format(view.price, view.currency))}
            >
                <span className="flex min-w-0 items-center gap-2">
                    <AccountTile account={view.account.look} size="xs" />
                    {note(every ? `${view.account.name} · ${titled(every, locale)}` : view.account.name)}
                </span>
            </KpiCell>
        </KpiBand>
    );
}

function RowMenu({ item, view }: { item: InstallmentView; view: PlanView }) {
    const { menu } = useIntlayer("dashboard-installments");
    const { open } = useInstallmentFlows();
    const remove = useDeleteInstallment();
    const label = useRowLabel();
    return (
        <Menu>
            <Menu.Trigger
                aria-label={menu.more({ name: label(view, item) }).value}
                render={
                    <Button className="text-muted-foreground -mx-2 -my-1 size-6.5" size="icon-sm" variant="ghost" />
                }
            >
                <Glyph icon={MoreVerticalIcon} size={17} />
            </Menu.Trigger>
            <MenuContent align="end" alignOffset={-4} className="w-60" sideOffset={4}>
                <Menu.Item onClick={() => open({ installmentId: item.id, kind: "edit", planId: view.id })}>
                    <Glyph icon={PencilEdit01Icon} size={16} />
                    {menu.edit}
                </Menu.Item>
                {item.status === "paid" ? null : (
                    <>
                        <Menu.Separator />
                        <Menu.Item onClick={() => remove(view, item)} variant="destructive">
                            <Glyph icon={Delete02Icon} size={16} />
                            {menu.deleteInstallment}
                        </Menu.Item>
                    </>
                )}
            </MenuContent>
        </Menu>
    );
}

function PaidFrom({ item }: { item: InstallmentView }) {
    const { ledger } = useDashboard();
    const { detail } = useIntlayer("dashboard-installments");
    if (item.status !== "paid") {
        return null;
    }
    if (item.paidFrom === null) {
        return detail.outside;
    }
    return ledger.books.accounts.find((row) => row.localId === item.paidFrom)?.name ?? null;
}

function Schedule({ view }: { view: PlanView }) {
    const { columns, detail } = useIntlayer("dashboard-installments");
    const { money: format } = useDisplayFormat();
    const due = useDueText();
    const label = useRowLabel();
    const rows = view.rows.toSorted((a, b) => a.sequence - b.sequence);
    return (
        <Card
            action={<PlanBar className="w-50 max-sm:w-30" view={view} />}
            className="flex-1"
            count={rows.length}
            title={detail.schedule}
        >
            <DataTable
                density="comfortable"
                head={[
                    columns.installment,
                    columns.due,
                    columns.status,
                    columns.paidFrom,
                    columns.amount,
                    columns.leftAfter,
                ]}
                phoneHidden={[2, 4, 5]}
            >
                {rows.map((item) => {
                    const muted = item.status === "paid" && !view.finished;
                    return (
                        <Table.Row className={muted ? "text-muted-foreground" : ""} key={item.id}>
                            <Cell>{label(view, item)}</Cell>
                            <Cell className="dash-figure">{due(item.day)}</Cell>
                            <Cell>
                                <RowStatus item={item} next={item.id === view.next?.id} />
                            </Cell>
                            <Cell className="text-muted-foreground">
                                <PaidFrom item={item} />
                            </Cell>
                            <Cell className="font-normal" figure>
                                {format(item.owed, view.currency)}
                            </Cell>
                            <Cell>
                                <span className="flex items-center justify-end gap-3">
                                    <span className="dash-figure text-app-body">
                                        {format(item.leftAfter, view.currency)}
                                    </span>
                                    {view.finished ? null : <RowMenu item={item} view={view} />}
                                </span>
                            </Cell>
                        </Table.Row>
                    );
                })}
            </DataTable>
        </Card>
    );
}

function InstallmentCells({ view }: { view: PlanView }) {
    const { status, v2 } = useIntlayer("dashboard-installments");
    const { ledger } = useDashboard();
    const date = useDateFormat();
    return (
        <div className="rounded-app-sm bg-border mt-3 grid grid-cols-3 gap-px overflow-hidden border">
            {view.rows
                .filter((item) => item.sequence > 0)
                .toSorted((a, b) => a.sequence - b.sequence)
                .map((item) => {
                    const late = item.overdue;
                    const days = daysBetween(ledger.today, item.day);
                    let line: ReactNode = status.inDays({ count: Math.max(0, days) });
                    if (item.status === "paid") {
                        line = v2.paidOn({ date: date.day(item.paidOn ?? item.day) });
                    } else if (late) {
                        line = v2.daysLate({ count: Math.abs(days) });
                    } else if (days === 0) {
                        line = status.today;
                    } else if (days === 1) {
                        line = status.tomorrow;
                    } else if (item.sequence === view.count) {
                        line = v2.lastOne;
                    }
                    return (
                        <div
                            className={`flex min-w-0 flex-col gap-0.5 px-2 py-1.5 ${
                                late ? "bg-app-warn/7 ring-foreground ring-1 ring-inset" : "bg-card"
                            } ${item.status === "paid" ? "text-muted-foreground" : ""}`}
                            key={item.id}
                        >
                            <span className="dash-figure text-app-caption flex items-center gap-1 font-medium">
                                {item.status === "paid" ? <Glyph icon={Tick02Icon} size={11} /> : null}
                                {item.sequence}
                            </span>
                            <span className="text-app-micro truncate">{line}</span>
                        </div>
                    );
                })}
        </div>
    );
}

function DockBody({ frame, view }: { frame: "dock" | "sheet"; view: PlanView }) {
    const { detail, fee, menu, pay, progress, v2 } = useIntlayer("dashboard-installments");
    const { ledger } = useDashboard();
    const { open } = useInstallmentFlows();
    const { money: format } = useDisplayFormat();
    const date = useDateFormat();
    const { next, overdue } = view;
    const figure = format(next?.remaining ?? view.left, view.currency);
    const total = format(view.scheduled, view.currency);
    const left = format(view.left, view.currency);
    const finisher = view.rows.toSorted((a, b) => (a.day < b.day ? -1 : 1)).at(-1);
    const caption = v2.leftOfPlan({
        amount: left,
        date: date.day(finisher?.day ?? view.purchaseDay ?? ledger.today),
        total,
    });
    // Every payment the plan received, partials included, newest first.
    const payments = [...view.payments].toSorted((a, b) => b.day.localeCompare(a.day));
    const fromName = (id: string | null) =>
        id === null ? detail.outside.value : (ledger.books.accounts.find((row) => row.localId === id)?.name ?? "");
    const content = (
        <>
            <div className="flex items-baseline gap-2">
                <span className="app-rise-in dash-figure text-app-figure font-mono font-semibold tabular-nums">
                    {figure}
                </span>
                {overdue ? (
                    <span className="text-app-warn text-app-caption ms-auto font-medium">
                        {progress({ count: view.count, paid: view.paidCount })},{" "}
                        {v2.daysLate({ count: Math.abs(daysBetween(ledger.today, overdue.since)) })}
                    </span>
                ) : null}
            </div>
            <p className="text-muted-foreground text-app-caption mt-1 truncate">{caption}</p>
            <InstallmentCells view={view} />
            {payments.length === 0 ? null : (
                <>
                    <h3 className="text-app-caption mt-4 mb-1 font-semibold">{v2.paid}</h3>
                    <div>
                        {payments.map((payment) => (
                            <div
                                className="text-app-label grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b py-1.5 last:border-0"
                                key={payment.id}
                            >
                                <span className="dash-figure text-muted-foreground">{date.day(payment.day)}</span>
                                <span className="text-muted-foreground min-w-0 truncate">
                                    {payment.sequence > 0
                                        ? v2.fromAccount({
                                              account: fromName(payment.from),
                                              count: view.count,
                                              index: payment.sequence,
                                          })
                                        : fromName(payment.from)}
                                </span>
                                <span className="dash-figure">{format(payment.amount, view.currency)}</span>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </>
    );
    const foot = (
        <>
            {next ? (
                <Button
                    className="max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center"
                    onClick={() => open({ installmentId: next.id, kind: "pay", planId: view.id })}
                    size="sm"
                    variant="secondary"
                >
                    <span className="min-w-0 max-sm:truncate">{pay.submit({ amount: figure })}</span>
                </Button>
            ) : null}
            {next && view.left > next.remaining ? (
                <Button
                    className="max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center"
                    onClick={() => open({ kind: "payAll", planId: view.id })}
                    size="sm"
                    variant="outline"
                >
                    <span className="min-w-0 max-sm:truncate">{menu.payAll({ amount: left })}</span>
                </Button>
            ) : null}
            {next ? (
                <Button
                    className="max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center"
                    onClick={() => open({ fee: true, installmentId: next.id, kind: "pay", planId: view.id })}
                    size="sm"
                    variant="ghost"
                >
                    <span className="min-w-0 max-sm:truncate">{fee.add}</span>
                </Button>
            ) : null}
        </>
    );
    if (frame === "dock") {
        return (
            <>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-2">{content}</div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-5 py-3">{foot}</div>
            </>
        );
    }
    return (
        <>
            <Sheet.Body className="px-5 pt-4 pb-6">{content}</Sheet.Body>
            <Sheet.Footer className="flex flex-wrap items-center gap-2 px-5 pt-3 pb-5 max-sm:grid max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:flex-row">
                {foot}
            </Sheet.Footer>
        </>
    );
}

function DockHeader({ view }: { view: PlanView }) {
    const cadence = useCadenceText();
    const every = cadence(view.cadence);
    return (
        <div className="flex items-center gap-2.5">
            <OrderTile look={view.look} />
            <span className="flex min-w-0 flex-col">
                <span className="text-app-title truncate font-semibold">{view.name}</span>
                <span className="text-muted-foreground text-app-caption truncate">
                    {every ? `${view.account.name}, ${every}` : view.account.name}
                </span>
            </span>
        </div>
    );
}

export function InstallmentDock({
    onClose,
    onStep,
    position,
    view,
}: {
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    position: ReactNode;
    view: PlanView | null;
}) {
    const wide = useWide();
    const docked = useDocked();
    const animate = useDockOpening(view?.id ?? null);
    const surface = useRef<HTMLElement>(null);
    useDockedKeys({ active: docked && view !== null, onClose, onStep, surface });
    const [shown, setShown] = useState(view);
    if (view && view !== shown) {
        setShown(view);
    }
    if (docked) {
        if (view === null) {
            return null;
        }
        return (
            <PanelAside animate={animate} slotRef={surface}>
                <PanelBar
                    docked
                    more={<PlanMenu view={view} />}
                    onClose={onClose}
                    onStep={onStep}
                    position={position}
                    title={view.name}
                />
                <div className="px-5 pt-4">
                    <DockHeader view={view} />
                </div>
                <DockBody frame="dock" view={view} />
            </PanelAside>
        );
    }
    return (
        <Sheet
            onOpenChange={(open) => (open ? undefined : onClose())}
            open={view !== null}
            side={wide ? "right" : "bottom"}
        >
            <SheetContent
                className={wide ? "sm:w-[min(24rem,calc(100vw-2*var(--sheet-gap)))]" : undefined}
                showClose={false}
                showGrabber={false}
                size={wide ? "auto" : "full"}
            >
                {shown ? (
                    <>
                        <PanelBar
                            docked={false}
                            more={<PlanMenu view={shown} />}
                            onClose={onClose}
                            onStep={onStep}
                            position={position}
                            title={shown.name}
                        />
                        <div className="px-5 pt-4">
                            <DockHeader view={shown} />
                        </div>
                        <DockBody frame="sheet" view={shown} />
                    </>
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

function NotFound() {
    const { back, detail, title } = useIntlayer("dashboard-installments");
    return (
        <main className="min-w-0 px-4 pb-5 sm:px-6">
            <PageBar title={title} />
            <SlotNotFound back="/installments" label={back} title={detail.notFound} />
        </main>
    );
}

function DetailPage({ planId }: { planId: string }) {
    const view = usePlan(planId);
    if (!view) {
        return <NotFound />;
    }
    return (
        <main className="@container flex min-h-dvh min-w-0 flex-col px-4 pb-5 sm:px-6">
            <DetailBar view={view} />
            <div className="flex flex-1 flex-col gap-4">
                <Kpis view={view} />
                <Schedule view={view} />
            </div>
        </main>
    );
}

export function InstallmentDetail({ planId }: { planId: string }) {
    return (
        <InstallmentFlowsProvider>
            <DetailPage planId={planId} />
        </InstallmentFlowsProvider>
    );
}
