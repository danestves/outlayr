import { Kpi } from "panelui-web/kpi";
import { useContext, useId, useMemo } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { kpis } from "@/lib/dashboard-series";
import { netWorthPoints } from "@/lib/dashboard-series-net-worth";
import { isCustomKey, rangeKindOf } from "@/lib/dashboard-series-period";
import { LedgerSettingsContext, useDisplayFormat } from "@/lib/ledger-settings";
import { stretch } from "@/lib/svg-stretch";

import { percentChange } from "./format";
import { categorySpend, sparks } from "./model";

const PERCENT = 100;
const STACK_OVER = 12;
// Equal cells, padding included: flex-1 alone gives the first and last cell more room.
const EQUAL_COLUMNS =
    "@3xl:grid @3xl:auto-cols-fr @3xl:grid-flow-col @3xl:divide-x-0 @3xl:*:not-first:border-s @3xl:*:not-first:border-border";
export const TWO_BY_TWO =
    "@max-3xl:grid @max-3xl:grid-cols-2 @max-3xl:gap-y-5 @max-3xl:divide-x-0 @max-3xl:*:odd:border-e @max-3xl:*:odd:ps-0 @max-3xl:*:odd:pe-3 @max-3xl:*:even:ps-3 @max-3xl:*:even:pe-0";
// The spark backs out of the cell padding (px-4, none at the outer edges) and the group's p-5
// so it reaches both borders and the bottom.
const SPARK_BLEED =
    "overflow-hidden [&>*>svg]:-mx-4 [&>*>svg]:-mb-5 [&>:first-child>svg]:-ms-5 [&>:last-child>svg]:-me-5";
// TWO_BY_TWO pads cells pe-3/ps-3 instead, and the top row's spark stops at the row gap.
const SPARK_BLEED_TWO_BY_TWO =
    "@max-3xl:[&>:nth-child(odd)>svg]:-ms-5 @max-3xl:[&>:nth-child(odd)>svg]:-me-3 @max-3xl:[&>:nth-child(even)>svg]:-ms-3 @max-3xl:[&>:nth-child(even)>svg]:-me-5 @max-3xl:[&>:nth-child(-n+2)>svg]:mb-0";
export const STACKED =
    "@max-sm:flex @max-sm:flex-col @max-sm:gap-y-4 @max-sm:divide-y-0 @max-sm:divide-x-0 @max-sm:*:px-0 @max-sm:*:odd:border-e-0 @max-sm:*:odd:pe-0 @max-sm:*:even:ps-0";

const percentOf = (share: number) => `${Math.round(share * PERCENT)}%`;
const pointsOf = (change: number) => `${change > 0 ? "+" : ""}${(change * PERCENT).toFixed(1)}`;

const GOOD = "text-app-income";
const BAD = "text-app-spend";
const FLAT = "text-muted-foreground";

function toneOf(delta: number | null, good: "down" | "up") {
    if (delta === null || delta === 0) {
        return FLAT;
    }
    const rises = delta > 0;
    return rises === (good === "up") ? GOOD : BAD;
}

interface AreaSparkProps {
    points: number[] | null;
    tone: string;
}

function AreaSpark({ points, tone }: AreaSparkProps) {
    const id = useId();
    if (!points || points.length < 2) {
        return null;
    }
    const width = 100;
    const height = 40;
    const low = Math.min(...points);
    const spread = Math.max(...points) - low || 1;
    const step = width / (points.length - 1);
    const ys = points.map((value) => height - ((value - low) / spread) * (height - 2) - 1);
    const line = ys
        .map((y, index) => `${index === 0 ? "M" : "L"}${(index * step).toFixed(2)} ${y.toFixed(2)}`)
        .join(" ");
    const area = `${line} L${width} ${height} L0 ${height} Z`;
    return (
        <svg
            aria-hidden
            className={`app-spark-in pointer-events-none mt-auto hidden h-11 w-auto self-stretch @sm:block @3xl:h-14 ${tone}`}
            preserveAspectRatio="none"
            ref={stretch}
            viewBox={`0 0 ${width} ${height}`}
        >
            <defs>
                <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" style={{ stopColor: "currentColor", stopOpacity: 0 }} />
                    <stop offset="1" style={{ stopColor: "currentColor", stopOpacity: 0.18 }} />
                </linearGradient>
            </defs>
            <path d={area} fill={`url(#${id})`} />
            <path
                d={line}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.35"
                strokeWidth="0.5"
                vectorEffect="non-scaling-stroke"
            />
        </svg>
    );
}

interface FigureProps {
    change: string | null;
    changeTone: string;
    compare: ReactNode;
    label: ReactNode;
    points: number[] | null;
    tone: string;
    value: string;
}

function Figure({ change, changeTone, compare, label, points, tone, value }: FigureProps) {
    return (
        <Kpi className="min-w-0 gap-0">
            <Kpi.Header>
                <Kpi.Title className="text-app-label @max-3xl:whitespace-normal">{label}</Kpi.Title>
                {change ? (
                    <Kpi.Actions>
                        <span className={`dash-figure text-app-caption font-medium ${changeTone}`}>{change}</span>
                    </Kpi.Actions>
                ) : null}
            </Kpi.Header>
            <Kpi.Value className="dash-figure text-app-figure @max-sm:text-app-title mt-2 font-semibold whitespace-nowrap">
                {value}
            </Kpi.Value>
            <Kpi.Footer className="mt-1 mb-3 h-5">
                <span className="text-app-caption text-muted-foreground block min-w-0 flex-1 truncate">{compare}</span>
            </Kpi.Footer>
            <AreaSpark points={points} tone={tone} />
        </Kpi>
    );
}

export function KpiGroup({ quiet }: { quiet: boolean }) {
    const { filters, ledger } = useDashboard();
    const { incomeTracking } = useContext(LedgerSettingsContext);
    const copy = useIntlayer("dashboard-home").kpi;
    const { money } = useDisplayFormat();
    const scope = useMemo(() => ({ accounts: filters.accounts }), [filters.accounts]);
    const figures = useMemo(() => kpis(ledger, filters.range, scope), [filters.range, ledger, scope]);
    const lines = useMemo(() => sparks(ledger, filters.range, scope), [filters.range, ledger, scope]);
    const picked = useMemo(
        () => (filters.categories.length > 0 ? categorySpend(ledger, filters.range, scope, filters.categories) : null),
        [filters.categories, filters.range, ledger, scope]
    );
    const spentNow = picked
        ? { ...figures.spent, delta: picked.delta, prior: picked.prior, value: picked.value }
        : figures.spent;
    const shown = (value: number) => money(value, ledger.currency);
    const kind = rangeKindOf(filters.range.key);
    let priorWord: string = copy.lastMonth.value;
    if (kind === "quarter") {
        priorWord = copy.lastQuarter.value;
    } else if (kind === "year") {
        priorWord = copy.lastYear.value;
    } else if (isCustomKey(filters.range.key)) {
        priorWord = copy.lastPeriod.value;
    }
    const versus = (prior: number) => copy.versus({ range: `${shown(prior)} ${priorWord}` });
    const priorShare = picked ? picked.share - picked.shareChange : 0;
    // A period with nothing in it has no history worth drawing, and its closing balance says nothing either.
    const now = useMemo(
        () => (quiet ? (netWorthPoints(ledger, scope, [ledger.now])[0]?.net ?? 0) : null),
        [ledger, quiet, scope]
    );
    const values = {
        income: shown(figures.income.value),
        kept: shown(figures.kept.value),
        netWorth: shown(now ?? figures.netWorth.value),
        spent: shown(spentNow.value),
    };
    const longest = Math.max(
        ...(incomeTracking
            ? [values.netWorth, values.income, values.spent, values.kept]
            : [values.netWorth, values.spent]
        ).map((value) => value.length)
    );
    const layout = `${EQUAL_COLUMNS} ${SPARK_BLEED} ${incomeTracking ? `${TWO_BY_TWO} ${SPARK_BLEED_TWO_BY_TWO}` : ""} ${longest > STACK_OVER ? STACKED : ""}`;
    const sharePoints = picked ? picked.shareChange * PERCENT : null;

    return (
        <Kpi.Group className={`rounded-app-xl ${layout}`} surface>
            <Figure
                change={figures.netWorth.delta === null ? null : percentChange(figures.netWorth.delta)}
                changeTone={toneOf(figures.netWorth.delta, "up")}
                compare={quiet ? copy.now : versus(figures.netWorth.prior)}
                label={copy.netWorth}
                points={quiet ? null : lines.netWorth}
                tone="text-app-ink"
                value={values.netWorth}
            />
            {incomeTracking ? (
                <Figure
                    change={figures.income.delta === null ? null : percentChange(figures.income.delta)}
                    changeTone={toneOf(figures.income.delta, "up")}
                    compare={versus(figures.income.prior)}
                    label={copy.income}
                    points={quiet ? null : lines.income}
                    tone="text-app-income"
                    value={values.income}
                />
            ) : null}
            <Figure
                change={spentNow.delta === null ? null : percentChange(spentNow.delta)}
                changeTone={toneOf(spentNow.delta, "down")}
                compare={versus(spentNow.prior)}
                label={copy.spent}
                points={quiet ? null : (picked?.spentPoints ?? lines.spent)}
                tone="text-app-spend"
                value={values.spent}
            />
            {incomeTracking && picked ? (
                <Figure
                    change={sharePoints === null ? null : copy.points({ points: pointsOf(picked.shareChange) }).value}
                    changeTone={toneOf(picked.shareChange, "down")}
                    compare={copy.versus({ range: `${percentOf(priorShare)} ${priorWord}` })}
                    label={copy.ofSpending}
                    points={quiet ? null : picked.sharePoints}
                    tone="text-app-spend"
                    value={percentOf(picked.share)}
                />
            ) : null}
            {incomeTracking && !picked ? (
                <Figure
                    change={figures.kept.delta === null ? null : percentChange(figures.kept.delta)}
                    changeTone={toneOf(figures.kept.delta, "up")}
                    compare={versus(figures.kept.prior)}
                    label={copy.kept}
                    points={quiet ? null : lines.kept}
                    tone="text-app-ink"
                    value={values.kept}
                />
            ) : null}
        </Kpi.Group>
    );
}
