import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useMonthYear } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";

import { accountRows } from "../accounts/model";
import { useMonthNames } from "../budgets/parts";
import { addMonths, contributions, goalChart, monthOf, monthlyAdded, pacePlan, projectedFinish } from "./model";
import type { Contribution, GoalChart, GoalView, MonthAdded, PacePlan } from "./model";
import { useGoalMoney } from "./parts";

const PERCENT = 100;
const INK = "var(--color-app-ink)";
const INCOME = "var(--color-app-income)";
const SPEND = "var(--color-app-spend)";

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Kept in its own hook so the compiler caches the rows apart from whatever the screen derives next. */
export function useAccountRows() {
    const { ledger, overview } = useDashboard();
    return accountRows(ledger, overview);
}

export interface GoalDetailData {
    added: MonthAdded[];
    chart: GoalChart | null;
    plan: PacePlan | null;
    rows: Contribution[];
}

/** The figures a goal page and its docked panel both read. */
export function useGoalDetail(view: GoalView | null): GoalDetailData | null {
    const { ledger } = useDashboard();
    if (view === null) {
        return null;
    }
    const added = monthlyAdded(ledger, view);
    const chart = view.comparable ? goalChart(ledger, view, projectedFinish(ledger, view)?.day ?? null) : null;
    return { added, chart, plan: pacePlan(ledger, view), rows: contributions(ledger, view) };
}

export function Section({ children, right, title }: { children: ReactNode; right?: ReactNode; title: ReactNode }) {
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

function PaceMeter({ label, share, tone, value }: { label: ReactNode; share: number; tone: string; value: string }) {
    return (
        <div className="text-app-label flex items-center gap-2.5">
            <span className="text-muted-foreground w-14 flex-none">{label}</span>
            <span className="bg-app-fill relative h-2 flex-1 overflow-hidden rounded-full">
                <i
                    className="block h-full rounded-full"
                    style={{ background: tone, width: `${clamp(share) * PERCENT}%` }}
                />
            </span>
            <span className="dash-figure w-16 flex-none text-end">{value}</span>
        </div>
    );
}

function Scenarios({ plan }: { plan: PacePlan }) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const monthYear = useMonthYear();
    return (
        <div className="mt-2">
            {plan.scenarios.map((scenario, index) => {
                let label: ReactNode = null;
                if (scenario.kind === "current") {
                    label = <small className="text-muted-foreground text-app-caption">{copy.panel.asNow}</small>;
                } else if (scenario.kind === "needed") {
                    label = <small className="text-muted-foreground text-app-caption">{copy.panel.needed}</small>;
                }
                let note: ReactNode = null;
                if (scenario.monthsLate > 0) {
                    note = (
                        <small className="text-app-spend text-app-caption block">
                            {copy.panel.lateMonths({ count: scenario.monthsLate })}
                        </small>
                    );
                } else if (scenario.kind === "needed") {
                    note = <small className="text-app-income text-app-caption block">{copy.panel.onTarget}</small>;
                }
                return (
                    <div
                        className="text-app-label flex items-center gap-2 border-t py-1.5 first:border-t-0"
                        key={`${scenario.kind}-${index}`}
                    >
                        <span className="dash-figure w-16 flex-none font-medium">
                            {format(scenario.amount, ledger.currency)}
                        </span>
                        {label}
                        <span className="ms-auto text-end">
                            <span className="dash-figure text-muted-foreground text-app-caption block">
                                {scenario.finishDay === null ? copy.panel.noDate : monthYear(scenario.finishDay)}
                            </span>
                            {note}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

export function Pace({ plan }: { plan: PacePlan }) {
    const copy = useIntlayer("dashboard-goals");
    const { ledger } = useDashboard();
    const format = useGoalMoney();
    const names = useMonthNames();
    const next = addMonths(monthOf(ledger.today), 1);
    const covered = plan.average >= plan.needed;
    return (
        <Section right={copy.panel.from({ month: names.short(next) })} title={copy.panel.ifYouAdd}>
            <div className="flex flex-col gap-1.5">
                <PaceMeter
                    label={copy.panel.needed}
                    share={plan.needed > 0 ? 1 : 0}
                    tone={INK}
                    value={format(plan.needed, ledger.currency)}
                />
                <PaceMeter
                    label={copy.panel.adding}
                    share={plan.needed > 0 ? plan.average / plan.needed : 0}
                    tone={covered ? INCOME : SPEND}
                    value={format(plan.average, ledger.currency)}
                />
            </div>
            {plan.extra > 0 ? (
                <p className="text-app-spend text-app-label mt-2">
                    {copy.panel.extra({ amount: format(plan.extra, ledger.currency) })}
                </p>
            ) : null}
            <Scenarios plan={plan} />
        </Section>
    );
}
