import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import PieChartIcon from "@hugeicons/core-free-icons/PieChartIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link } from "@tanstack/react-router";
import { Button } from "panelui-web/button";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { useIntlayer } from "react-intlayer";

import { useBudgetFlows } from "@/components/dashboard/budgets/flow-context";
import { useDashboard } from "@/components/dashboard/shell/dashboard";
import { spendSeries } from "@/lib/dashboard-series";
import type { CategoryBudget } from "@/lib/dashboard-series";
import type { BudgetTarget } from "@/lib/dashboard-series-ledger";
import { useDisplayFormat } from "@/lib/ledger-settings";
import { viewTransition } from "@/lib/motion";

import { CardFrame } from "./card-frame";
import { Empty } from "./empty";
import { useCategoryName, useWholeMoney } from "./format";
import { budgetRows, rangeBudgets } from "./model";
import type { SetupState } from "./model";

const ROWS_SHOWN = 5;
const PERCENT = 100;
const METER = "mt-1.5 block h-[3px] overflow-hidden rounded-full bg-app-fill";

function BudgetRow({ category, standing }: { category: BudgetTarget; standing: CategoryBudget }) {
    const { filters, ledger, setFilters } = useDashboard();
    const { panel: copy } = useIntlayer("dashboard-home");
    const categoryName = useCategoryName();
    const { money } = useDisplayFormat();
    const { whole } = useWholeMoney(ledger.currency);
    const name = categoryName(category);
    const dimmed = filters.categories.length > 0 && !filters.categories.includes(category.topId);
    const over = standing.overBudget;
    const percent = Math.min(PERCENT, Math.round((standing.spent / Math.max(standing.effectiveLimit, 1)) * PERCENT));
    return (
        <button
            className={`block w-full py-2 text-start ${dimmed ? "opacity-40" : ""}`}
            onClick={() => setFilters({ category: category.topId })}
            type="button"
        >
            <span className="flex items-baseline gap-2">
                <span className="text-app-label min-w-0 flex-1 truncate font-medium">{name}</span>
                <span className="dash-figure text-muted-foreground text-app-label whitespace-nowrap">
                    <b className={`font-medium ${over ? "text-app-spend" : "text-foreground"}`}>
                        {whole(standing.spent)}
                    </b>
                    {" / "}
                    {whole(standing.effectiveLimit)}
                </span>
            </span>
            {over ? (
                <span className="text-app-spend text-app-caption mt-0.5 block">
                    {copy.overAmount({ amount: money(-standing.remaining, ledger.currency) })}
                </span>
            ) : null}
            <span className={METER}>
                <span
                    className={`block h-full rounded-full ${over ? "bg-app-spend" : "bg-app-ink"}`}
                    style={{ width: `${percent}%` }}
                />
            </span>
        </button>
    );
}

function NoBudgets({ setup }: { setup: SetupState | null }) {
    const { filters, ledger } = useDashboard();
    const { panel: copy, setup: setupCopy } = useIntlayer("dashboard-home");
    const categoryName = useCategoryName();
    const { open } = useBudgetFlows();
    const biggest = useMemo(() => {
        if (setup) {
            return setup.firstSpendTopId ? ledger.categories.get(setup.firstSpendTopId) : undefined;
        }
        const { categories } = spendSeries(ledger, filters.range, { accounts: filters.accounts, category: null });
        const [top] = categories.toSorted((a, b) => b.total - a.total);
        return top ? ledger.categories.get(top.id) : undefined;
    }, [filters.accounts, filters.range, ledger, setup]);
    let line: ReactNode = copy.budgetsEmptyLine;
    if (biggest) {
        line = setup
            ? setupCopy.budgetFirstSpend({ name: categoryName(biggest) })
            : copy.budgetBiggest({ name: categoryName(biggest) });
    }
    return (
        <CardFrame highlighted={setup?.step === "budget"} title={copy.budgets}>
            <Empty
                action={
                    <Button
                        onClick={() => open({ categoryId: biggest?.id ?? null, kind: "new" })}
                        variant={!setup || setup.step === "budget" ? "default" : "outline"}
                    >
                        <HugeiconsIcon icon={Add01Icon} strokeWidth={2} />
                        {setupCopy.addBudget}
                    </Button>
                }
                icon={PieChartIcon}
                line={line}
                title={copy.budgetsEmptyTitle}
            />
        </CardFrame>
    );
}

export function Budgets({ setup }: { setup: SetupState | null }) {
    const { filters, ledger } = useDashboard();
    const { panel: copy } = useIntlayer("dashboard-home");
    const { whole } = useWholeMoney(ledger.currency);
    const { left, limit, over, rows } = useMemo(
        () => budgetRows(ledger, rangeBudgets(ledger, filters.range)),
        [filters.range, ledger]
    );
    if (rows.length === 0) {
        return <NoBudgets setup={setup} />;
    }
    return (
        <CardFrame
            action={
                <span className="text-muted-foreground text-app-label whitespace-nowrap">
                    <b className="text-foreground font-medium">
                        {copy.onTrackCount({ count: rows.length - over, total: rows.length })}
                    </b>{" "}
                    {copy.onTrackLabel}
                </span>
            }
            footer={
                <>
                    <span className="text-muted-foreground text-app-label">
                        {left < 0 ? copy.budgetOverTotal : copy.budgetLeft}
                    </span>
                    <span className={`dash-figure font-medium ${left < 0 ? "text-app-spend" : ""}`}>
                        {whole(Math.abs(left))}
                    </span>
                    <span className="text-muted-foreground text-app-label">
                        {copy.of} {whole(limit)}
                    </span>
                    <Button
                        className="[&_svg]:text-muted-foreground ms-auto gap-1.5"
                        nativeButton={false}
                        render={<Link to="/budgets" viewTransition={viewTransition("push-left")} />}
                        size="sm"
                        variant="outline"
                    >
                        {copy.details}
                        <HugeiconsIcon icon={ArrowUpRight01Icon} strokeWidth={1.5} />
                    </Button>
                </>
            }
            title={copy.budgets}
        >
            <div className="px-4 pt-0.5 pb-1">
                {rows.slice(0, ROWS_SHOWN).map(({ category, standing }) => (
                    <BudgetRow category={category} key={category.id} standing={standing} />
                ))}
            </div>
        </CardFrame>
    );
}
