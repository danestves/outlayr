import ArrowDown02Icon from "@hugeicons/core-free-icons/ArrowDown02Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import ArrowUp02Icon from "@hugeicons/core-free-icons/ArrowUp02Icon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import { Link } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Menu } from "panelui-web/menu";
import { Sheet } from "panelui-web/sheet";
import { Table } from "panelui-web/table";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Card, Cell, DataTable, MUTED } from "@/components/dashboard/accounts/accounts-ui";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import type { AccountRow } from "@/components/dashboard/accounts/model";
import { KpiBand, KpiCell } from "@/components/dashboard/accounts/parts";
import { Empty } from "@/components/dashboard/home/empty";
import { useDateFormat } from "@/components/dashboard/home/format";
import { useDocked, useWide } from "@/components/dashboard/insights/use-wide";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { AccountTile } from "@/components/ledger/tiles";
import { SlotNotFound } from "@/components/slot-error";
import { MenuContent } from "@/components/ui/menu-content";
import { SheetContent } from "@/components/ui/sheet-content";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";

import { PanelAside, PanelBar, useDockOpening, useDockedKeys } from "../recurring/dock";
import { DebtFlowsProvider } from "./debt-flows";
import { useDebtFlows } from "./flow-context";
import { askOf, debtSchedule } from "./model";
import type { DebtRow, DebtSchedule, DueRow, Movement, PlanLine } from "./model";
import {
    BehindBadge,
    DetailMenu,
    DetailMenuItems,
    MoneyBar,
    OnTrackBadge,
    PayoffBar,
    PersonTile,
    liveLine,
    peopleOf,
    useDebts,
    useMoves,
    settlesAtOnce,
} from "./parts";

const DAY_MS = 86_400_000;
const BAR_MENU_OVERHANG = -23;

const daysBetween = (from: string, to: string) =>
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

const note = (children: ReactNode) => (
    <span className="text-muted-foreground text-app-caption min-w-0 truncate leading-5">{children}</span>
);

const rise = (children: ReactNode) => <span className="app-rise-in">{children}</span>;

function useDetail(accountId: string) {
    const { model, rows } = useDebts();
    const row = peopleOf(model).find((each) => each.account.id === accountId) ?? null;
    return { accounts: rows, row };
}

function DetailBar({ row }: { row: DebtRow }) {
    const { actions, back, detail, title } = useIntlayer("dashboard-debts");
    const moves = useMoves(row);
    const settled = row.standing === "settled";
    return (
        <PageBar
            title={
                <span className="flex min-w-0 items-center gap-2">
                    <Button
                        aria-label={back.value}
                        className="text-muted-foreground -ms-1.5 size-7.5"
                        nativeButton={false}
                        render={<Link to="/debts" viewTransition={viewTransition("push-left", { back: true })} />}
                        size="icon"
                        variant="ghost"
                    >
                        <Glyph icon={ArrowLeft01Icon} size={16} />
                    </Button>
                    <Link
                        className="text-muted-foreground hover:text-foreground font-normal"
                        to="/debts"
                        viewTransition={viewTransition("push-left", { back: true })}
                    >
                        {title}
                    </Link>
                    <Glyph icon={ArrowRight01Icon} className="text-muted-foreground flex-none" size={14} />
                    <span className="truncate">{row.account.name}</span>
                    {settled ? (
                        <Badge className="text-app-caption! ms-1 h-5.5 rounded-md px-2 font-medium" variant="success">
                            {detail.settled}
                        </Badge>
                    ) : null}
                </span>
            }
        >
            {(settled ? moves : moves.toReversed()).map((move, index) => {
                const primary = !settled && index === moves.length - 1;
                return (
                    <Button
                        className={primary ? "" : "max-sm:hidden"}
                        key={move.label.value}
                        onClick={move.run}
                        variant={primary ? "default" : "outline"}
                    >
                        <Glyph icon={move.icon} className={primary ? "" : "text-muted-foreground"} size={16} />
                        {move.label}
                    </Button>
                );
            })}
            <Menu>
                <Menu.Trigger
                    aria-label={actions.more({ name: row.account.name }).value}
                    render={<Button size="icon" variant="outline" />}
                >
                    <Glyph icon={MoreVerticalIcon} className="text-muted-foreground" />
                </Menu.Trigger>
                <MenuContent align="end" alignOffset={BAR_MENU_OVERHANG} className="w-60" sideOffset={4}>
                    {moves.map((move) => (
                        <Menu.Item className="sm:hidden" key={move.label.value} onClick={move.run}>
                            <Glyph icon={move.icon} size={16} />
                            {move.label}
                        </Menu.Item>
                    ))}
                    <DetailMenuItems row={row} />
                </MenuContent>
            </Menu>
        </PageBar>
    );
}

function PlanKpi({ row }: { row: DebtRow }) {
    const { ledger } = useDashboard();
    const { detail, plan } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const { currency } = row.account;
    const { line } = row;
    if (line === null) {
        return (
            <KpiCell color={MUTED} label={detail.plan} tone="text-muted-foreground" value="–">
                {note(plan.none)}
            </KpiCell>
        );
    }
    if (line.endedOn !== null) {
        const early = daysBetween(line.endedOn, line.targetDay);
        const day = date.day(line.endedOn);
        return (
            <KpiCell color={MUTED} label={detail.plan} value={rise(money(0, currency))}>
                {note(early > 0 ? plan.early({ count: early, date: day }) : plan.paidBack({ date: day }))}
            </KpiCell>
        );
    }
    const { pace } = line;
    const day = date.day(line.targetDay);
    if (pace && pace.monthsLeft > 0) {
        return (
            <KpiCell color={MUTED} label={detail.plan} value={rise(money(pace.perMonth, currency))}>
                {note(plan.monthUntil({ date: day }))}
            </KpiCell>
        );
    }
    return (
        <KpiCell color={MUTED} label={detail.plan} value={rise(money(pace?.perMonth ?? row.amount, currency))}>
            {note(plan.byDays({ count: Math.max(0, daysBetween(ledger.today, line.targetDay)), date: day }))}
        </KpiCell>
    );
}

function Kpis({ row }: { row: DebtRow }) {
    const { detail, kpi, plan } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const { added, repaid, since } = row.facts;
    const { currency } = row.account;
    const lent = row.facts.side === "owesYou";
    const times = (count: number) => (count === 1 ? detail.once : detail.times({ count }));
    let balanceLabel: ReactNode = detail.balance;
    if (row.standing === "owesYou") {
        balanceLabel = kpi.owesYou;
    } else if (row.standing === "youOwe") {
        balanceLabel = kpi.youOwe;
    }
    let sinceNote: ReactNode = null;
    if (since) {
        sinceNote =
            row.standing === "settled"
                ? plan.paidBack({ date: date.day(since) })
                : detail.since({ date: date.day(since) });
    }
    return (
        <KpiBand stacked={false}>
            <KpiCell color={MUTED} label={balanceLabel} value={rise(money(row.amount, currency))}>
                {note(sinceNote)}
            </KpiCell>
            <KpiCell
                color={MUTED}
                label={lent ? detail.lent : detail.borrowed}
                tone={added.count === 0 ? "text-muted-foreground" : ""}
                value={rise(money(added.total, currency))}
            >
                {note(times(added.count))}
            </KpiCell>
            <KpiCell
                color={MUTED}
                label={detail.paidBack}
                tone={repaid.count === 0 ? "text-muted-foreground" : ""}
                value={rise(money(repaid.total, currency))}
            >
                {note(times(repaid.count))}
            </KpiCell>
            <PlanKpi row={row} />
        </KpiBand>
    );
}

function ProgressCard({ row }: { row: DebtRow }) {
    const { actions, detail } = useIntlayer("dashboard-debts");
    const { open } = useDebtFlows();
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const line = liveLine(row);
    if (line === null) {
        return null;
    }
    const { currency, name } = row.account;
    const facts = { date: date.day(line.targetDay), name };
    const owesYou = row.standing === "owesYou";
    const { added, repaid } = row.facts;
    return (
        <Frame className="mt-4 min-w-0" variant="plain">
            <Frame.Panel className="bg-card flex flex-col gap-3 rounded-3xl border px-5 py-4">
                <div className="flex min-h-8 flex-wrap items-center gap-2.5">
                    <b className="text-app-label font-medium">
                        {owesYou ? detail.theyPay(facts) : detail.youPay(facts)}
                    </b>
                    {line.behind ? <BehindBadge amount={line.behind} currency={currency} /> : <OnTrackBadge />}
                    <Button
                        className="ms-auto"
                        onClick={() => open({ accountId: row.account.id, kind: "plan" })}
                        size="sm"
                        variant="outline"
                    >
                        {actions.changePlan}
                    </Button>
                </div>
                <PayoffBar row={row} />
                <div className="dash-figure text-muted-foreground text-app-caption flex justify-between gap-3">
                    <span>{detail.paidBackTotal({ amount: money(repaid.total, currency) })}</span>
                    <span>
                        {(owesYou ? detail.lentTotal : detail.borrowedTotal)({ amount: money(added.total, currency) })}
                    </span>
                </div>
            </Frame.Panel>
        </Frame>
    );
}

function AccountCell({ accounts, movement }: { accounts: readonly AccountRow[]; movement: Movement }) {
    const { detail } = useIntlayer("dashboard-debts");
    if (movement.kind === "boughtOnCredit" || movement.kind === "soldOnCredit") {
        return <span className="text-muted-foreground">–</span>;
    }
    const account = accounts.find((row) => row.id === movement.accountId);
    if (!account) {
        return <span className="text-muted-foreground">{detail.outside}</span>;
    }
    return (
        <span className="flex min-w-0 items-center gap-2">
            <AccountTile account={account.look} size="sm" />
            <span className="truncate">{account.name}</span>
        </span>
    );
}

function Movements({ accounts, row }: { accounts: readonly AccountRow[]; row: DebtRow }) {
    const { columns, detail, kinds } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const { movements } = row.facts;
    const { currency } = row.account;
    return (
        <Card className="mt-4 flex-1" count={movements.length} title={detail.movements}>
            {movements.length === 0 ? (
                <Empty
                    columns={[
                        { bar: "w-16" },
                        { bar: "w-24" },
                        { bar: "w-24" },
                        { bar: "w-40" },
                        { align: "end", bar: "w-20" },
                        { align: "end", bar: "w-20" },
                    ]}
                    head={[
                        columns.date,
                        columns.movement,
                        columns.account,
                        columns.note,
                        columns.amount,
                        columns.balance,
                    ]}
                    kind="list"
                    title={detail.noMovements}
                />
            ) : (
                <DataTable
                    density="comfortable"
                    head={[
                        columns.date,
                        columns.movement,
                        columns.account,
                        columns.note,
                        columns.amount,
                        columns.balance,
                    ]}
                    phoneHidden={[3, 4]}
                >
                    {movements.map((movement) => (
                        <Table.Row key={movement.id}>
                            <Cell className="dash-figure text-muted-foreground text-app-label">
                                {date.day(movement.day)}
                            </Cell>
                            <Cell>
                                <span className="text-app-label flex items-center gap-2.5 font-medium">
                                    <span className="bg-app-fill text-muted-foreground rounded-app-sm flex size-6.5 shrink-0 items-center justify-center">
                                        <Glyph icon={movement.amount > 0 ? ArrowDown02Icon : ArrowUp02Icon} size={14} />
                                    </span>
                                    {kinds[movement.kind]}
                                </span>
                            </Cell>
                            <Cell className="text-app-label">
                                <AccountCell accounts={accounts} movement={movement} />
                            </Cell>
                            <Cell className="text-muted-foreground text-app-label max-w-70 truncate">
                                {movement.note}
                            </Cell>
                            <Cell className={movement.kind === "gotPaidBack" ? "text-app-income" : ""} figure>
                                {money(movement.amount, currency, "always")}
                            </Cell>
                            <Cell figure>{money(Math.abs(movement.balance), currency)}</Cell>
                        </Table.Row>
                    ))}
                </DataTable>
            )}
        </Card>
    );
}

function DockRow({ children, label }: { children: ReactNode; label: ReactNode }) {
    // The intrinsic size is the content box: 9.5 less the 1px border-b.
    return (
        <div className="text-app-label flex min-h-9.5 items-center gap-3 border-b [contain-intrinsic-size:auto_--spacing(9.25)] [content-visibility:auto] last:border-0">
            <span className="text-muted-foreground min-w-0 truncate">{label}</span>
            <span className="ml-auto flex min-w-0 items-center gap-2 text-right">{children}</span>
        </div>
    );
}

function DockSection({ children, right, title }: { children: ReactNode; right?: ReactNode; title: ReactNode }) {
    return (
        <section className="mt-4">
            <div className="mb-1 flex items-baseline gap-2">
                <h3 className="text-app-caption font-semibold">{title}</h3>
                {right ? (
                    <span className="dash-figure text-muted-foreground text-app-caption ms-auto">{right}</span>
                ) : null}
            </div>
            {children}
        </section>
    );
}

function DockCaption({
    currency,
    left,
    line,
    schedule,
}: {
    currency: string;
    left: number;
    line: PlanLine | null;
    schedule: DebtSchedule | null;
}) {
    const { plan, v2 } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    if (line === null) {
        return null;
    }
    const amount = money(schedule?.monthly ?? left, currency);
    const day = date.day(line.targetDay);
    // One payment left reads like the list's "{{amount}} by {{date}}", not a monthly plan.
    const single = (line.pace?.monthsLeft ?? 0) <= 1 || (schedule?.rows.length ?? 0) <= 1;
    if (single) {
        return plan.by({ amount, date: day });
    }
    return schedule?.progress
        ? v2.leftOf({ amount, date: day, total: money(schedule.progress.start, currency) })
        : v2.leftUntil({ amount, date: day });
}

function DebtDockBody({ frame, item }: { frame: "dock" | "sheet"; item: DueRow }) {
    const { ledger } = useDashboard();
    const { actions, detail, kpi, pay, v2 } = useIntlayer("dashboard-debts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const { open } = useDebtFlows();
    const row = item.account;
    const line = liveLine(row);
    const { currency } = row.account;
    const left = Math.abs(row.amount);
    const owing = row.standing !== "owesYou";
    const { behind } = item;
    const schedule = debtSchedule(item, ledger.today);
    const next = schedule?.rows[0]?.amount ?? askOf(item);
    const progress = schedule?.progress ?? null;
    const addedMovement = row.facts.movements.find(
        (movement) => movement.kind === "borrowed" || movement.kind === "lent"
    );
    // The count covers every repayment, so "since" is the first of that set, not the day the balance settled.
    const repaidSince =
        row.facts.movements.findLast((movement) =>
            row.facts.side === "owesYou" ? movement.amount > 0 : movement.amount < 0
        )?.day ??
        row.facts.since ??
        row.lastDay;
    const lent = addedMovement?.kind === "lent";
    const accountName = (id: string | null) =>
        id === null
            ? detail.outside.value
            : (ledger.books.accounts.find((each) => each.localId === id)?.name ?? detail.outside.value);
    const fact = (
        <>
            {row.standing === "settled" ? null : (
                <>
                    <div className="mt-4 flex items-baseline gap-2">
                        <span className="app-rise-in dash-figure text-app-figure font-mono font-semibold tabular-nums">
                            {money(left, currency)}
                        </span>
                        <span className="text-app-caption text-muted-foreground line-clamp-2 min-w-0 tabular-nums">
                            <DockCaption currency={currency} left={left} line={line} schedule={schedule} />
                        </span>
                    </div>
                    {progress ? <MoneyBar className="mt-4 w-full" progress={progress} /> : null}
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                        {progress ? (
                            <span className="dash-figure text-muted-foreground text-app-caption">
                                {v2.paidMoney({
                                    paid: money(progress.paid, currency),
                                    start: money(progress.start, currency),
                                })}
                            </span>
                        ) : (
                            <span />
                        )}
                        {behind > 0 ? (
                            <span className="dash-figure text-app-warn text-app-caption font-medium">
                                {kpi.behind({ amount: money(behind, currency) })}
                            </span>
                        ) : null}
                    </div>
                    {line && schedule ? (
                        <DockSection right={v2.leftCount({ count: schedule.rows.length })} title={v2.columns.schedule}>
                            {schedule.rows.map((payment, index) => {
                                let label: ReactNode = null;
                                if (payment.day !== null) {
                                    label = <span className="dash-figure">{date.day(payment.day)}</span>;
                                } else if (!payment.catchUp) {
                                    label = <span className="text-app-warn font-medium">{v2.overdue}</span>;
                                }
                                return (
                                    <DockRow key={`${payment.day ?? ""}-${index}`} label={label}>
                                        {payment.catchUp ? <span>{v2.catchUp}</span> : null}
                                        <span
                                            className={`dash-figure ms-auto font-medium ${payment.catchUp ? "text-app-warn" : ""}`}
                                        >
                                            {money(payment.amount, currency)}
                                        </span>
                                        <span className="dash-figure text-muted-foreground">
                                            {money(Math.max(0, payment.balance), currency)}
                                        </span>
                                    </DockRow>
                                );
                            })}
                        </DockSection>
                    ) : null}
                </>
            )}
            {row.card ? null : (
                <div className="mt-4">
                    {row.facts.repaid.count === 0 ? null : (
                        <Link
                            className="text-app-label hover:bg-app-hover rounded-app-sm -mx-2 flex min-h-9.5 items-center gap-3 px-2"
                            params={{ accountId: row.account.id }}
                            to="/debts/$accountId"
                            viewTransition={viewTransition("push-left")}
                        >
                            <span className="text-muted-foreground min-w-0 truncate">
                                {v2.paidBackTimes({
                                    count: row.facts.repaid.count,
                                    date: date.day(repaidSince),
                                })}
                            </span>
                            <span className="dash-figure ms-auto">{money(row.facts.repaid.total, currency)}</span>
                            <Glyph icon={ArrowRight01Icon} className="text-muted-foreground" size={14} />
                        </Link>
                    )}
                    {addedMovement ? (
                        <Link
                            className="text-app-label hover:bg-app-hover rounded-app-sm -mx-2 flex min-h-9.5 items-center gap-3 px-2"
                            params={{ accountId: row.account.id }}
                            to="/debts/$accountId"
                            viewTransition={viewTransition("push-left")}
                        >
                            <span className="text-muted-foreground min-w-0 truncate">
                                {lent
                                    ? v2.lentOn({
                                          account: accountName(addedMovement.accountId),
                                          date: date.day(addedMovement.day),
                                      })
                                    : v2.borrowedOn({
                                          account: accountName(addedMovement.accountId),
                                          date: date.day(addedMovement.day),
                                      })}
                            </span>
                            <span className={`dash-figure ms-auto ${lent ? "" : "text-app-income"}`}>
                                {money(
                                    lent ? -Math.abs(addedMovement.amount) : Math.abs(addedMovement.amount),
                                    currency,
                                    "always"
                                )}
                            </span>
                            <Glyph icon={ArrowRight01Icon} className="text-muted-foreground" size={14} />
                        </Link>
                    ) : null}
                </div>
            )}
        </>
    );
    const buttons = row.card ? (
        <Button
            nativeButton={false}
            render={<Link params={{ accountId: row.account.id }} to="/accounts/$accountId" />}
            size="sm"
            variant="secondary"
        >
            {actions.open}
        </Button>
    ) : (
        <>
            <Button
                className="max-sm:flex-1 max-sm:justify-center"
                onClick={() =>
                    open({
                        accountId: row.account.id,
                        amount: owing ? next : undefined,
                        kind: settlesAtOnce(row) ? "settle" : "pay",
                    })
                }
                size="sm"
                variant="secondary"
            >
                {owing ? pay.submit({ amount: money(next, currency) }) : actions.gotPaidBack}
            </Button>
            <Button
                className="max-sm:flex-1 max-sm:justify-center"
                onClick={() => open({ kind: "new", personId: row.account.id, verb: owing ? "borrowed" : "lent" })}
                size="sm"
                variant="outline"
            >
                {owing ? actions.borrowMore : actions.lendMore}
            </Button>
        </>
    );
    const foot = row.standing === "settled" ? null : buttons;
    if (frame === "dock") {
        return (
            <>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-2">{fact}</div>
                {foot ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-2 border-t px-5 py-3">{foot}</div>
                ) : null}
            </>
        );
    }
    return (
        <>
            <Sheet.Body className="px-5 pt-4 pb-6">{fact}</Sheet.Body>
            {foot ? (
                <Sheet.Footer className="flex flex-wrap items-center gap-2 px-5 pt-3 pb-5 max-sm:flex-row">
                    {foot}
                </Sheet.Footer>
            ) : null}
        </>
    );
}

function DockHeader({ row }: { row: DebtRow }) {
    const { detail, kpi, plan, v2 } = useIntlayer("dashboard-debts");
    const line = liveLine(row);
    const date = useDateFormat();
    let side: string = kpi.youOwe.value;
    if (row.card) {
        side = v2.card.value;
    } else if (row.standing === "owesYou") {
        side = kpi.owesYou.value;
    }
    const caption =
        row.standing === "settled"
            ? plan.paidBack({ date: date.day(row.facts.since ?? row.lastDay) }).value
            : `${side}${line ? `, ${date.day(line.targetDay)}` : ""}`;
    return (
        <div className="flex items-center gap-2.5">
            <PersonTile row={row} />
            <span className="flex min-w-0 flex-col">
                <span className="text-app-title truncate font-semibold">{row.account.name}</span>
                <span className="text-muted-foreground text-app-caption truncate">
                    {row.standing === "settled" ? `${detail.settled.value}, ${caption}` : caption}
                </span>
            </span>
        </div>
    );
}

export function DebtDock({
    onClose,
    onStep,
    position,
    row,
    step,
}: {
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    position: string | null;
    row: DueRow | null;
    step?: 1 | -1;
}) {
    const wide = useWide();
    const docked = useDocked();
    const animate = useDockOpening(row?.account.account.id ?? null);
    const surface = useRef<HTMLElement>(null);
    useDockedKeys({ active: docked && row !== null, onClose, onStep, surface });
    // The sheet slides out after the row clears, so it keeps the row it was showing.
    const [shown, setShown] = useState(row);
    if (row && row !== shown) {
        setShown(row);
    }
    if (docked) {
        if (row === null) {
            return null;
        }
        return (
            <PanelAside animate={animate} slotRef={surface}>
                <PanelBar
                    docked
                    more={<DetailMenu row={row.account} />}
                    onClose={onClose}
                    onStep={onStep}
                    position={position ?? ""}
                    title={row.account.account.name}
                />
                <div className="px-5 pt-4">
                    <DockHeader row={row.account} />
                </div>
                <DebtDockBody frame="dock" item={row} />
            </PanelAside>
        );
    }
    return (
        <Sheet
            onOpenChange={(open) => (open ? undefined : onClose())}
            open={row !== null}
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
                            more={<DetailMenu row={shown.account} />}
                            onClose={onClose}
                            onStep={onStep}
                            position={position ?? ""}
                            title={shown.account.account.name}
                        />
                        <div
                            className={`px-5 pt-4 ${step ? "app-step-in" : ""}`}
                            data-step={step === -1 ? "prev" : "next"}
                        >
                            <DockHeader row={shown.account} />
                        </div>
                        <DebtDockBody frame="sheet" item={shown} />
                    </>
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

function NotFound() {
    const { back, detail, title } = useIntlayer("dashboard-debts");
    return (
        <main className="min-w-0 px-4 pb-5 sm:px-6">
            <PageBar title={title} />
            <SlotNotFound back="/debts" label={back} title={detail.notFound} />
        </main>
    );
}

function DetailPage({ accountId }: { accountId: string }) {
    const { accounts, row } = useDetail(accountId);
    if (!row) {
        return <NotFound />;
    }
    return (
        <main className="@container flex min-h-dvh min-w-0 flex-col px-4 pb-5 sm:px-6">
            <DetailBar row={row} />
            <Kpis row={row} />
            <ProgressCard row={row} />
            <Movements accounts={accounts} row={row} />
        </main>
    );
}

export function DebtDetail({ accountId }: { accountId: string }) {
    return (
        <DebtFlowsProvider>
            <DetailPage accountId={accountId} />
        </DebtFlowsProvider>
    );
}
