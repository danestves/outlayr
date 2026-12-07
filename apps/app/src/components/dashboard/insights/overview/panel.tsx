import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Sheet } from "panelui-web/sheet";
import { useMemo } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useCategoryName } from "@/components/dashboard/home/format";
import { useWide } from "@/components/dashboard/insights/use-wide";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { SheetContent } from "@/components/ui/sheet-content";
import type { CategoryBudget } from "@/lib/dashboard-series";
import { monthlyTotals } from "@/lib/dashboard-series-insights";
import { NEUTRAL_COLOR, foldParts, partsBetween, rowsBetween } from "@/lib/dashboard-series-ledger";
import type { Ledger, LedgerRow, Scope } from "@/lib/dashboard-series-ledger";
import { periodOf } from "@/lib/dashboard-series-period";
import type { Period } from "@/lib/dashboard-series-period";
import { viewTransition } from "@/lib/motion";

import { PanelAside } from "../../panel-aside";
import type { Usual } from "../answers";
import { useInsightsFormat } from "../format";
import { FIGURE, OnwardButton, Pill, stepStyle } from "../parts";
import { entriesRanked } from "./findings";
import type { Finding } from "./findings";
import { categoryHistory } from "./model";
import { useFindingWords } from "./words";

const PERCENT = 100;
const CHART_MONTHS = 6;
const SHOWN_ENTRIES = 5;
const SHOWN_MERCHANTS = 4;
const CHART_ROOM = 1.12;

interface ChartBar {
    key: string;
    label: string;
    value: number;
}

interface ChartData {
    bars: ChartBar[];
    limit: number | null;
    usual: number | null;
}

interface PanelEntry {
    account: string;
    amount: number;
    day: string;
    id: string;
    income: boolean;
    name: string;
}

interface Merchant {
    id: string;
    name: string;
    total: number;
}

interface EntryRows {
    income: boolean;
    rows: readonly LedgerRow[];
}

interface PanelData {
    chart: ChartData | null;
    color: string;
    entries: PanelEntry[];
    entryCount: number;
    merchants: Merchant[];
    merchantTotal: number;
}

const categoryOf = (finding: Finding): string | null => {
    switch (finding.kind) {
        case "overBudget":
        case "versus":
        case "biggest": {
            return finding.categoryId;
        }
        case "steady": {
            return finding.rows[0]?.categoryId ?? null;
        }
        default: {
            return null;
        }
    }
};

function entryRows(ledger: Ledger, finding: Finding, scope: Scope, span: Period): EntryRows {
    const through = span.to < ledger.today ? span.to : ledger.today;
    switch (finding.kind) {
        case "overBudget": {
            const to = finding.budget.to < through ? finding.budget.to : through;
            return {
                income: false,
                rows: foldParts(
                    partsBetween(ledger, scope, finding.budget.from, to, false).filter(
                        (row) => row.topId === finding.categoryId || row.categoryId === finding.categoryId
                    )
                ),
            };
        }
        case "steady": {
            const ids = new Set(finding.rows.map((row) => row.categoryId));
            return {
                income: false,
                rows: foldParts(
                    partsBetween(ledger, scope, span.from, through, false).filter((row) => ids.has(row.topId))
                ),
            };
        }
        case "versus":
        case "biggest": {
            return {
                income: false,
                rows: foldParts(
                    partsBetween(ledger, scope, span.from, through, false).filter(
                        (row) => row.topId === finding.categoryId || row.categoryId === finding.categoryId
                    )
                ),
            };
        }
        case "kept": {
            return { income: true, rows: rowsBetween(ledger, scope, span.from, through, true) };
        }
        case "pace": {
            return { income: false, rows: rowsBetween(ledger, scope, span.from, through, false) };
        }
        case "subscriptions": {
            return { income: false, rows: [] };
        }
        default: {
            return { income: false, rows: [] };
        }
    }
}

function chartOf(
    ledger: Ledger,
    finding: Finding,
    scope: Scope,
    span: Period,
    usual: Usual | null,
    budgets: ReadonlyMap<string, CategoryBudget>,
    fmt: ReturnType<typeof useInsightsFormat>
): ChartData | null {
    if (finding.kind === "subscriptions") {
        return null;
    }
    if (finding.kind === "pace" || finding.kind === "kept") {
        const months = monthlyTotals(ledger, span, scope, CHART_MONTHS);
        return {
            bars: months.map((month) => ({
                key: month.key,
                label: fmt.spanTick(periodOf(month.key, ledger.firstDayOfMonth)),
                value: finding.kind === "kept" ? month.income - month.spent : month.spent,
            })),
            limit: null,
            usual: finding.kind === "pace" ? finding.usual : null,
        };
    }
    const categoryId = categoryOf(finding);
    if (categoryId === null) {
        return null;
    }
    return {
        bars: categoryHistory(ledger, span, scope, categoryId, CHART_MONTHS).map((each) => ({
            key: each.key,
            label: fmt.spanTick(periodOf(each.key, ledger.firstDayOfMonth)),
            value: each.spent,
        })),
        limit:
            finding.kind === "overBudget"
                ? finding.budget.effectiveLimit
                : (budgets.get(categoryId)?.effectiveLimit ?? null),
        usual: usual?.byCategory.get(categoryId) ?? null,
    };
}

function usePanelData(finding: Finding, usual: Usual | null, budgets: ReadonlyMap<string, CategoryBudget>): PanelData {
    const { filters, ledger } = useDashboard();
    const categoryName = useCategoryName();
    const fmt = useInsightsFormat(ledger);
    const { span } = filters;
    return useMemo(() => {
        const scope = { accounts: filters.accounts };
        const categoryId = categoryOf(finding);
        const color =
            (categoryId === null ? undefined : ledger.categories.get(categoryId)?.color) ??
            (finding.kind === "kept" ? "var(--color-app-income)" : "var(--color-app-tint)");
        const { income, rows } = entryRows(ledger, finding, scope, span);
        const nameOf = (row: LedgerRow) => {
            const note = row.note.trim();
            if (note !== "") {
                return note;
            }
            const category = ledger.categories.get(row.topId);
            return category ? categoryName(category) : "";
        };
        const entries = entriesRanked(finding, rows)
            .slice(0, SHOWN_ENTRIES)
            .map((row) => ({
                account: row.accountId === null ? "" : (ledger.accounts.get(row.accountId)?.name ?? ""),
                amount: row.amount,
                day: row.day,
                id: row.id,
                income,
                name: nameOf(row),
            }));
        const grouped = new Map<string, Merchant>();
        for (const row of rows) {
            const name = nameOf(row);
            const known = grouped.get(name);
            grouped.set(name, { id: name, name, total: (known?.total ?? 0) + row.amount });
        }
        const merchants =
            finding.kind === "subscriptions"
                ? finding.charges.slice(0, SHOWN_MERCHANTS).map((charge) => ({
                      id: charge.id,
                      name: charge.note,
                      total: charge.perMonth,
                  }))
                : [...grouped.values()].toSorted((a, b) => b.total - a.total).slice(0, SHOWN_MERCHANTS);
        return {
            chart: chartOf(ledger, finding, scope, span, usual, budgets, fmt),
            color: color ?? NEUTRAL_COLOR,
            entries,
            entryCount: rows.length,
            merchants,
            merchantTotal: merchants.reduce((sum, merchant) => sum + merchant.total, 0),
        };
    }, [budgets, categoryName, filters.accounts, finding, fmt, ledger, span, usual]);
}

function MonthBars({ chart, color, label }: { chart: ChartData; color: string; label: string }) {
    const copy = useIntlayer("dashboard-insights-overview").panel;
    const max = Math.max(...chart.bars.map((bar) => bar.value), chart.usual ?? 0, chart.limit ?? 0, 1) * CHART_ROOM;
    return (
        <div className="mt-5">
            <div
                aria-label={copy.chart({ name: label }).value}
                className="relative flex h-36 items-end gap-2"
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the bars are spans, and the container is what is named.
                role="img"
            >
                {chart.bars.map((bar, index) => (
                    <span className="flex h-full min-w-0 flex-1 items-end" key={bar.key}>
                        <span
                            className="app-segment-in w-full rounded-t-[3px]"
                            style={stepStyle(index, {
                                background:
                                    index === chart.bars.length - 1
                                        ? color
                                        : `color-mix(in oklab, ${color} 45%, var(--color-card))`,
                                height: `${bar.value <= 0 ? 0 : Math.max((bar.value / max) * PERCENT, 2)}%`,
                            })}
                        />
                    </span>
                ))}
                {chart.usual === null ? null : (
                    <span
                        aria-hidden
                        className="border-app-muted absolute inset-x-0 border-t border-dotted"
                        style={{ bottom: `${(chart.usual / max) * PERCENT}%` }}
                    />
                )}
                {chart.limit === null ? null : (
                    <span
                        aria-hidden
                        className="border-destructive absolute inset-x-0 border-t border-dashed"
                        style={{ bottom: `${(chart.limit / max) * PERCENT}%` }}
                    />
                )}
            </div>
            <div className="text-muted-foreground text-app-micro mt-1 flex gap-2">
                {chart.bars.map((bar) => (
                    <span className="min-w-0 flex-1 truncate text-center" key={bar.key}>
                        {bar.label}
                    </span>
                ))}
            </div>
            {chart.usual === null && chart.limit === null ? null : (
                <div className="text-muted-foreground text-app-caption mt-3 flex items-center gap-4">
                    {chart.usual === null ? null : (
                        <span className="flex items-center gap-1.5">
                            <span aria-hidden className="border-app-muted w-3.5 border-t border-dotted" />
                            {copy.usual}
                        </span>
                    )}
                    {chart.limit === null ? null : (
                        <span className="flex items-center gap-1.5">
                            <span aria-hidden className="border-destructive w-3.5 border-t border-dashed" />
                            {copy.limit}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}

function Entries({ data }: { data: PanelData }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview").panel;
    const fmt = useInsightsFormat(ledger);
    if (data.entries.length === 0) {
        return null;
    }
    return (
        <div className="mt-6">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-app-label font-semibold">{copy.behind}</h3>
                <span className="text-muted-foreground text-app-caption">
                    {data.entryCount === 1 ? copy.entriesOne : copy.entries({ count: String(data.entryCount) })}
                </span>
            </div>
            <div className="mt-1">
                {data.entries.map((entry) => (
                    <div
                        className="border-border flex items-center gap-3 border-t py-2 first:border-t-0"
                        key={entry.id}
                    >
                        <span className="min-w-0 flex-1">
                            <span className="text-app-label block truncate font-medium">{entry.name}</span>
                            <span className="text-muted-foreground text-app-caption block truncate">
                                {fmt.date(entry.day)}
                                {entry.account === "" ? "" : ` · ${entry.account}`}
                            </span>
                        </span>
                        <span className={`${FIGURE} text-app-label whitespace-nowrap`}>
                            {fmt.signed(entry.income ? entry.amount : -entry.amount)}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

function Merchants({ data }: { data: PanelData }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview").panel;
    const fmt = useInsightsFormat(ledger);
    if (data.merchants.length === 0) {
        return null;
    }
    return (
        <div className="mt-6">
            <h3 className="text-app-label font-semibold">{copy.merchants}</h3>
            <div className="mt-2 flex flex-col gap-2">
                {data.merchants.map((merchant) => (
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1" key={merchant.id}>
                        <span className="text-app-label truncate">{merchant.name}</span>
                        <span className={`${FIGURE} text-app-caption whitespace-nowrap`}>
                            {fmt.amount(merchant.total)}
                        </span>
                        <span aria-hidden className="bg-app-strong/40 col-span-2 h-1.5 overflow-hidden rounded-full">
                            <span
                                className="app-segment-in block h-full rounded-full"
                                style={{
                                    background: data.color,
                                    width: `${(merchant.total / Math.max(data.merchantTotal, 1)) * PERCENT}%`,
                                }}
                            />
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

function Actions({ finding }: { finding: Finding }) {
    const { ledger } = useDashboard();
    const copy = useIntlayer("dashboard-insights-overview");
    const categoryId = finding.kind === "overBudget" ? finding.categoryId : categoryOf(finding);
    const topId = categoryId === null ? null : (ledger.budgetTargets.get(categoryId)?.topId ?? categoryId);
    const name = topId === null ? "" : (ledger.categories.get(topId)?.name ?? "");
    if (finding.kind === "overBudget") {
        return (
            <div className="flex items-center justify-between gap-2">
                <Button
                    className="h-8 px-3"
                    render={
                        <Link
                            params={{ categoryId: finding.categoryId }}
                            to="/budgets/$categoryId"
                            viewTransition={viewTransition("push-left")}
                        />
                    }
                    size="sm"
                    variant="outline"
                >
                    {copy.panel.editLimit}
                </Button>
                <OnwardButton category={topId ?? finding.categoryId} to="/transactions">
                    {copy.see({ category: name })}
                </OnwardButton>
            </div>
        );
    }
    if (finding.kind === "subscriptions") {
        return (
            <div className="flex justify-end">
                <OnwardButton to="/transactions">{copy.panel.seeAll}</OnwardButton>
            </div>
        );
    }
    if (finding.kind === "steady") {
        return (
            <div className="flex justify-end">
                <OnwardButton to="/insights/breakdown">{copy.panel.seeAll}</OnwardButton>
            </div>
        );
    }
    if (finding.kind === "kept") {
        return (
            <div className="flex justify-end">
                <OnwardButton to="/insights/cash-flow">{copy.panel.seeAll}</OnwardButton>
            </div>
        );
    }
    if (topId !== null) {
        return (
            <div className="flex justify-end">
                <OnwardButton category={topId} to="/transactions">
                    {copy.see({ category: name })}
                </OnwardButton>
            </div>
        );
    }
    return (
        <div className="flex justify-end">
            <OnwardButton to="/transactions">{copy.panel.seeEntries}</OnwardButton>
        </div>
    );
}

function FindingBody({
    budgets,
    finding,
    usual,
}: {
    budgets: ReadonlyMap<string, CategoryBudget>;
    finding: Finding;
    usual: Usual | null;
}) {
    const { ledger } = useDashboard();
    const fmt = useInsightsFormat(ledger);
    const words = useFindingWords();
    const data = usePanelData(finding, usual, budgets);
    const chip = words.chipOf(finding);
    return (
        <>
            <div className="pt-2">
                <h2 className="text-app-title font-semibold text-balance">{words.titleOf(finding)}</h2>
                <div className={`${FIGURE} text-app-figure mt-2 font-semibold`}>
                    {fmt.amount(words.amountOf(finding))}
                </div>
                <div className="mt-2">
                    <Pill tone={chip.tone}>{chip.text}</Pill>
                </div>
                <p className="text-muted-foreground text-app-label mt-2">{words.detailOf(finding)}</p>
            </div>
            {data.chart === null ? null : (
                <MonthBars chart={data.chart} color={data.color} label={words.titleOf(finding)} />
            )}
            <Entries data={data} />
            <Merchants data={data} />
            <div className="mt-6 pb-4">
                <Actions finding={finding} />
            </div>
        </>
    );
}

function PanelBar({
    at,
    onClose,
    onStep,
    total,
}: {
    at: number;
    onClose: () => void;
    onStep: (by: 1 | -1) => void;
    total: number;
}) {
    const copy = useIntlayer("dashboard-insights-overview").panel;
    return (
        <div className="border-border flex h-12 shrink-0 items-center gap-1 border-b px-4">
            <span className="text-muted-foreground text-app-caption min-w-0 truncate font-mono tabular-nums">
                {copy.position({ at: String(at), total: String(total) })}
            </span>
            <span className="ms-auto flex items-center gap-1">
                <Button
                    aria-label={copy.previous.value}
                    disabled={at <= 1}
                    onClick={() => onStep(-1)}
                    size="icon-sm"
                    variant="ghost"
                >
                    <Glyph icon={ArrowUp01Icon} size={18} />
                </Button>
                <Button
                    aria-label={copy.next.value}
                    disabled={at >= total}
                    onClick={() => onStep(1)}
                    size="icon-sm"
                    variant="ghost"
                >
                    <Glyph icon={ArrowDown01Icon} size={18} />
                </Button>
                <Button aria-label={copy.close.value} onClick={onClose} size="icon-sm" variant="ghost">
                    <Glyph icon={Cancel01Icon} size={18} />
                </Button>
            </span>
        </div>
    );
}

interface FindingPanelProps {
    budgets: ReadonlyMap<string, CategoryBudget>;
    docked: boolean;
    finding: Finding | null;
    findings: readonly Finding[];
    onClose: () => void;
    onStep: (by: 1 | -1) => void;
    step?: "next" | "prev";
    usual: Usual | null;
}

/** The finding in full: beside the list where there is room, over it where there is not. */
export function FindingPanel({ budgets, docked, finding, findings, onClose, onStep, step, usual }: FindingPanelProps) {
    if (finding === null) {
        return null;
    }
    return (
        <Panel
            budgets={budgets}
            docked={docked}
            finding={finding}
            findings={findings}
            onClose={onClose}
            onStep={onStep}
            step={step}
            usual={usual}
        />
    );
}

function Panel({
    budgets,
    docked,
    finding,
    findings,
    onClose,
    onStep,
    step,
    usual,
}: FindingPanelProps & { finding: Finding }) {
    const wide = useWide();
    const title = useFindingWords().titleOf(finding);
    const at = findings.findIndex((each) => each.id === finding.id) + 1;
    const total = findings.length;
    const bodyKey = `${finding.id}:${step ?? "still"}`;
    const body = (
        <div className={step ? "app-step-in" : ""} data-step={step} key={bodyKey}>
            <FindingBody budgets={budgets} finding={finding} usual={usual} />
        </div>
    );
    if (docked) {
        return (
            <PanelAside animate from="90rem">
                <PanelBar at={at} onClose={onClose} onStep={onStep} total={total} />
                <div className="min-h-0 flex-1 [scrollbar-width:none] overflow-y-auto px-4 [&::-webkit-scrollbar]:hidden">
                    {body}
                </div>
            </PanelAside>
        );
    }
    return (
        <Sheet onOpenChange={(open) => (open ? undefined : onClose())} open side={wide ? "right" : "bottom"}>
            <SheetContent className="max-w-full p-0" showGrabber={false}>
                <Sheet.Header className="sr-only" title={title} />
                <PanelBar at={at} onClose={onClose} onStep={onStep} total={total} />
                <Sheet.Body className="min-h-0 flex-1 px-4 pt-0">{body}</Sheet.Body>
            </SheetContent>
        </Sheet>
    );
}
