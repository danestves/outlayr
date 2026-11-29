import Archive02Icon from "@hugeicons/core-free-icons/Archive02Icon";
import ArrowDataTransferHorizontalIcon from "@hugeicons/core-free-icons/ArrowDataTransferHorizontalIcon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import BalanceScaleIcon from "@hugeicons/core-free-icons/BalanceScaleIcon";
import { entryLook } from "@outlayr/money/ledger-log";
import { isoDay } from "@outlayr/money/ledger-zone";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDateFormat, useWholeMoney } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { AccountTile, LookTile, MerchantTile } from "@/components/ledger/tiles";
import { addDays, daysBetween } from "@/lib/ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";
import { photoSrc } from "@/lib/photo-src";

import { RollingMoney } from "../transactions/rolling-money";
import { ICON_TILE } from "./accounts-ui";
import { useAccountFlows } from "./flows";
import { Glyph } from "./glyph";
import { accountEntries, accountSeries, isCard, openCycle, plansOn, rangeDays, statementOf } from "./model";
import type { AccountRow, WorthRange } from "./model";
import { Meter, RowMenu, Segments, Trend } from "./parts";
import { WorthChart } from "./worth-chart";

type DockRange = "30d" | "90d" | "1y";

const DOCK_CHART = 778 / 232;
const RECENT_ROWS = 5;
// Keeps the close caption clear of the opened and due captions at either end of the bar.
const CAPTION_MIN = 0.3;
const CAPTION_MAX = 0.7;

const RANGES: Record<DockRange, WorthRange> = {
    "30d": "month",
    "90d": "quarter",
    "1y": "year",
};

function StepButtons({ index, onStep, total }: { index: number; onStep: (by: 1 | -1) => void; total: number }) {
    const { dock } = useIntlayer("dashboard-accounts");
    return (
        <>
            <Button
                aria-label={dock.previous.value}
                disabled={index <= 0}
                onClick={() => onStep(-1)}
                size="icon-sm"
                variant="ghost"
            >
                <Glyph icon={ArrowUp01Icon} size={18} />
            </Button>
            <Button
                aria-label={dock.nextStep.value}
                disabled={index >= total - 1}
                onClick={() => onStep(1)}
                size="icon-sm"
                variant="ghost"
            >
                <Glyph icon={ArrowDown01Icon} size={18} />
            </Button>
        </>
    );
}

function EntryTile({ entry, imageUrl }: { entry: ReturnType<typeof accountEntries>[number]; imageUrl?: string }) {
    const { ledger } = useDashboard();
    if (entry.kind !== "entry") {
        return (
            <span className={ICON_TILE}>
                <Glyph icon={entry.adjustment ? BalanceScaleIcon : ArrowDataTransferHorizontalIcon} size={14} />
            </span>
        );
    }
    const source = ledger.books.transactions.find((row) => row.localId === entry.rowId);
    const category = ledger.books.categories.find((row) => row.localId === source?.categoryId);
    const look = source ? entryLook(source, category) : null;
    if (imageUrl || !(look?.icon || look?.emoji)) {
        return <MerchantTile imageUrl={imageUrl} name={entry.title || "?"} size="lg" />;
    }
    return <LookTile look={look} plain size="lg" />;
}

function EntryRows({ currency, rows }: { currency: string; rows: ReturnType<typeof accountEntries> }) {
    const { ledger } = useDashboard();
    const { detail, list } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    return rows.map((entry) => {
        const found = entry.categoryId ? ledger.categories.get(entry.categoryId) : undefined;
        const otherName = entry.other ? (ledger.accounts.get(entry.other)?.name ?? "") : "";
        let title: ReactNode = entry.title;
        let chip: ReactNode = null;
        if (entry.adjustment) {
            title = detail.adjustmentRow;
            chip = detail.adjustmentChip;
        } else if (entry.kind === "outbound") {
            title = list.transferTo({ name: otherName });
        } else if (entry.kind === "inbound") {
            title = entry.other ? detail.fromName({ name: otherName }) : detail.transfer;
        }
        if (entry.kind !== "entry" && !entry.adjustment) {
            chip = detail.transfer;
        }
        return (
            <div className="flex items-center gap-2.5 border-b py-2.5 last:border-0" key={entry.id}>
                <EntryTile entry={entry} imageUrl={photoSrc(entry.imageKey)} />
                <div className="min-w-0 flex-1">
                    <b className="text-app-label block truncate font-medium">{title}</b>
                    <small className="text-muted-foreground text-app-caption block truncate">
                        {found ? (
                            <>
                                <i
                                    className="me-1 inline-block size-1.5 rounded-full align-middle"
                                    style={{ background: found.color }}
                                />
                                {found.name} · {date.day(entry.day)}
                            </>
                        ) : (
                            <>
                                {chip}
                                {chip ? " · " : null}
                                {date.day(entry.day)}
                            </>
                        )}
                    </small>
                </div>
                <span
                    className={`font-mono text-sm whitespace-nowrap tabular-nums ${entry.value > 0 ? "text-app-income" : ""}`}
                >
                    {money(entry.value, currency, "always")}
                </span>
            </div>
        );
    });
}

function CycleBar({ account, today }: { account: AccountRow; today: string }) {
    const { detail, dock } = useIntlayer("dashboard-accounts");
    const date = useDateFormat();
    if (account.statementDay === null || account.paymentDay === null) {
        return null;
    }
    const cycle = openCycle(account.statementDay, account.paymentDay, today);
    const todayAt = cycle.closeAt * cycle.progress;
    return (
        <div className="mt-4">
            <div className="text-app-caption text-muted-foreground relative mb-1 h-9">
                <span
                    className="absolute top-0 -translate-x-1/2 text-center whitespace-nowrap"
                    style={{ left: `${todayAt * 100}%` }}
                >
                    {detail.today}
                    <br />
                    {date.day(today)}
                </span>
            </div>
            <div className="app-segment-in relative h-1.5">
                <div
                    className="bg-foreground/60 absolute inset-y-0 start-0 rounded-full"
                    style={{ width: `${cycle.closeAt * 100}%` }}
                />
                <div
                    className="text-muted-foreground absolute inset-y-0 end-0 rounded-full opacity-70"
                    style={{
                        backgroundImage: "repeating-linear-gradient(135deg, currentColor 0 2px, transparent 2px 5px)",
                        width: `${(1 - cycle.closeAt) * 100}%`,
                    }}
                />
                <span
                    className="bg-card border-foreground absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                    style={{ left: `${todayAt * 100}%` }}
                />
            </div>
            <div className="text-app-caption text-muted-foreground relative mt-2 h-9">
                <span className="absolute start-0 top-0 whitespace-nowrap">
                    {dock.opened}
                    <br />
                    {date.day(cycle.closedOn)}
                </span>
                <span
                    className="absolute top-0 -translate-x-1/2 text-center whitespace-nowrap"
                    style={{ left: `${Math.min(CAPTION_MAX, Math.max(CAPTION_MIN, cycle.closeAt)) * 100}%` }}
                >
                    {dock.closes}
                    <br />
                    {date.day(cycle.closesOn)}
                </span>
                <span className="absolute end-0 top-0 text-end whitespace-nowrap">
                    {dock.due}
                    <br />
                    {date.day(cycle.dueOn)}
                </span>
            </div>
        </div>
    );
}

function Installments({ account }: { account: AccountRow }) {
    const { ledger } = useDashboard();
    const { dock, list } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const date = useDateFormat();
    const plans = plansOn(ledger, account.id).filter((plan) => plan.left > 0);
    if (plans.length === 0) {
        return null;
    }
    return (
        <section className="mt-5 border-t pt-4">
            <header className="flex items-baseline gap-2">
                <h2 className="text-app-label font-semibold">{list.installments}</h2>
                <span className="text-app-label text-muted-foreground ms-auto font-mono tabular-nums">
                    {dock.plans({ count: String(plans.length) })}
                </span>
            </header>
            <div className="mt-3 flex flex-col gap-4">
                {plans.map((plan) => {
                    const next = plan.rows.find((row) => row.remaining > 0);
                    return (
                        <div key={plan.id}>
                            <div className="text-app-label flex items-baseline gap-2">
                                <span className="min-w-0 truncate font-medium">{plan.name || list.planFallback}</span>
                                <span className="text-muted-foreground ms-auto font-mono text-xs tabular-nums">
                                    {plan.count} × {money(plan.each, plan.currency)}
                                </span>
                            </div>
                            <div className="mt-2 flex gap-1">
                                {Array.from({ length: plan.count }, (_, index) => (
                                    <i
                                        className={`app-segment-in h-1 flex-1 rounded-full ${
                                            index < plan.paidCount ? "bg-foreground/70" : "bg-muted"
                                        }`}
                                        key={index}
                                        style={{ animationDelay: `${index * 26}ms` }}
                                    />
                                ))}
                            </div>
                            <div className="text-app-caption text-muted-foreground mt-2 flex items-baseline font-mono tabular-nums">
                                <span>{dock.paidOf({ count: plan.count, paid: plan.paidCount })}</span>
                                {next ? (
                                    <span className="ms-auto">
                                        {dock.next({
                                            amount: money(plan.left, plan.currency),
                                            date: date.day(next.day),
                                        })}
                                    </span>
                                ) : null}
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

export function AccountDock({
    change,
    index,
    onStep,
    row,
    rows,
    step,
}: {
    change: number;
    index: number;
    onStep: (by: 1 | -1) => void;
    row: AccountRow;
    rows: readonly AccountRow[];
    step?: "next" | "prev";
}) {
    const { ledger } = useDashboard();
    const { card, check, columns, detail, dock, flows } = useIntlayer("dashboard-accounts");
    const { money } = useDisplayFormat();
    const { whole } = useWholeMoney(row.currency);
    const date = useDateFormat();
    const { open } = useAccountFlows();
    const [range, setRange] = useState<DockRange>("30d");
    const cardAccount = isCard(row);
    const checkedDay = row.checkedAt === null ? null : isoDay(row.checkedAt, ledger.offsetAt(row.checkedAt));
    const checkedLabel = checkedDay === null ? null : dock.checked({ date: date.day(checkedDay) });
    const statement = useMemo(
        () => (row.statementDay === null || row.paymentDay === null ? null : statementOf(ledger, row)),
        [ledger, row]
    );
    const chart = useMemo(() => {
        if (cardAccount) {
            return { data: [], marked: -1 };
        }
        const span = rangeDays(ledger, RANGES[range]);
        const [first = ledger.today] = span;
        const [opening, ...closes] = accountSeries(ledger, row.id, [addDays(first, -1), ...span]);
        const owes = row.kind !== "asset";
        const data = [...(opening ? [{ ...opening, day: first }] : []), ...closes].map((point) => ({
            ...point,
            value: owes ? -point.value : point.value,
        }));
        // Samples are weekly or monthly on longer ranges, so the check lands on the first close that includes it.
        const lead = opening ? 1 : 0;
        const marked =
            checkedDay === null || checkedDay < first
                ? -1
                : data.findIndex((point, at) => at >= lead && point.day >= checkedDay);
        return { data, marked };
    }, [cardAccount, checkedDay, ledger, range, row.id, row.kind]);
    const recent = useMemo(
        () => (cardAccount ? [] : accountEntries(ledger, row.id, row.openedDay, ledger.today)),
        [cardAccount, ledger, row.id, row.openedDay]
    );
    const thisCycle = useMemo(() => {
        if (!statement) {
            return [];
        }
        return accountEntries(ledger, row.id, addDays(statement.cycle.closedOn, 1), ledger.today);
    }, [ledger, row.id, statement]);
    const kindOf = () => {
        if (cardAccount) {
            return detail.card;
        }
        return row.look.icon === "Wallet01" ? flows.cash : flows.bank;
    };
    const kind = kindOf();
    const limit = row.creditLimit ?? 0;
    const available = Math.max(0, limit + row.balance);
    const ratio = limit > 0 ? Math.max(0, -row.balance / limit) : 0;
    const used = Math.min(1, ratio);
    const checkedLine = checkedDay === null ? check.never : dock.matched({ date: date.day(checkedDay) });
    const cycle =
        row.statementDay === null || row.paymentDay === null
            ? null
            : openCycle(row.statementDay, row.paymentDay, ledger.today);
    let dueLabel: ReactNode = null;
    if (statement?.overdue) {
        dueLabel = detail.overdueSince({ date: date.day(statement.cycle.dueOn) });
    } else if (statement && cycle) {
        // An unpaid closed statement is what Pay card settles, so its deadline comes first.
        const owing = statement.due !== null && statement.due > 0;
        const days = daysBetween(ledger.today, owing ? statement.cycle.dueOn : cycle.dueOn);
        dueLabel = days > 0 ? dock.dueIn({ count: days }) : dock.dueNow;
    }
    return (
        <aside className="bg-card border-border rounded-app-xl sticky top-4 flex h-[calc(100dvh-2rem)] w-[392px] shrink-0 flex-col self-start overflow-hidden border max-xl:hidden">
            <div className="border-border flex h-12 shrink-0 items-center gap-1 border-b px-4">
                <span className="text-muted-foreground text-app-caption min-w-0 truncate font-mono tabular-nums">
                    {dock.position({ at: String(index + 1), total: String(rows.length) })}
                </span>
                <span className="ms-auto flex items-center gap-1">
                    <StepButtons index={index} onStep={onStep} total={rows.length} />
                    <RowMenu row={row} />
                </span>
            </div>
            <div
                className={`min-h-0 flex-1 [scrollbar-width:none] overflow-y-auto px-4 pt-4 pb-4 [&::-webkit-scrollbar]:hidden ${
                    step ? "app-step-in" : ""
                }`}
                data-motion={step ? undefined : "dissolve"}
                data-step={step}
                key={row.id}
            >
                <div className="flex min-w-0 items-center gap-3">
                    <AccountTile account={row.look} size="logo" />
                    <div className="min-w-0">
                        <b className="text-app-title block truncate font-semibold">{row.name}</b>
                        <small className="text-muted-foreground text-app-caption block truncate">
                            {kind} · {row.currency}
                        </small>
                    </div>
                </div>
                <div className="text-app-figure mt-4 font-mono font-semibold tracking-tight tabular-nums">
                    <span className="relative">
                        <RollingMoney currency={row.currency} value={row.balance} />
                    </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                    <Trend value={change}>{money(change, row.currency, "always")}</Trend>
                    <span className="text-muted-foreground text-app-caption">{dock.in30}</span>
                </div>
                {cardAccount ? (
                    <>
                        <section className="mt-5 border-t pt-4">
                            <header className="flex items-baseline gap-2">
                                <h2 className="text-app-label font-semibold">{dock.used}</h2>
                                <span className="text-muted-foreground text-app-caption ms-auto font-mono tabular-nums">
                                    {limit > 0 ? dock.limit({ amount: whole(limit) }) : card.noLimit}
                                </span>
                            </header>
                            {limit > 0 ? <Meter className="app-segment-in mt-2" max={1} value={used} /> : null}
                            {limit > 0 ? (
                                <div className="text-app-caption text-muted-foreground mt-2 flex items-baseline font-mono tabular-nums">
                                    <span>
                                        {dock.usedLine({
                                            percent: String(Math.round(ratio * 100)),
                                            used: money(Math.max(0, -row.balance), row.currency),
                                        })}
                                    </span>
                                    <span className="ms-auto">
                                        {card.available({ amount: money(available, row.currency) })}
                                    </span>
                                </div>
                            ) : null}
                        </section>
                        {statement ? (
                            <section className="mt-5 border-t pt-4">
                                <header className="flex items-baseline gap-2">
                                    <h2 className="text-app-label font-semibold">{detail.statement}</h2>
                                    <span className="text-muted-foreground text-app-caption ms-auto">{dueLabel}</span>
                                </header>
                                <CycleBar account={row} today={ledger.today} />
                                <div className="text-app-caption text-muted-foreground mt-2 flex items-baseline font-mono tabular-nums">
                                    <span>{dock.soFar({ amount: money(statement.since, row.currency) })}</span>
                                </div>
                            </section>
                        ) : null}
                        <Installments account={row} />
                        {statement ? (
                            <section className="mt-5 border-t pt-4">
                                <header className="flex items-baseline gap-2">
                                    <h2 className="text-app-label font-semibold">{dock.thisCycle}</h2>
                                    <span className="text-app-label text-muted-foreground ms-auto font-mono tabular-nums">
                                        {dock.position({
                                            at: String(Math.min(thisCycle.length, RECENT_ROWS)),
                                            total: String(thisCycle.length),
                                        })}
                                    </span>
                                </header>
                                <div className="mt-1">
                                    {thisCycle.length === 0 ? (
                                        <p className="text-muted-foreground text-app-label py-2">{dock.none}</p>
                                    ) : (
                                        <EntryRows currency={row.currency} rows={thisCycle.slice(0, RECENT_ROWS)} />
                                    )}
                                </div>
                            </section>
                        ) : null}
                    </>
                ) : (
                    <>
                        <div className="mt-5 flex justify-end">
                            <Segments
                                onPick={setRange}
                                options={[
                                    { label: dock.range30, value: "30d" },
                                    { label: dock.range90, value: "90d" },
                                    { label: dock.range1y, value: "1y" },
                                ]}
                                value={range}
                            />
                        </div>
                        <div className="app-chart-in mt-2" key={range}>
                            <WorthChart
                                aspectRatio={DOCK_CHART}
                                checked={checkedLabel === null ? null : { index: chart.marked, label: checkedLabel }}
                                currency={row.currency}
                                data={chart.data}
                                label={row.name}
                                range={RANGES[range]}
                            />
                        </div>
                        <section className="mt-5 border-t pt-4">
                            <header className="flex items-baseline gap-2">
                                <h2 className="text-app-label font-semibold">{dock.recent}</h2>
                                <span className="text-app-label text-muted-foreground ms-auto font-mono tabular-nums">
                                    {dock.position({
                                        at: String(Math.min(recent.length, RECENT_ROWS)),
                                        total: String(recent.length),
                                    })}
                                </span>
                            </header>
                            <div className="mt-1">
                                {recent.length === 0 ? (
                                    <p className="text-muted-foreground text-app-label py-2">{dock.none}</p>
                                ) : (
                                    <EntryRows currency={row.currency} rows={recent.slice(0, RECENT_ROWS)} />
                                )}
                            </div>
                        </section>
                        <section className="mt-5 border-t pt-4">
                            <header className="flex items-baseline gap-2">
                                <h2 className="text-app-label font-semibold">{dock.balanceCheck}</h2>
                                <span className="text-muted-foreground text-app-caption ms-auto">{checkedLine}</span>
                            </header>
                            <div className="mt-3 flex items-center gap-3">
                                <span className="text-muted-foreground text-app-label">{columns.balance}</span>
                                <span className="ms-auto font-mono text-sm font-medium tabular-nums">
                                    <RollingMoney currency={row.currency} value={row.balance} />
                                </span>
                                <Button
                                    onClick={() => open({ accountId: row.id, kind: "check" })}
                                    size="sm"
                                    variant="outline"
                                >
                                    {dock.checkNow}
                                </Button>
                            </div>
                        </section>
                    </>
                )}
            </div>
            <div className="border-border flex shrink-0 items-center gap-2 border-t p-3">
                <Button onClick={() => open({ accountId: row.id, kind: "archive" })} size="sm" variant="ghost">
                    <Glyph icon={Archive02Icon} size={16} />
                    {flows.archive}
                </Button>
                <span className="ms-auto flex items-center gap-2">
                    {cardAccount ? (
                        <Button
                            onClick={() => open({ accountId: row.id, kind: "transfer" })}
                            size="sm"
                            variant="outline"
                        >
                            <Glyph icon={ArrowDataTransferHorizontalIcon} size={16} />
                            {detail.payCard}
                        </Button>
                    ) : null}
                    <Button
                        nativeButton={false}
                        render={
                            <Link
                                params={{ accountId: row.id }}
                                to="/accounts/$accountId"
                                viewTransition={viewTransition("push-left")}
                            />
                        }
                        size="sm"
                        variant="outline"
                    >
                        <Glyph icon={ArrowUpRight01Icon} size={16} />
                        {dock.openPage}
                    </Button>
                </span>
            </div>
        </aside>
    );
}
