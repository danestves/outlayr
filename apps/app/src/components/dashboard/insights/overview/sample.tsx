import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import { SUGGESTED_CATEGORY_PRESETS } from "@outlayr/money/category-rules";
import { Badge } from "panelui-web/badge";
import { Button } from "panelui-web/button";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useAccountFlows } from "@/components/dashboard/accounts/flows";
import { Glyph } from "@/components/dashboard/accounts/glyph";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { RollingMoney } from "@/components/dashboard/transactions/rolling-money";
import { NEUTRAL_COLOR } from "@/lib/dashboard-series-ledger";

import { InsightsBar } from "../bar";
import { useInsightsFormat } from "../format";
import { Change, FIGURE, Flat, KpiStrip, NOTE, Note, Pill, STATEMENT, Track, Tray } from "../parts";
import type { Tone } from "../parts";

const DAYS = 31;
const SPENT = 3210;
const BEFORE = 3420;
const INCOME = 4200;
const KEPT = INCOME - SPENT;
const PRESET_COLORS = new Map(SUGGESTED_CATEGORY_PRESETS.expense.map((preset) => [preset.name, preset.color]));
const CATEGORIES = (
    [
        { delta: 0, id: "rent", preset: "Rent", spent: 1800 },
        { delta: -20, id: "groceries", preset: "Groceries", spent: 640 },
        { delta: -140, id: "shopping", preset: "Shopping", spent: 280 },
        { delta: -20, id: "dining", preset: "Dining Out", spent: 190 },
        { delta: -10, id: "transport", preset: "Transport", spent: 160 },
        { delta: -20, id: "subscriptions", preset: "Subscriptions", spent: 140 },
    ] as const
).map((category) => ({ ...category, color: PRESET_COLORS.get(category.preset) ?? NEUTRAL_COLOR }));

interface SampleRowProps {
    chip: string;
    detail: string;
    rank: number;
    title: string;
    tone: Tone;
    visual: ReactNode;
}

function SampleRow({ chip, detail, rank, title, tone, visual }: SampleRowProps) {
    return (
        <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 sm:grid-cols-[1.5rem_minmax(0,1fr)_7rem_auto]">
            <span className={`${FIGURE} text-app-label text-muted-foreground`}>{rank}</span>
            <span className="min-w-0">
                <span className="text-app-label block truncate font-medium">{title}</span>
                <span className="text-muted-foreground text-app-caption block truncate">{detail}</span>
            </span>
            <span className="hidden justify-self-end sm:block">{visual}</span>
            <span className="flex justify-end">
                <Pill tone={tone}>{chip}</Pill>
            </span>
        </div>
    );
}

/** A made-up month, shown until the ledger has an entry of its own. */
export function SampleOverview() {
    const { ledger } = useDashboard();
    const { open } = useAccountFlows();
    const copy = useIntlayer("dashboard-insights-overview");
    const fmt = useInsightsFormat(ledger);
    const year = ledger.today.slice(0, 4);
    const february = fmt.longMonth(`${year}-02-15`);
    const versus = copy.kpi.versus({ period: february });
    const total = CATEGORIES.reduce((sum, category) => sum + category.spent, 0);
    const grocery = copy.sample.categories.groceries.value;
    const money = (value: number) => <RollingMoney currency={ledger.currency} value={value} />;
    return (
        <>
            <InsightsBar>
                <Badge dot variant="warning">
                    {copy.sample.badge}
                </Badge>
            </InsightsBar>
            <Tray className="mt-4 min-h-18 flex-row items-center gap-3 py-3 pr-4 pl-5">
                <div className="min-w-0 flex-1">
                    <h2 className={STATEMENT}>{copy.sample.title}</h2>
                    <p className={NOTE}>{copy.sample.line}</p>
                </div>
                <Button onClick={() => open({ kind: "entry" })}>
                    <Glyph icon={Add01Icon} size={16} />
                    {copy.sample.cta}
                </Button>
            </Tray>
            <div className="mt-4">
                <KpiStrip
                    figures={[
                        {
                            foot: (
                                <>
                                    <Change delta={(SPENT - BEFORE) / BEFORE} goodDirection="down" />
                                    <Note>{versus}</Note>
                                </>
                            ),
                            label: copy.kpi.spent,
                            value: money(SPENT),
                        },
                        {
                            foot: (
                                <>
                                    <Change delta={0} />
                                    <Note>{versus}</Note>
                                </>
                            ),
                            label: copy.kpi.income,
                            value: money(INCOME),
                        },
                        {
                            foot: (
                                <>
                                    <Flat>{`${Math.round((KEPT / INCOME) * 100)}%`}</Flat>
                                    <Note>{copy.kpi.ofIncome}</Note>
                                </>
                            ),
                            label: copy.kpi.kept,
                            value: money(KEPT),
                        },
                        {
                            foot: <Note>{copy.kpi.days({ count: String(DAYS) })}</Note>,
                            label: copy.kpi.byDay,
                            value: money(SPENT / DAYS),
                        },
                    ]}
                />
            </div>
            <div className="border-border bg-card rounded-app-xl mt-5 overflow-hidden border">
                <SampleRow
                    chip={fmt.signed(171.52)}
                    detail={
                        copy.findings.over.detail({
                            amount: fmt.amount(171.52),
                            limit: fmt.whole(600),
                            spent: fmt.amount(771.52),
                        }).value
                    }
                    rank={1}
                    title={copy.findings.over.title({ category: grocery, limit: fmt.whole(600) }).value}
                    tone="bad"
                    visual={
                        <Track className="bg-app-strong/40" color="var(--color-destructive)" max={700} value={771.52} />
                    }
                />
                <div className="border-border border-t">
                    <SampleRow
                        chip={fmt.signed(186.77)}
                        detail={
                            copy.findings.biggest.detail({
                                amount: fmt.amount(186.77),
                                category: grocery,
                                date: fmt.date(`${year}-03-28`),
                            }).value
                        }
                        rank={2}
                        title={copy.findings.biggest.title({ name: "Costco" }).value}
                        tone="flat"
                        visual={
                            <svg aria-hidden className="h-7 w-24" preserveAspectRatio="none" viewBox="0 0 96 28">
                                <polyline
                                    fill="none"
                                    points="0,22 16,18 32,20 48,12 64,15 80,6 96,9"
                                    stroke="var(--color-app-muted)"
                                    strokeWidth={1.6}
                                />
                            </svg>
                        }
                    />
                </div>
                <div className="border-border border-t">
                    <SampleRow
                        chip={fmt.signed(KEPT)}
                        detail={
                            copy.findings.kept.detail({ amount: fmt.amount(KEPT), income: fmt.amount(INCOME) }).value
                        }
                        rank={3}
                        title={copy.findings.kept.title({ percent: String(Math.round((KEPT / INCOME) * 100)) }).value}
                        tone="good"
                        visual={
                            <Track
                                className="bg-app-strong/40"
                                color="var(--color-app-income)"
                                max={INCOME}
                                value={KEPT}
                            />
                        }
                    />
                </div>
            </div>
            <div className="mt-5">
                <div className="mb-2 flex items-center gap-3">
                    <h2 className="text-app-title font-semibold">{copy.where.title}</h2>
                    <span className={`${FIGURE} text-app-label ml-auto`}>{fmt.amount(total)}</span>
                </div>
                <div className="grid grid-cols-1 gap-x-8 gap-y-1 sm:grid-cols-2">
                    {CATEGORIES.map((category) => (
                        <div className="text-app-label flex min-w-0 items-center gap-2" key={category.id}>
                            <span
                                aria-hidden
                                className="size-2.5 shrink-0 rounded-xs"
                                style={{ background: category.color }}
                            />
                            <span className="min-w-0 truncate">{copy.sample.categories[category.id]}</span>
                            <span className={`${FIGURE} ml-auto whitespace-nowrap`}>{fmt.amount(category.spent)}</span>
                        </div>
                    ))}
                </div>
            </div>
        </>
    );
}
