import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { Link, useLocation } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Tabs } from "panelui-web/tabs";
import { createContext, use, useState } from "react";
import type { ReactNode, Ref } from "react";
import { createPortal } from "react-dom";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { periodKeyIn, periodKindOf, shiftPeriodKey } from "@/lib/dashboard-series-period";
import type { Period, PeriodKind } from "@/lib/dashboard-series-period";
import { viewTransition } from "@/lib/motion";

import { useInsightsFormat } from "./format";

const TABS = [
    { id: "overview", to: "/insights" },
    { id: "cashFlow", to: "/insights/cash-flow" },
    { id: "breakdown", to: "/insights/breakdown" },
    { id: "year", to: "/insights/year" },
    { id: "reports", to: "/insights/reports" },
    { id: "recap", to: "/insights/recap" },
] as const;

const KINDS = ["week", "month", "year"] as const satisfies readonly PeriodKind[];

const SLOT = "flex min-w-0 items-center gap-2";

function BarFrame({ children, slotRef }: { children?: ReactNode; slotRef?: Ref<HTMLDivElement> }) {
    const { nav } = useIntlayer("dashboard");
    const { sections, tabs } = useIntlayer("dashboard-insights-bar");
    const pathname = useLocation({ select: (location) => location.pathname });
    const active = TABS.findLast(({ to }) => pathname === to || pathname.startsWith(`${to}/`))?.id ?? "overview";
    return (
        <header className="border-border -mx-4 border-b px-4 sm:-mx-6 sm:px-6">
            <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 py-2">
                <h1 className="text-app-figure mr-auto leading-8 font-semibold tracking-tight">{nav.insights}</h1>
                <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                    {slotRef ? <div className={SLOT} inert ref={slotRef} /> : null}
                    {children ? <div className={SLOT}>{children}</div> : null}
                </div>
            </div>
            <Tabs className="min-w-0" value={active} variant="underline">
                <Tabs.List
                    aria-label={sections.value}
                    className="h-11 [scrollbar-width:none] overflow-x-auto"
                    render={<nav />}
                >
                    {TABS.map(({ id, to }) => (
                        <Tabs.Trigger
                            key={id}
                            nativeButton={false}
                            render={
                                <Link
                                    search={(prev) => ({ accounts: prev.accounts, period: prev.period })}
                                    to={to}
                                    viewTransition={viewTransition("dissolve")}
                                />
                            }
                            value={id}
                        >
                            {tabs[id]}
                        </Tabs.Trigger>
                    ))}
                </Tabs.List>
            </Tabs>
        </header>
    );
}

const HeldSlot = createContext<HTMLElement | null | undefined>(undefined);

/** The page header every Insights tab shares: title, the six tabs and whatever that tab steers with. */
export function InsightsBar({ children }: { children?: ReactNode }) {
    const held = use(HeldSlot);
    if (held === undefined) {
        return <BarFrame>{children}</BarFrame>;
    }
    return held === null ? null : createPortal(children, held);
}

/**
 * Draws the bar above `children` and sends the controls of any bar inside them to it.
 * A pending screen wraps its skeleton in this, so the chrome stays readable while the body loads.
 */
export function HeldBar({ children }: { children: ReactNode }) {
    const [slot, setSlot] = useState<HTMLElement | null>(null);
    return (
        <>
            <BarFrame slotRef={setSlot} />
            <HeldSlot value={slot}>{children}</HeldSlot>
        </>
    );
}

/** Steps the span back and forward. It never reaches past the span holding today. */
export function PeriodStepper({ span }: { span: Period }) {
    const { ledger, setFilters } = useDashboard();
    const { next, previous } = useIntlayer("dashboard-insights-bar");
    const fmt = useInsightsFormat(ledger);
    const kind = periodKindOf(span.key) ?? "month";
    const current = periodKeyIn(kind, ledger.today, ledger);
    const earliest = ledger.rows.reduce((first, row) => (row.day < first ? row.day : first), ledger.today);
    const step = (steps: number) => setFilters({ period: shiftPeriodKey(span.key, steps) });
    return (
        <div className="mr-1 flex items-center gap-2">
            <Button
                aria-label={previous.value}
                disabled={span.from <= earliest}
                onClick={() => step(-1)}
                className="size-8"
                size="icon-sm"
                variant="outline"
            >
                <Glyph icon={ArrowLeft01Icon} size={16} />
            </Button>
            <span className="dash-figure text-app-label font-medium whitespace-nowrap">{fmt.spanName(span)}</span>
            <Button
                aria-label={next.value}
                disabled={span.key >= current}
                onClick={() => step(1)}
                className="size-8"
                size="icon-sm"
                variant="outline"
            >
                <Glyph icon={ArrowRight01Icon} size={16} />
            </Button>
        </div>
    );
}

/** Week, month or year. The new span is the one holding the last day of the old one that has happened. */
export function KindSwitch({ span }: { span: Period }) {
    const { ledger, setFilters } = useDashboard();
    const { kinds } = useIntlayer("dashboard-insights-bar");
    const anchor = span.to < ledger.today ? span.to : ledger.today;
    return (
        <Tabs
            onValueChange={(kind: PeriodKind) => setFilters({ period: periodKeyIn(kind, anchor, ledger) })}
            value={periodKindOf(span.key) ?? "month"}
            variant="segmented"
        >
            <Tabs.List aria-label={kinds.label.value}>
                {KINDS.map((kind) => (
                    <Tabs.Trigger key={kind} value={kind}>
                        {kinds[kind]}
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
        </Tabs>
    );
}

export function PeriodControls() {
    const { span } = useDashboard().filters;
    return (
        <>
            <KindSwitch span={span} />
            <PeriodStepper span={span} />
        </>
    );
}
