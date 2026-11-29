import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import { Tabs } from "panelui-web/tabs";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { NEUTRAL_COLOR } from "@/lib/dashboard-series-ledger";

import { useInsightsFormat } from "../format";
import { FIGURE, Pill, stepStyle } from "../parts";
import type { PaceBand, DaySpend, Finding, SteadyFinding } from "./findings";
import { categoryHistory } from "./model";
import { useFindingWords } from "./words";

const PERCENT = 100;
const SPARK_HEIGHT = 28;
const SPARK_WIDTH = 96;
const STEADY_RANGE = 0.05;

export type FindingFilter = "findings" | "spending" | "limits" | "recurring";

const FILTERS = ["findings", "spending", "limits", "recurring"] as const satisfies readonly FindingFilter[];

const SPENDING: readonly Finding["kind"][] = ["versus", "pace", "biggest", "steady"];

const inFilter = (finding: Finding, filter: FindingFilter) => {
    switch (filter) {
        case "findings": {
            return true;
        }
        case "spending": {
            return SPENDING.includes(finding.kind);
        }
        case "limits": {
            return finding.kind === "overBudget";
        }
        case "recurring": {
            return finding.kind === "subscriptions";
        }
        default: {
            return false;
        }
    }
};

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

const percentLabel = (ratio: number) => {
    const percent = Math.round(ratio * PERCENT * 10) / 10;
    return `${percent > 0 ? "+" : ""}${Number.isInteger(percent) ? String(percent) : percent.toFixed(1)}%`;
};

function linePoints(values: readonly number[], width: number, height: number) {
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const span = max - min || 1;
    const last = Math.max(values.length - 1, 1);
    return values
        .map((value, index) => `${(index / last) * width},${height - ((value - min) / span) * height}`)
        .join(" ");
}

function Spark({ color, values }: { color: string; values: readonly number[] }) {
    const points = linePoints(values, SPARK_WIDTH, SPARK_HEIGHT);
    const last = values.at(-1) ?? 0;
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const span = max - min || 1;
    return (
        <svg
            aria-hidden
            className="app-spark-in h-7 w-24 overflow-visible"
            preserveAspectRatio="none"
            viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
        >
            <polyline fill="none" points={points} stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
            <circle cx={SPARK_WIDTH} cy={SPARK_HEIGHT - ((last - min) / span) * SPARK_HEIGHT} fill={color} r={2.4} />
        </svg>
    );
}

function LimitMini({ color, limit, spent }: { color: string; limit: number; spent: number }) {
    const max = Math.max(limit, spent, 1) * 1.02;
    const fill = clamp(spent / max, 0, 1);
    const tick = clamp(limit / max, 0, 1);
    return (
        <span aria-hidden className="bg-app-strong/40 relative block h-2 w-28 overflow-hidden rounded-full">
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

function DayBars({ color, days, biggest }: { color: string; days: readonly DaySpend[]; biggest: string }) {
    const max = Math.max(...days.map((day) => day.spent), 1);
    return (
        <span aria-hidden className="flex h-7 w-24 items-end gap-0.5">
            {days.slice(-16).map((day, index) => (
                <span
                    className="app-segment-in min-w-0 flex-1 rounded-[1px]"
                    key={day.day}
                    style={stepStyle(index, {
                        background:
                            day.day === biggest ? color : `color-mix(in oklab, ${color} 35%, var(--color-card))`,
                        height: `${Math.max((day.spent / max) * PERCENT, 6)}%`,
                    })}
                />
            ))}
        </span>
    );
}

function SubscriptionSquares({ count }: { count: number }) {
    return (
        <span aria-hidden className="flex gap-1">
            {Array.from({ length: Math.min(count, 5) }, (_, index) => (
                <span
                    className="app-segment-in bg-app-tint/70 size-3.5 rounded-[2px]"
                    key={index}
                    style={stepStyle(index)}
                />
            ))}
            {count > 5 ? (
                <span className={`${FIGURE} text-app-caption text-muted-foreground`}>+{count - 5}</span>
            ) : null}
        </span>
    );
}

function KeptBars({ income, kept }: { income: number; kept: number }) {
    const keptShare = clamp(kept / income, 0, 1);
    const spentShare = clamp(1 - keptShare, 0, 1);
    return (
        <span aria-hidden className="flex w-24 flex-col gap-1">
            <span className="bg-app-strong/40 h-2 overflow-hidden rounded-full">
                <span
                    className="app-segment-in bg-app-income block h-full rounded-full"
                    style={{ width: `${keptShare * PERCENT}%` }}
                />
            </span>
            <span className="bg-app-strong/40 h-2 overflow-hidden rounded-full">
                <span
                    className="app-segment-in bg-destructive block h-full rounded-full"
                    style={stepStyle(1, { width: `${spentShare * PERCENT}%` })}
                />
            </span>
        </span>
    );
}

const visualCategory = (finding: Finding): string => {
    switch (finding.kind) {
        case "overBudget":
        case "versus":
        case "biggest": {
            return finding.categoryId;
        }
        case "steady": {
            return finding.rows[0]?.categoryId ?? "";
        }
        default: {
            return "";
        }
    }
};

function FindingVisual({ finding }: { finding: Finding }) {
    const { filters, ledger } = useDashboard();
    const color = ledger.categories.get(visualCategory(finding))?.color ?? NEUTRAL_COLOR;
    switch (finding.kind) {
        case "overBudget": {
            return <LimitMini color={color} limit={finding.budget.effectiveLimit} spent={finding.budget.spent} />;
        }
        case "versus": {
            return (
                <Spark
                    color={color}
                    values={categoryHistory(
                        ledger,
                        filters.span,
                        { accounts: filters.accounts },
                        finding.categoryId,
                        5
                    ).map((each) => each.spent)}
                />
            );
        }
        case "pace": {
            return (
                <Spark
                    color="var(--color-app-muted)"
                    values={finding.points.flatMap((point) => (point.spent === null ? [] : [point.spent]))}
                />
            );
        }
        case "subscriptions": {
            return <SubscriptionSquares count={finding.count} />;
        }
        case "biggest": {
            return <DayBars biggest={finding.day} color={color} days={[...finding.days]} />;
        }
        case "steady": {
            return (
                <svg
                    aria-hidden
                    className="app-spark-in h-7 w-24 overflow-visible"
                    preserveAspectRatio="none"
                    viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
                >
                    <line
                        stroke="var(--color-app-muted)"
                        strokeWidth={1.6}
                        vectorEffect="non-scaling-stroke"
                        x1={0}
                        x2={SPARK_WIDTH}
                        y1={SPARK_HEIGHT / 2}
                        y2={SPARK_HEIGHT / 2}
                    />
                </svg>
            );
        }
        case "kept": {
            return <KeptBars income={finding.income} kept={finding.kept} />;
        }
        default: {
            return null;
        }
    }
}

const ROW =
    "relative grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left outline-none before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-app-tint before:opacity-0 hover:bg-muted/40 focus-visible:bg-muted/40 data-[selected=true]:bg-muted/50 data-[selected=true]:before:opacity-100 sm:grid-cols-[1.5rem_minmax(0,1fr)_7rem_auto]";

interface RowProps {
    chip: { text: string; tone: "bad" | "flat" | "good" };
    detail: string;
    onPick?: () => void;
    rank: number | null;
    selected?: boolean;
    title: string;
    visual: ReactNode;
}

function FindingRow({ chip, detail, onPick, rank, selected = false, title, visual }: RowProps) {
    return (
        <button className={ROW} data-selected={selected} onClick={onPick} type="button">
            <span className={`${FIGURE} text-app-label text-muted-foreground`}>{rank}</span>
            <span className="min-w-0">
                <span className="text-app-label block truncate font-medium">{title}</span>
                <span className="text-muted-foreground text-app-caption block truncate">{detail}</span>
            </span>
            <span className="hidden justify-self-end sm:block">{visual}</span>
            <span className="flex items-center justify-end gap-1.5">
                <Pill tone={chip.tone}>{chip.text}</Pill>
                <Glyph className="text-muted-foreground" icon={ArrowRight01Icon} size={16} />
            </span>
        </button>
    );
}

function QuietRow({ band }: { band: PaceBand }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview").findings.quiet;
    const fmt = useInsightsFormat(ledger);
    return (
        <div className={`${ROW} hover:bg-transparent`}>
            <span className="bg-app-income/15 text-app-income flex size-5 items-center justify-center rounded-full">
                <Glyph icon={CheckmarkCircle02Icon} size={16} />
            </span>
            <span className="min-w-0">
                <span className="text-app-label block truncate font-medium">{copy.title}</span>
                <span className="text-muted-foreground text-app-caption block truncate">
                    {copy.detail({ spent: fmt.amount(band.spent), usual: fmt.amount(band.usual) })}
                </span>
            </span>
            <span className="hidden justify-self-end sm:block">
                <Spark color="var(--color-app-income)" values={[0.48, 0.5, 0.49, 0.52, 0.5]} />
            </span>
            <span className="flex items-center justify-end gap-1.5">
                <Pill tone="good">{percentLabel((band.spent - band.usual) / Math.max(band.usual, 1))}</Pill>
            </span>
        </div>
    );
}

const STEADY_ROW =
    "border-border grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-4 border-t px-4 py-2 md:grid-cols-[minmax(0,1fr)_auto_auto_auto_minmax(6rem,14rem)]";

function SteadyRows({ finding }: { finding: SteadyFinding }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview");
    const fmt = useInsightsFormat(ledger);
    const { held } = copy;
    return (
        <div className="border-border border-t">
            <div className="flex items-center gap-3 px-4 py-2.5">
                <span className="text-app-label font-semibold">{held.title}</span>
                <span className="text-muted-foreground text-app-caption ml-auto">
                    {held.within({ count: String(finding.rows.length), total: String(finding.compared) })}
                </span>
            </div>
            {finding.rows.map((row) => {
                const category = ledger.categories.get(row.categoryId);
                return (
                    <div className={STEADY_ROW} key={row.categoryId}>
                        <span className="flex min-w-0 items-center gap-2">
                            <span
                                aria-hidden
                                className="size-2 shrink-0 rounded-full"
                                style={{ background: category?.color ?? NEUTRAL_COLOR }}
                            />
                            <span className="text-app-label truncate">{category?.name ?? ""}</span>
                        </span>
                        <span className={`${FIGURE} text-app-label justify-self-end whitespace-nowrap`}>
                            {fmt.amount(row.spent)}
                        </span>
                        <span
                            className={`${FIGURE} text-app-caption text-muted-foreground justify-self-end whitespace-nowrap`}
                        >
                            {fmt.amount(row.usual)}
                        </span>
                        <span
                            className={`${FIGURE} text-app-caption justify-self-end whitespace-nowrap ${Math.abs(row.delta) <= 0.0005 ? "text-muted-foreground" : ""}`}
                        >
                            {Math.round(row.delta * PERCENT * 10) / 10 === 0
                                ? "0%"
                                : `${row.delta > 0 ? "+" : ""}${(Math.round(row.delta * PERCENT * 10) / 10).toFixed(1)}%`}
                        </span>
                        <span aria-hidden className="relative hidden h-3 items-center md:flex">
                            <span className="bg-app-strong absolute inset-x-0 top-1/2 h-px" />
                            <span className="bg-app-muted absolute top-1/2 left-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2" />
                            <span
                                className="bg-foreground absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                                style={{ left: `${50 + clamp(row.delta / STEADY_RANGE, -1, 1) * 50}%` }}
                            />
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

interface FindingsListProps {
    className?: string;
    filter: FindingFilter;
    findings: readonly Finding[];
    historyLine: string | null;
    onFilter: (filter: FindingFilter) => void;
    onPick: (id: string) => void;
    quiet: PaceBand | null;
    selectedId: string | null;
}

/** What a filter leaves in the list, shared with the panel so stepping never lands on a hidden row. */
export function visibleFindings(findings: readonly Finding[], quiet: PaceBand | null, filter: FindingFilter) {
    const listed = quiet === null ? findings : findings.filter((finding) => finding.kind !== "steady");
    const counts: Record<FindingFilter, number> = {
        findings: listed.length + (quiet === null ? 0 : 1),
        limits: findings.filter((finding) => finding.kind === "overBudget").length,
        recurring: findings.filter((finding) => finding.kind === "subscriptions").length,
        spending: findings.filter((finding) => inFilter(finding, "spending")).length,
    };
    const tabs = FILTERS.filter((each) => counts[each] > 0);
    const active = tabs.includes(filter) ? filter : (tabs[0] ?? "findings");
    const shown = active === "findings" ? listed : findings.filter((finding) => inFilter(finding, active));
    return { active, counts, shown, tabs };
}

/** The ranked findings, their filters and, on a quiet period, the table of what held steady. */
export function FindingsList({
    className = "",
    filter,
    findings,
    historyLine,
    onFilter,
    onPick,
    quiet,
    selectedId,
}: FindingsListProps) {
    const copy = useIntlayer("dashboard-insights-overview").findings;
    const words = useFindingWords();
    const steady = findings.find((finding) => finding.kind === "steady");
    const { active, counts, shown, tabs } = visibleFindings(findings, quiet, filter);
    return (
        <section aria-label={copy.title.value} className={`min-w-0 ${className}`}>
            <div className="mb-2 flex flex-wrap items-center gap-3">
                {tabs.length > 0 ? (
                    <Tabs onValueChange={(value: FindingFilter) => onFilter(value)} value={active} variant="segmented">
                        <Tabs.List aria-label={copy.title.value}>
                            {tabs.map((each) => (
                                <Tabs.Trigger key={each} value={each}>
                                    {copy.filters[each]}
                                    <span className={`${FIGURE} text-app-caption ml-1.5 font-normal opacity-60`}>
                                        {counts[each]}
                                    </span>
                                </Tabs.Trigger>
                            ))}
                        </Tabs.List>
                    </Tabs>
                ) : null}
                <span className="text-muted-foreground text-app-caption ml-auto max-sm:hidden">{copy.ranked}</span>
            </div>
            <div className="border-border bg-card rounded-app-xl min-w-0 overflow-hidden border">
                <ol className="m-0 list-none p-0">
                    {quiet === null ? null : (
                        <li>
                            <QuietRow band={quiet} />
                        </li>
                    )}
                    {shown.map((finding, index) => {
                        const style = stepStyle(index);
                        return (
                            <li
                                className="app-row-in border-border border-t first:border-t-0"
                                key={finding.id}
                                style={style}
                            >
                                <FindingRow
                                    chip={words.chipOf(finding)}
                                    detail={words.detailOf(finding)}
                                    onPick={() => onPick(finding.id)}
                                    rank={index + 1}
                                    selected={finding.id === selectedId}
                                    title={words.titleOf(finding)}
                                    visual={<FindingVisual finding={finding} />}
                                />
                            </li>
                        );
                    })}
                    {shown.length === 0 && quiet === null ? (
                        <li className="text-muted-foreground text-app-label px-4 py-6">{copy.empty}</li>
                    ) : null}
                    {historyLine === null ? null : (
                        <li className="border-border text-muted-foreground text-app-caption border-t px-4 py-3">
                            {historyLine}
                        </li>
                    )}
                </ol>
                {quiet !== null && steady?.kind === "steady" ? <SteadyRows finding={steady} /> : null}
            </div>
        </section>
    );
}
