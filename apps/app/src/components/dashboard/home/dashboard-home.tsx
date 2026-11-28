import { useMemo } from "react";

import { BudgetFlowsProvider } from "@/components/dashboard/budgets/budget-flows";
import { useDashboard } from "@/components/dashboard/shell/dashboard";

import { Budgets } from "./budgets";
import { HomeHeader } from "./header";
import { SpentHero } from "./hero";
import { KpiGroup } from "./kpi-group";
import { setupState } from "./model";
import { viewRows } from "./rows";
import { SetupHero } from "./setup";
import { Transactions } from "./transactions";
import { Upcoming } from "./upcoming";

export function DashboardHome() {
    const { filters, ledger } = useDashboard();
    const setup = useMemo(() => setupState(ledger), [ledger]);
    // A category filter narrows what's listed, not whether the period has anything in it.
    const quiet = useMemo(
        () =>
            setup === null &&
            viewRows(ledger, { accounts: filters.accounts, categories: [], period: filters.range }, "newest").length ===
                0,
        [filters.accounts, filters.range, ledger, setup]
    );
    return (
        <BudgetFlowsProvider>
            <main className="@container min-w-0 px-4 pb-5 sm:px-6">
                <HomeHeader quiet={quiet} setup={setup} />
                {setup ? <SetupHero setup={setup} /> : <KpiGroup quiet={quiet} />}
                <SpentHero quiet={quiet} setup={setup} />
                <div className="mt-4 grid grid-cols-1 items-start gap-4 @4xl:grid-cols-3">
                    <Transactions quiet={quiet} setup={setup} />
                    <div className="flex min-w-0 flex-col gap-4">
                        <Budgets setup={setup} />
                        <Upcoming />
                    </div>
                </div>
            </main>
        </BudgetFlowsProvider>
    );
}
