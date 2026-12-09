import ArrowLeft02Icon from "@hugeicons/core-free-icons/ArrowLeft02Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { Table } from "panelui-web/table";
import { useMemo, useState } from "react";
import { useIntlayer } from "react-intlayer";

import { Glyph } from "@/components/dashboard/accounts/glyph";
import { Empty } from "@/components/dashboard/home/empty";
import { useCategoryName } from "@/components/dashboard/home/format";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { PageBar } from "@/components/dashboard/shell/page-bar";
import { MerchantTile } from "@/components/ledger/tiles";
import { NEUTRAL_COLOR } from "@/lib/dashboard-series-ledger";
import { periodKindOf } from "@/lib/dashboard-series-period";
import { viewTransition } from "@/lib/motion";

import { PeriodStepper } from "../bar";
import { OTHER_COLOR } from "../flow";
import { useInsightsFormat } from "../format";
import { Card, Change } from "../parts";
import { foldTail } from "./layout";
import { drillOf } from "./model";
import type { Drill as DrillModel } from "./model";
import { Sankey } from "./sankey";
import type { ChartNode } from "./sankey";
import { Strip } from "./strip";
import type { Cell } from "./strip";

const PERCENT = 100;
// A long span can hold every entry in the category.
const PAGE = 15;
const HUB_COLOR = "var(--color-muted-foreground)";
const percent = (share: number) => `${Math.round(share * PERCENT)}%`;

type Fmt = ReturnType<typeof useInsightsFormat>;

function useDrill(categoryId: string) {
    const { filters, ledger } = useDashboard();
    const { accounts, span } = filters;
    const categoryName = useCategoryName();
    const category = ledger.categories.get(categoryId);
    return {
        color: category?.color ?? NEUTRAL_COLOR,
        drill: useMemo(
            () =>
                drillOf(
                    ledger,
                    span,
                    { accounts },
                    categoryId,
                    accounts.length === 0 && (periodKindOf(span.key) ?? "month") === "month"
                ),
            [accounts, categoryId, ledger, span]
        ),
        name: category ? categoryName(category) : "",
    };
}

function useCells(drill: DrillModel, fmt: Fmt): Cell[] {
    const copy = useIntlayer("dashboard-insights-flow");
    const { budget, ofIncome, prior, spent, versus } = drill;
    const cells: Cell[] = [{ label: copy.drill.spent, value: fmt.amount(spent) }];
    if (ofIncome !== null) {
        cells.push({ label: copy.drill.ofIncome, value: percent(ofIncome) });
    }
    if (versus) {
        cells.push({
            badge: <Change delta={versus.delta} goodDirection="down" />,
            label: copy.drill.versus({ period: fmt.spanShort(prior) }),
            value: fmt.signed(versus.amount),
        });
    }
    if (budget) {
        const over = budget.overBudget;
        const amount = fmt.amount(Math.abs(over ? spent - budget.effectiveLimit : budget.remaining));
        cells.push({
            label: copy.budget({ amount: fmt.whole(budget.effectiveLimit) }),
            tone: over ? "spend" : undefined,
            value: (over ? copy.drill.over : copy.drill.under)({ amount }),
        });
    }
    return cells;
}

function Header({ categoryId, name }: { categoryId: string; name: string }) {
    const { filters } = useDashboard();
    const copy = useIntlayer("dashboard-insights-flow");
    const { tabs } = useIntlayer("dashboard-insights-bar");
    return (
        <header className="border-border -mx-4 border-b px-4 sm:-mx-6 sm:px-6">
            <PageBar
                leading={
                    <>
                        <Button
                            aria-label={copy.back.value}
                            nativeButton={false}
                            render={
                                <Link
                                    viewTransition={viewTransition("push-left", { back: true })}
                                    search={(prev) => ({ accounts: prev.accounts, period: prev.period })}
                                    to="/insights/cash-flow"
                                />
                            }
                            size="icon-sm"
                            variant="outline"
                        >
                            <Glyph icon={ArrowLeft02Icon} size={16} />
                        </Button>
                        <span className="text-muted-foreground text-app-label font-medium">{tabs.cashFlow}</span>
                        <Glyph className="text-muted-foreground -mx-px" icon={ArrowRight01Icon} size={16} />
                    </>
                }
                title={name}
            >
                <div className="ml-auto flex items-center gap-2">
                    <PeriodStepper span={filters.span} />
                    <Button
                        className="ml-0.5 h-7.5 px-2.5"
                        nativeButton={false}
                        render={
                            <Link
                                viewTransition={viewTransition("push-left")}
                                params={{ categoryId }}
                                to="/settings/categories/$categoryId"
                            />
                        }
                        size="sm"
                        variant="outline"
                    >
                        {copy.drill.open}
                        <Glyph icon={ArrowUpRight01Icon} size={16} />
                    </Button>
                </div>
            </PageBar>
        </header>
    );
}

function Entries({ categoryId, drill }: { categoryId: string; drill: DrillModel }) {
    const { filters, ledger } = useDashboard();
    const { span } = filters;
    const copy = useIntlayer("dashboard-insights-flow").drill;
    const fmt = useInsightsFormat(ledger);
    const last = ledger.today < span.to ? ledger.today : span.to;
    const count = drill.entries.length;
    const [shown, setShown] = useState(PAGE);
    return (
        <Card
            action={
                <Button
                    nativeButton={false}
                    render={
                        <Link
                            viewTransition={viewTransition("push-left")}
                            search={(prev) => ({
                                accounts: prev.accounts,
                                category: categoryId,
                                from: span.from,
                                to: last,
                            })}
                            to="/transactions"
                        />
                    }
                    className="my-px h-7.5 px-2.5"
                    size="sm"
                    variant="outline"
                >
                    {copy.seeAll}
                    <Glyph icon={ArrowUpRight01Icon} size={16} />
                </Button>
            }
            footer={
                shown < count ? (
                    <Button onClick={() => setShown(shown + PAGE)} size="sm" variant="outline">
                        {copy.showMore}
                    </Button>
                ) : null
            }
            panelClassName="min-h-0 flex-initial! overflow-y-auto p-0"
            title={count === 1 ? copy.entry : copy.entries({ count: String(count) })}
        >
            <Table framed maxHeight="none">
                <Table.Header className="in-data-[sticky]:bg-card">
                    <Table.Row>
                        <Table.Head>{copy.merchant}</Table.Head>
                        <Table.Head>{copy.date}</Table.Head>
                        <Table.Head align="end">{copy.amount}</Table.Head>
                    </Table.Row>
                </Table.Header>
                <Table.Body>
                    {drill.entries.slice(0, shown).map((entry) => (
                        <Table.Row key={entry.id}>
                            <Table.Cell>
                                <span className="flex items-center gap-2.5 font-medium">
                                    <MerchantTile name={entry.merchant} size="lg" />
                                    <span className="min-w-0 truncate">{entry.merchant}</span>
                                </span>
                            </Table.Cell>
                            <Table.Cell className="dash-figure text-muted-foreground">{fmt.date(entry.day)}</Table.Cell>
                            <Table.Cell align="end" className="dash-figure">
                                {fmt.amount(-entry.amount)}
                            </Table.Cell>
                        </Table.Row>
                    ))}
                    <Table.Row className="bg-muted/40 font-semibold">
                        <Table.Cell>{copy.total}</Table.Cell>
                        <Table.Cell />
                        <Table.Cell align="end" className="dash-figure">
                            {fmt.amount(-drill.spent)}
                        </Table.Cell>
                    </Table.Row>
                </Table.Body>
            </Table>
        </Card>
    );
}

export function Drill({ categoryId }: { categoryId: string }) {
    const { filters, ledger } = useDashboard();
    const { span } = filters;
    const copy = useIntlayer("dashboard-insights-flow");
    const fmt = useInsightsFormat(ledger);
    const { color, drill, name } = useDrill(categoryId);
    const cells = useCells(drill, fmt);
    const [active, setActive] = useState<string | null>(null);
    const whole = fmt.amount(drill.spent);
    const sources: ChartNode[] = [
        {
            amount: drill.spent,
            categoryId: null,
            color: HUB_COLOR,
            id: "income",
            label: "",
            name: copy.hub.income.value,
            note: whole,
            ribbon: color,
            tip: {
                rows:
                    drill.ofIncome === null ? [] : [{ label: copy.tip.ofIncome.value, value: percent(drill.ofIncome) }],
                title: copy.tip.toCategory({ from: copy.hub.income.value, to: name }).value,
                value: whole,
            },
            tone: "category",
        },
    ];
    const targets = drill.merchants.map((merchant): ChartNode => ({
        amount: merchant.amount,
        categoryId: null,
        color,
        id: `merchant:${merchant.name}`,
        label: merchant.name,
        name: merchant.name,
        note: `${fmt.amount(merchant.amount)} · ${percent(merchant.share)}`,
        tip: {
            rows: [
                { label: copy.drill.ofCategory({ category: name }).value, value: percent(merchant.share) },
                { label: copy.tip.entries.value, value: String(merchant.count) },
            ],
            title: copy.tip.toCategory({ from: name, to: merchant.name }).value,
            value: fmt.amount(merchant.amount),
        },
        tone: "category",
    }));
    const drawn = foldTail(targets, (amount): ChartNode => ({
        amount,
        categoryId: null,
        color: OTHER_COLOR,
        id: "other",
        label: "",
        name: copy.other.value,
        note: fmt.amount(amount),
        tip: { rows: [], title: copy.other.value, value: fmt.amount(amount) },
        tone: "other",
    }));
    return (
        <>
            <Header categoryId={categoryId} name={name} />
            <div className="mt-4">
                <Strip cells={cells} />
            </div>
            {drill.spent === 0 ? (
                <Card className="mt-4 xl:h-188" title={copy.chart}>
                    <Empty
                        body={copy.drill.empty({ category: name, span: fmt.spanName(span) })}
                        kind="panel"
                        title={copy.drill.emptyTitle({ category: name })}
                    />
                </Card>
            ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 xl:h-188 xl:grid-cols-[minmax(0,1fr)_480px]">
                    <Card
                        action={
                            <span className="dash-figure text-muted-foreground text-app-label font-normal">
                                {copy.drill.of({ amount: whole })}
                            </span>
                        }
                        className="min-h-140"
                        panelClassName="relative overflow-hidden p-0"
                        title={copy.chart}
                    >
                        <Sankey
                            active={active}
                            drawnOn={false}
                            hub={{ color, label: name, note: whole }}
                            label={copy.drill.chartLabel({ category: name }).value}
                            mode="drill"
                            onActive={setActive}
                            sources={sources}
                            targets={drawn}
                        />
                    </Card>
                    <Entries
                        categoryId={categoryId}
                        drill={drill}
                        key={[categoryId, span.from, span.to, ...filters.accounts].join(":")}
                    />
                </div>
            )}
        </>
    );
}
