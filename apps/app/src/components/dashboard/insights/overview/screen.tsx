import { useEventListener } from "@outlayr/shared/lifecycle";
import { useContext, useMemo, useState } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { RollingMoney } from "@/components/dashboard/transactions/rolling-money";
import { categoryBudgets, kpis } from "@/lib/dashboard-series";
import type { CategoryBudget } from "@/lib/dashboard-series";
import { categorySpend } from "@/lib/dashboard-series-insights";
import { rowsBetween } from "@/lib/dashboard-series-ledger";
import type { Ledger } from "@/lib/dashboard-series-ledger";
import { periodKindOf, periodOf, shiftPeriodKey } from "@/lib/dashboard-series-period";
import { daysBetween } from "@/lib/ledger";
import { LedgerSettingsContext } from "@/lib/ledger-settings";

import { usualSpend } from "../answers";
import { InsightsBar, PeriodControls } from "../bar";
import { useInsightsFormat } from "../format";
import { Change, Flat, KpiStrip, Note } from "../parts";
import type { Figure } from "../parts";
import { useInsightsDocked } from "../use-wide";
import { WhereAndLimits } from "./below";
import { findingsOf } from "./findings";
import { paceOf, subscriptionsOf } from "./model";
import { FindingPanel } from "./panel";
import { FindingsList, visibleFindings } from "./rows";
import type { FindingFilter } from "./rows";
import { SampleOverview } from "./sample";

const PERCENT = 100;

function useOverviewModel() {
    const { filters, ledger, overview } = useDashboard();
    const { incomeTracking } = useContext(LedgerSettingsContext);
    const { accounts, span } = filters;
    return useMemo(() => {
        const scope = { accounts };
        const kind = periodKindOf(span.key) ?? "month";
        const pace = paceOf(ledger, span, scope);
        const usual = usualSpend(ledger, span, scope);
        const budgets =
            accounts.length === 0 && kind === "month"
                ? categoryBudgets(ledger, span)
                : new Map<string, CategoryBudget>();
        const subscriptions = subscriptionsOf(ledger, overview.upcoming);
        const report = findingsOf({
            budgets,
            incomeTracking,
            ledger,
            pace,
            period: span,
            scope,
            subscriptions,
            usual,
        });
        return {
            budgets,
            closed: span.to < ledger.today,
            days: daysBetween(span.from, pace.through) + 1,
            entries: rowsBetween(ledger, scope, span.from, pace.through, false).length,
            figures: kpis(ledger, span, scope),
            first: ledger.rows.reduce((day, row) => (row.day < day ? row.day : day), ledger.today),
            kind,
            pace,
            prior: periodOf(shiftPeriodKey(span.key, -1), ledger.firstDayOfMonth),
            report,
            spend: categorySpend(ledger, span, scope),
            subscriptions,
            usual,
        };
    }, [accounts, incomeTracking, ledger, overview.upcoming, span]);
}

type OverviewModel = ReturnType<typeof useOverviewModel>;

function useFigures(model: OverviewModel, ledger: Ledger): Figure[] {
    const { kpi } = useIntlayer("dashboard-insights-overview");
    const { incomeTracking } = useContext(LedgerSettingsContext);
    const fmt = useInsightsFormat(ledger);
    const { days, entries, figures, first, kind, prior } = model;
    const versus = <Note>{kpi.versus({ period: fmt.spanShort(prior) })}</Note>;
    const opening = first > prior.to ? <Note>{kpi.first[kind]}</Note> : null;
    const against = (delta: number | null, goodDirection: "down" | "up") =>
        delta === null ? (
            opening
        ) : (
            <>
                <Change delta={delta} goodDirection={goodDirection} />
                {versus}
            </>
        );
    const amount = (value: number) => <RollingMoney currency={ledger.currency} value={value} />;
    const spent = {
        foot: against(figures.spent.delta, "down"),
        label: kpi.spent,
        value: amount(figures.spent.value),
    };
    const byDay = {
        foot: <Note>{entries === 1 ? kpi.entry : kpi.entries({ count: String(entries) })}</Note>,
        label: kpi.byDay,
        value: amount(figures.spent.value / days),
    };
    if (!incomeTracking) {
        return [spent, byDay];
    }
    return [
        spent,
        { foot: against(figures.income.delta, "up"), label: kpi.income, value: amount(figures.income.value) },
        {
            foot:
                figures.kept.share === null ? null : (
                    <>
                        <Flat>{`${Math.round(figures.kept.share * PERCENT)}%`}</Flat>
                        <Note>{kpi.ofIncome}</Note>
                    </>
                ),
            label: kpi.kept,
            value: amount(figures.kept.value),
        },
        byDay,
    ];
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

function useFindingKeys(active: boolean, onClose: () => void, onStep: (by: 1 | -1) => void) {
    useEventListener(
        (listener) => {
            document.addEventListener("keydown", listener);
            return () => document.removeEventListener("keydown", listener);
        },
        (event: KeyboardEvent) => {
            if (
                !active ||
                event.defaultPrevented ||
                event.isComposing ||
                event.metaKey ||
                event.ctrlKey ||
                event.altKey
            ) {
                return;
            }
            if (
                event.target instanceof Element &&
                event.target.closest("input, textarea, select, [contenteditable=true]")
            ) {
                return;
            }
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            } else if (event.key === "j" || event.key === "k") {
                event.preventDefault();
                onStep(event.key === "j" ? 1 : -1);
            }
        }
    );
}

interface OverviewProps {
    finding: string | null;
    setFinding?: (id: string | null) => void;
}

function Overview({ finding, setFinding }: OverviewProps) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview");
    const model = useOverviewModel();
    const docked = useInsightsDocked();
    const [stepDir, setStepDir] = useState<"next" | "prev" | undefined>(undefined);
    const [filter, setFilter] = useState<FindingFilter>("findings");
    const shownIn = (each: FindingFilter) => visibleFindings(model.report.findings, model.report.pace, each);
    const view = shownIn(filter);
    const selected = finding === null ? null : (model.report.findings.find((each) => each.id === finding) ?? null);
    // Findings steps through all of them: on a quiet period its rows leave out Held steady, shown as a table instead.
    const stepList =
        view.active === "findings" || !view.shown.some((each) => each.id === selected?.id)
            ? model.report.findings
            : view.shown;
    const strip = useFigures(model, ledger);
    const historyLine = model.usual === null ? copy.history[model.kind].value : null;
    const pick = (id: string) => {
        setStepDir(undefined);
        setFinding?.(id);
    };
    const close = () => {
        setStepDir(undefined);
        setFinding?.(null);
    };
    const step = (by: 1 | -1) => {
        if (selected === null) {
            return;
        }
        const index = stepList.findIndex((each) => each.id === selected.id);
        const next = stepList[clamp(index + by, 0, stepList.length - 1)];
        if (next === undefined || next.id === selected.id) {
            return;
        }
        setStepDir(by === 1 ? "next" : "prev");
        setFinding?.(next.id);
    };
    useFindingKeys(selected !== null, close, step);
    return (
        <div className="flex min-w-0 items-start gap-4">
            <div className="@container flex min-w-0 flex-1 flex-col">
                <InsightsBar>
                    <PeriodControls />
                </InsightsBar>
                <div className="mt-4">
                    <KpiStrip figures={strip} />
                </div>
                <FindingsList
                    className="mt-5"
                    filter={filter}
                    findings={model.report.findings}
                    historyLine={historyLine}
                    onFilter={(next) => {
                        setFilter(next);
                        const still = shownIn(next).shown;
                        if (selected !== null && !still.some((each) => each.id === selected.id)) {
                            close();
                        }
                    }}
                    onPick={pick}
                    quiet={model.report.pace}
                    selectedId={selected?.id ?? null}
                />
                <WhereAndLimits budgets={model.budgets} spend={model.spend} />
            </div>
            <FindingPanel
                budgets={model.budgets}
                docked={docked}
                finding={selected}
                findings={stepList}
                onClose={close}
                onStep={step}
                step={stepDir}
                usual={model.usual}
            />
        </div>
    );
}

interface OverviewScreenProps {
    finding?: string | null;
    setFinding?: (id: string | null) => void;
}

export function OverviewScreen({ finding = null, setFinding }: OverviewScreenProps) {
    const { ledger } = useDashboard();
    return ledger.rows.length === 0 ? <SampleOverview /> : <Overview finding={finding} setFinding={setFinding} />;
}
