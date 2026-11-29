import { useIntlayer } from "react-intlayer";

import { useCategoryName } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import type { CategoryBudget } from "@/lib/dashboard-series";
import { NEUTRAL_COLOR } from "@/lib/dashboard-series-ledger";

import { useInsightsFormat } from "../format";
import { FIGURE, OnwardButton, stepStyle, Swatch } from "../parts";

const PERCENT = 100;
const SHOWN_CATEGORIES = 6;
const TRACK_ROOM = 1.08;

interface WhereRow {
    color: string;
    id: string;
    label: string;
    value: number;
}

function WhereCard({ rows }: { rows: readonly WhereRow[] }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview").where;
    const fmt = useInsightsFormat(ledger);
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    const shown = rows.slice(0, SHOWN_CATEGORIES);
    const barTotal = shown.reduce((sum, row) => sum + row.value, 0);
    return (
        <section className="min-w-0">
            <div className="mb-3 flex min-h-8 items-center gap-3">
                <h2 className="text-app-title font-semibold">{copy.title}</h2>
                <span className={`${FIGURE} text-app-label ml-auto whitespace-nowrap`}>{fmt.amount(total)}</span>
                <OnwardButton to="/insights/breakdown">{copy.breakdown}</OnwardButton>
            </div>
            <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                {shown.map((row, index) => (
                    <span
                        className="app-segment-in h-full min-w-0 first:rounded-l-full last:rounded-r-full"
                        key={row.id}
                        style={stepStyle(index, {
                            background: row.color,
                            width: `${(row.value / Math.max(barTotal, 1)) * PERCENT}%`,
                        })}
                    />
                ))}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-1 sm:grid-cols-2">
                {shown.map((row) => (
                    <div className="text-app-label flex min-w-0 items-center gap-2" key={row.id}>
                        <Swatch color={row.color} />
                        <span className="min-w-0 truncate">{row.label}</span>
                        <span className={`${FIGURE} ml-auto whitespace-nowrap`}>{fmt.amount(row.value)}</span>
                    </div>
                ))}
            </div>
        </section>
    );
}

function LimitTrack({ color, limit, spent }: { color: string; limit: number; spent: number }) {
    const max = Math.max(spent, limit, 1) * TRACK_ROOM;
    const fill = Math.min(spent / max, 1);
    const tick = Math.min(limit / max, 1);
    return (
        <span aria-hidden className="bg-app-strong/40 relative block h-2 w-full overflow-hidden rounded-full">
            <span
                className="app-segment-in absolute inset-y-0 left-0 rounded-full"
                style={{ background: spent > limit ? "var(--color-destructive)" : color, width: `${fill * PERCENT}%` }}
            />
            <span
                className="bg-foreground absolute inset-y-0 w-0.5"
                style={{ left: `calc(${tick * PERCENT}% - 1px)` }}
            />
        </span>
    );
}

function LimitsCard({ budgets }: { budgets: ReadonlyMap<string, CategoryBudget> }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview").limits;
    const fmt = useInsightsFormat(ledger);
    const categoryName = useCategoryName();
    const rows = [...budgets]
        .filter(([id, budget]) => ledger.budgetTargets.has(id) && budget.effectiveLimit > 0)
        .map(([id, budget]) => {
            const target = ledger.budgetTargets.get(id);
            return {
                color: target?.color ?? NEUTRAL_COLOR,
                id,
                label: target ? categoryName(target) : "",
                budget,
            };
        })
        .toSorted((a, b) => b.budget.spent / b.budget.effectiveLimit - a.budget.spent / a.budget.effectiveLimit);
    const onTrack = rows.filter(({ budget }) => budget.remaining >= 0).length;
    if (rows.length === 0) {
        return null;
    }
    return (
        <section className="min-w-0">
            <div className="mb-3 flex min-h-8 items-center gap-3">
                <h2 className="text-app-title font-semibold">{copy.title}</h2>
                <span className="text-muted-foreground text-app-caption ml-auto whitespace-nowrap">
                    {copy.onTrack({ on: String(onTrack), total: String(rows.length) })}
                </span>
            </div>
            <div className="flex flex-col gap-2">
                {rows.map(({ budget, color, id, label }) => (
                    <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3" key={id}>
                        <span className="text-app-label truncate">{label}</span>
                        <LimitTrack color={color} limit={budget.effectiveLimit} spent={budget.spent} />
                        <span
                            className={`${FIGURE} text-app-caption whitespace-nowrap ${budget.remaining < 0 ? "text-destructive" : "text-muted-foreground"}`}
                        >
                            {fmt.amount(budget.spent)} / {fmt.whole(budget.effectiveLimit)}
                        </span>
                    </div>
                ))}
            </div>
        </section>
    );
}

interface WhereAndLimitsProps {
    budgets: ReadonlyMap<string, CategoryBudget>;
    spend: readonly { color: string; id: string; label: string; value: number }[];
}

/** The two closing answers: the categories that took the money and how each limit stands. */
export function WhereAndLimits({ budgets, spend }: WhereAndLimitsProps) {
    const { ledger } = useDashboard();
    const categoryName = useCategoryName();
    const rows = spend.map((row) => ({
        ...row,
        label: categoryName({ id: row.id, name: row.label }),
    }));
    const limited = [...budgets].some(([id, budget]) => ledger.budgetTargets.has(id) && budget.effectiveLimit > 0);
    return (
        <div className={`mt-5 grid grid-cols-1 gap-x-8 gap-y-5 ${limited ? "lg:grid-cols-2" : ""}`}>
            <WhereCard rows={rows} />
            {limited ? <LimitsCard budgets={budgets} /> : null}
        </div>
    );
}
