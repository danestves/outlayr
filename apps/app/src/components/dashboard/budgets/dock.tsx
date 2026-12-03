import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import PencilEdit01Icon from "@hugeicons/core-free-icons/PencilEdit01Icon";
import { Link } from "@tanstack/react-router";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import { Menu } from "panelui-web/menu";
import { Sheet } from "panelui-web/sheet";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { MUTED } from "@/components/dashboard/accounts/accounts-screen";
import { useLedgerDb } from "@/components/dashboard/accounts/flows";
import { useCategoryName, useDateFormat, useWholeMoney } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { useLedgerCommitter } from "@/components/dashboard/shell/ledger-committer";
import { MenuContent } from "@/components/ui/menu-content";
import { SheetContent } from "@/components/ui/sheet-content";
import { Switch } from "@/components/ui/switch";
import { editedBudget } from "@/lib/budget-writes";
import type { Period } from "@/lib/dashboard-series-period";
import { daysBetween } from "@/lib/ledger";
import { ledgerBooks } from "@/lib/ledger-db";
import { viewTransition } from "@/lib/motion";

import { Glyph } from "../accounts/glyph";
import { useWide } from "../insights/use-wide";
import { PanelAside } from "../panel-aside";
import { PanelBar, useDockOpening, useDockedKeys } from "../recurring/dock";
import { cadenceOf, useWindowNames } from "./budget-dialogs";
import { useBudgetFlows } from "./flow-context";
import { budgetDetail, headline, overallHistory } from "./model";
import type { BudgetDetail, BudgetLine, BudgetsOverview, OpenLine, Pace, Phase } from "./model";
import { BADGE, BudgetMenuItems, Dot, HistoryBars, PaceChart, useMoney } from "./parts";
import type { BudgetRow } from "./search";

const PACE_HEIGHT = 140;
/** The docked panel's content width: 390px less the panel body's horizontal padding. */
const PACE_FALLBACK = 350;
const HISTORY_HEIGHT = 96;
const RECENT_ROWS = 5;
const PERCENT = 100;

function Section({ children, right, title }: { children: ReactNode; right?: ReactNode; title: ReactNode }) {
    return (
        <section className="mt-5 border-t pt-4">
            <div className="mb-1.5 flex items-baseline gap-2">
                <h2 className="text-app-label font-semibold">{title}</h2>
                {right ? (
                    <span className="dash-figure text-muted-foreground text-app-caption ms-auto">{right}</span>
                ) : null}
            </div>
            {children}
        </section>
    );
}

function Fact({ children, label }: { children: ReactNode; label: ReactNode }) {
    return (
        <div className="text-app-label flex min-h-9.5 items-center gap-3 border-b last:border-0">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-app-label ms-auto flex min-w-0 items-center gap-2 text-right">{children}</span>
        </div>
    );
}

function Head({ color, name, note }: { color: string; name: string; note?: ReactNode }) {
    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <Dot color={color} size={9} />
            <div className="min-w-0">
                <b className="text-app-title block truncate font-semibold">{name}</b>
                {note === undefined ? null : (
                    <small className="text-muted-foreground text-app-caption block truncate">{note}</small>
                )}
            </div>
        </div>
    );
}

function OverBadge({ amount }: { amount: number }) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    return (
        <Badge className={BADGE} dot variant="destructive">
            {copy.pace.over({ amount: money(amount) })}
        </Badge>
    );
}

function LeftBadge({ amount }: { amount: number }) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    return (
        <Badge className={BADGE} dot variant="success">
            {copy.pace.left({ amount: money(amount) })}
        </Badge>
    );
}

function HeldBadge() {
    const copy = useIntlayer("dashboard-budgets");
    return (
        <Badge className={BADGE} dot variant="success">
            {copy.status.held}
        </Badge>
    );
}

function Verdict({ limit, phase, spent }: { limit: number; phase: Phase; spent: number }) {
    if (spent > limit) {
        return <OverBadge amount={spent - limit} />;
    }
    if (phase === "closed") {
        return <HeldBadge />;
    }
    return <LeftBadge amount={limit - spent} />;
}

function RunOut({ line }: { line: BudgetLine }) {
    const copy = useIntlayer("dashboard-budgets");
    const date = useDateFormat();
    const over = line.standing.spent > line.standing.effectiveLimit;
    if (line.pace.runOut === null || over) {
        return null;
    }
    return (
        <span className="text-app-warn text-app-caption">
            {copy.budgetLine.runsOut({ date: date.day(line.pace.runOut) })}
        </span>
    );
}

/** The line the removed PaceCard wrote under its chart, from the month's own pace. */
function usePaceSummary() {
    const copy = useIntlayer("dashboard-budgets").pace;
    const { ledger } = useDashboard();
    const { whole } = useWholeMoney(ledger.currency);
    const date = useDateFormat();
    return (phase: Phase, pace: Pace): ReactNode => {
        const { limit, spent } = pace;
        const over = spent > limit;
        const running = phase === "current" && pace.even !== null && !over;
        if (over && pace.runOut) {
            const facts = { count: pace.runOut.daysEarly, date: date.day(pace.runOut.day) };
            if (pace.runOut.daysEarly === 0) {
                return copy.ranOutLast(facts);
            }
            return pace.runOut.daysEarly === 1 ? copy.ranOutOne(facts) : copy.ranOut(facts);
        }
        if (running) {
            return pace.daysLeft === 1
                ? copy.forDayLeft({ amount: whole(limit - spent) })
                : copy.forDaysLeft({ amount: whole(limit - spent), count: pace.daysLeft });
        }
        return copy.held({ amount: whole(limit - spent) });
    };
}

function Recent({ fallback, rows }: { fallback: string; rows: BudgetDetail["rows"] }) {
    const copy = useIntlayer("dashboard-budgets");
    const { ledger } = useDashboard();
    const money = useMoney();
    const date = useDateFormat();
    return (
        <Section title={copy.panel.recent}>
            {rows.length === 0 ? (
                <p className="text-muted-foreground text-app-label py-2">{copy.detail.noSpending}</p>
            ) : (
                rows.slice(0, RECENT_ROWS).map((row) => {
                    const account = row.accountId ? ledger.accounts.get(row.accountId)?.name : undefined;
                    return (
                        <div className="flex items-center gap-2.5 border-b py-2 last:border-0" key={row.id}>
                            <div className="min-w-0 flex-1">
                                <b className="text-app-label block truncate font-medium">{row.note || fallback}</b>
                                <small className="text-muted-foreground text-app-caption block truncate">
                                    {account ? `${account} · ${date.day(row.day)}` : date.day(row.day)}
                                </small>
                            </div>
                            <span className="dash-figure text-app-label">{money(-row.amount)}</span>
                        </div>
                    );
                })
            )}
        </Section>
    );
}

function CarrySwitch({ line }: { line: BudgetLine }) {
    const copy = useIntlayer("dashboard-budgets");
    const { ledger } = useDashboard();
    const db = useLedgerDb();
    const committer = useLedgerCommitter();
    const carry = (rollover: boolean) => {
        const books = ledgerBooks(db);
        const fresh = (line.table === "budgets" ? books.budgets : books.mainBudget).find(
            (row) => row.localId === line.id
        );
        if (!fresh) {
            return;
        }
        const draft = { amount: null, name: fresh.name ?? "", rollover, startDay: null, type: fresh.type };
        void committer.commit([editedBudget({ ...ledger, books }, line.table, fresh, draft, Date.now())], {
            failed: copy.form.failed.value,
        });
    };
    return <Switch aria-label={copy.detail.carryOver.value} checked={line.budget.rollover} onCheckedChange={carry} />;
}

function Facts({ line, cadence }: { line: BudgetLine; cadence: ReturnType<typeof cadenceOf> }) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    return (
        <div className="mt-4">
            <Fact label={copy.detail.limit}>
                <span className="dash-figure">{money(line.standing.limit)}</span>
            </Fact>
            <Fact label={copy.panel.cadence}>{copy.budgetLine.cadence[cadence]}</Fact>
            <Fact label={copy.detail.carryOver}>
                <CarrySwitch line={line} />
            </Fact>
        </div>
    );
}

function PanelBody({
    children,
    frame,
    step,
}: {
    children: ReactNode;
    frame: "docked" | "sheet";
    step?: "next" | "prev";
}) {
    if (frame === "docked") {
        return (
            <div
                className={`min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-2 ${step ? "app-step-in" : ""}`}
                data-step={step}
            >
                {children}
            </div>
        );
    }
    return (
        <Sheet.Body className={`px-5 pt-4 pb-6 ${step ? "app-step-in" : ""}`} data-step={step}>
            {children}
        </Sheet.Body>
    );
}

const useSince = () => {
    const { ledger } = useDashboard();
    const date = useDateFormat();
    return (line: BudgetLine) => {
        const from =
            line.budget.startDate === null
                ? line.standing.from
                : new Date(line.budget.startDate + ledger.offsetAt(line.budget.startDate)).toISOString().slice(0, 10);
        return date.day(from);
    };
};

function LimitBody({
    detail,
    frame,
    line,
    name,
    step,
}: {
    detail: BudgetDetail;
    frame: "docked" | "sheet";
    line: BudgetLine;
    name: string;
    step?: "next" | "prev";
}) {
    const copy = useIntlayer("dashboard-budgets");
    const { ledger } = useDashboard();
    const money = useMoney();
    const names = useWindowNames();
    const since = useSince();
    const cadence = cadenceOf(line.budget.type);
    const limit = line.standing.effectiveLimit;
    const { spent } = line.standing;
    const bars = detail.history.map((window) => ({
        key: window.from,
        label: names.bar(window.from, cadence),
        spent: window.spent,
    }));
    const over = detail.history.filter((window) => window.limit !== null && window.spent > window.limit).length;
    const typical = detail.typical.amount === null ? null : copy.form.typical({ amount: money(detail.typical.amount) });
    return (
        <PanelBody frame={frame} step={step}>
            <Head
                color={line.color}
                name={name}
                note={copy.panel.limit({
                    amount: money(line.standing.limit),
                    date: since(line),
                    period: copy.kpi.cadence[cadence],
                })}
            />
            <p className="dash-figure text-app-figure mt-3 font-semibold">{money(spent)}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
                <Verdict limit={limit} phase={detail.phase} spent={spent} />
                {typical ? <span className="text-muted-foreground text-app-caption">{typical}</span> : null}
                <RunOut line={line} />
            </p>
            {detail.phase === "ahead" ? null : (
                <Section title={copy.pace.title}>
                    <PaceChart
                        currency={ledger.currency}
                        daily={detail.daily}
                        fallbackWidth={PACE_FALLBACK}
                        from={detail.window.from}
                        height={PACE_HEIGHT}
                        label={copy.pace.chart.value}
                        limit={limit}
                        total={daysBetween(detail.window.from, detail.window.to) + 1}
                    />
                </Section>
            )}
            <Section
                right={copy.detail.overCount({ count: over, total: detail.history.length })}
                title={copy.detail.last[cadence]}
            >
                <HistoryBars
                    animate
                    bars={bars}
                    color={line.color}
                    height={HISTORY_HEIGHT}
                    limit={limit}
                    selected={detail.selected}
                />
            </Section>
            <Facts cadence={cadence} line={line} />
            <Recent fallback={name} rows={detail.rows} />
        </PanelBody>
    );
}

function OverallBody({
    frame,
    line,
    model,
    name,
    period,
    step,
}: {
    frame: "docked" | "sheet";
    line: BudgetLine;
    model: BudgetsOverview;
    name: string;
    period: Period;
    step?: "next" | "prev";
}) {
    const copy = useIntlayer("dashboard-budgets");
    const { ledger } = useDashboard();
    const money = useMoney();
    const names = useWindowNames();
    const since = useSince();
    const summary = usePaceSummary();
    const history = useMemo(() => overallHistory(ledger, line.budget, period), [ledger, line.budget, period]);
    const cadence = cadenceOf(line.budget.type);
    const limit = line.standing.effectiveLimit;
    const { spent } = line.standing;
    const { pace } = model;
    const bars = history.map((window) => ({
        key: window.from,
        label: names.bar(window.from, cadence),
        spent: window.spent,
    }));
    const over = history.filter((window) => window.limit !== null && window.spent > window.limit).length;
    return (
        <PanelBody frame={frame} step={step}>
            <Head
                color={line.color}
                name={name}
                note={copy.panel.limit({
                    amount: money(line.standing.limit),
                    date: since(line),
                    period: copy.kpi.cadence[cadence],
                })}
            />
            <p className="dash-figure text-app-figure mt-3 font-semibold">{money(spent)}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
                <Verdict limit={limit} phase={model.phase} spent={spent} />
                <RunOut line={line} />
            </p>
            {pace === null ? null : (
                <Section title={copy.pace.title}>
                    <PaceChart
                        currency={ledger.currency}
                        daily={pace.daily}
                        fallbackWidth={PACE_FALLBACK}
                        from={period.from}
                        height={PACE_HEIGHT}
                        label={copy.pace.chart.value}
                        limit={limit}
                        total={period.days}
                    />
                    <p className="text-muted-foreground text-app-label mt-3">{summary(model.phase, pace)}</p>
                </Section>
            )}
            <Section
                right={copy.detail.overCount({ count: over, total: history.length })}
                title={copy.detail.last[cadence]}
            >
                <HistoryBars
                    animate
                    bars={bars}
                    color={line.color}
                    height={HISTORY_HEIGHT}
                    limit={limit}
                    selected={history.length - 1}
                />
            </Section>
            <Facts cadence={cadence} line={line} />
        </PanelBody>
    );
}

/** Every limit read together, the row the table shows while no overall limit exists. */
function AllBudgetsBody({
    frame,
    model,
    name,
    period,
    step,
}: {
    frame: "docked" | "sheet";
    model: BudgetsOverview;
    name: string;
    period: Period;
    step?: "next" | "prev";
}) {
    const copy = useIntlayer("dashboard-budgets");
    const { ledger } = useDashboard();
    const money = useMoney();
    const summary = usePaceSummary();
    const { limit, spent } = headline(model);
    const { pace } = model;
    return (
        <PanelBody frame={frame} step={step}>
            <Head color={MUTED} name={name} />
            <p className="dash-figure text-app-figure mt-3 font-semibold">{money(spent)}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
                <Verdict limit={limit} phase={model.phase} spent={spent} />
            </p>
            {pace === null ? null : (
                <Section title={copy.pace.title}>
                    <PaceChart
                        currency={ledger.currency}
                        daily={pace.daily}
                        fallbackWidth={PACE_FALLBACK}
                        from={period.from}
                        height={PACE_HEIGHT}
                        label={copy.pace.chart.value}
                        limit={limit}
                        total={period.days}
                    />
                    <p className="text-muted-foreground text-app-label mt-3">{summary(model.phase, pace)}</p>
                </Section>
            )}
        </PanelBody>
    );
}

function OpenBody({
    detail,
    frame,
    line,
    name,
    step,
}: {
    detail: BudgetDetail;
    frame: "docked" | "sheet";
    line: OpenLine;
    name: string;
    step?: "next" | "prev";
}) {
    const copy = useIntlayer("dashboard-budgets");
    const money = useMoney();
    const names = useWindowNames();
    const bars = detail.history.map((window) => ({
        key: window.from,
        label: names.bar(window.from, "month"),
        spent: window.spent,
    }));
    const typical = detail.typical.amount === null ? null : copy.form.typical({ amount: money(detail.typical.amount) });
    return (
        <PanelBody frame={frame} step={step}>
            <Head
                color={line.color}
                name={name}
                note={copy.shareOf({ percent: `${Math.round(line.share * PERCENT)}%` })}
            />
            <p className="dash-figure text-app-figure mt-3 font-semibold">{money(line.spent)}</p>
            {typical ? <p className="text-muted-foreground text-app-caption mt-1">{typical}</p> : null}
            <Section title={copy.detail.last.month}>
                <HistoryBars
                    animate
                    bars={bars}
                    color={line.color}
                    height={HISTORY_HEIGHT}
                    limit={null}
                    selected={detail.selected}
                />
            </Section>
            <Recent fallback={name} rows={detail.rows} />
        </PanelBody>
    );
}

function Foot({ categoryId, line }: { categoryId: string | null; line: BudgetLine | null }) {
    const copy = useIntlayer("dashboard-budgets");
    const { open } = useBudgetFlows();
    return (
        <div className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
            <Button
                onClick={() => (line ? open({ budgetId: line.id, kind: "edit" }) : open({ categoryId, kind: "new" }))}
                size="sm"
                variant="outline"
            >
                <Glyph icon={line ? PencilEdit01Icon : Add01Icon} className="text-muted-foreground" size={15} />
                {line ? copy.detail.edit : copy.addLimit}
            </Button>
            <span className="ms-auto flex items-center gap-2">
                {categoryId === null ? null : (
                    <Button
                        nativeButton={false}
                        render={
                            <Link
                                params={{ categoryId }}
                                search={(prev) => prev}
                                to="/budgets/$categoryId"
                                viewTransition={viewTransition("push-left")}
                            />
                        }
                        size="sm"
                        variant="outline"
                    >
                        <Glyph icon={ArrowUpRight01Icon} className="text-muted-foreground" size={15} />
                        {copy.panel.allEntries}
                    </Button>
                )}
                {line ? (
                    <Button
                        aria-label={copy.menu.delete.value}
                        className="text-destructive hover:text-destructive"
                        onClick={() => open({ budgetId: line.id, kind: "delete" })}
                        size="icon-sm"
                        variant="ghost"
                    >
                        <Glyph icon={Delete02Icon} size={15} />
                    </Button>
                ) : null}
            </span>
        </div>
    );
}

function AllFoot() {
    const copy = useIntlayer("dashboard-budgets");
    const { open } = useBudgetFlows();
    return (
        <div className="flex items-center border-t px-5 py-3">
            <Button onClick={() => open({ kind: "overall" })} size="sm" variant="outline">
                <Glyph icon={Add01Icon} className="text-muted-foreground" size={15} />
                {copy.menu.overall}
            </Button>
        </div>
    );
}

function PanelMenu({ line, name }: { line: BudgetLine; name: string }) {
    const { menu } = useIntlayer("dashboard-budgets");
    return (
        <Menu>
            <Menu.Trigger
                aria-label={menu.more({ name }).value}
                render={<Button className="text-muted-foreground" size="icon-sm" variant="ghost" />}
            >
                <Glyph icon={MoreVerticalIcon} size={17} />
            </Menu.Trigger>
            <MenuContent align="end" alignOffset={-4} className="w-60" sideOffset={4}>
                <BudgetMenuItems line={line} />
            </MenuContent>
        </Menu>
    );
}

function usePanelDetail(row: BudgetRow | null, period: Period) {
    const { ledger } = useDashboard();
    return useMemo(() => {
        if (row === null) {
            return null;
        }
        if (row.kind === "all") {
            return null;
        }
        if (row.kind === "open") {
            return budgetDetail(ledger, row.line.categoryId, period);
        }
        return row.line.categoryId === null ? null : budgetDetail(ledger, row.line.categoryId, period);
    }, [ledger, period, row]);
}

export function BudgetPanel({
    docked,
    model,
    onClose,
    onStep,
    period,
    position,
    row,
    step,
}: {
    docked: boolean;
    model: BudgetsOverview;
    onClose: () => void;
    onStep: ((by: 1 | -1) => void) | null;
    period: Period;
    position: ReactNode;
    row: BudgetRow | null;
    step?: "next" | "prev";
}) {
    const copy = useIntlayer("dashboard-budgets");
    const categoryName = useCategoryName();
    const wide = useWide();
    const animate = useDockOpening(row?.id ?? null);
    const surface = useRef<HTMLElement>(null);
    useDockedKeys({ active: docked && row !== null, onClose, onStep, surface });
    // The sheet slides out after the row clears, and it should carry the row with it.
    const [shown, setShown] = useState(row);
    if (row !== null && row !== shown) {
        setShown(row);
    }
    const detail = usePanelDetail(shown, period);
    if (shown === null) {
        return null;
    }
    let name: string;
    if (shown.kind === "all") {
        name = copy.allBudgets.value;
    } else if (shown.kind === "limit") {
        name =
            shown.line.customName ??
            (shown.line.categoryId === null
                ? copy.allSpending.value
                : categoryName({ id: shown.line.categoryId, name: shown.line.categoryName }));
    } else {
        name = categoryName({ id: shown.line.categoryId, name: shown.line.name });
    }
    const line = shown.kind === "limit" ? shown.line : null;
    let body: ReactNode = null;
    if (shown.kind === "open") {
        body =
            detail === null ? null : (
                <OpenBody
                    detail={detail}
                    frame={docked ? "docked" : "sheet"}
                    key={shown.id}
                    line={shown.line}
                    name={name}
                    step={step}
                />
            );
    } else if (shown.kind === "all") {
        body = (
            <AllBudgetsBody
                frame={docked ? "docked" : "sheet"}
                key={shown.id}
                model={model}
                name={name}
                period={period}
                step={step}
            />
        );
    } else if (shown.line.categoryId === null) {
        body = (
            <OverallBody
                frame={docked ? "docked" : "sheet"}
                key={shown.id}
                line={shown.line}
                model={model}
                name={name}
                period={period}
                step={step}
            />
        );
    } else {
        body =
            detail === null ? null : (
                <LimitBody
                    detail={detail}
                    frame={docked ? "docked" : "sheet"}
                    key={shown.id}
                    line={shown.line}
                    name={name}
                    step={step}
                />
            );
    }
    const foot = shown.kind === "all" ? <AllFoot /> : <Foot categoryId={shown.line.categoryId} line={line} />;
    const more = line ? <PanelMenu line={line} name={name} /> : null;
    if (docked) {
        if (row === null) {
            return null;
        }
        return (
            <PanelAside animate={animate} slotRef={surface}>
                <PanelBar docked more={more} onClose={onClose} onStep={onStep} position={position} title={name} />
                {body}
                {foot}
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
                <PanelBar
                    docked={false}
                    more={more}
                    onClose={onClose}
                    onStep={onStep}
                    position={position}
                    title={name}
                />
                {body}
                {foot}
            </SheetContent>
        </Sheet>
    );
}
