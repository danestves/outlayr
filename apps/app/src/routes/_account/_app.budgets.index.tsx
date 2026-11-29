import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { BudgetsScreen } from "@/components/dashboard/budgets/budgets-screen";
import { budgetsSearch, patched } from "@/components/dashboard/budgets/search";
import type { BudgetsPatch } from "@/components/dashboard/budgets/search";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/budgets/")({
    component: Budgets,
    head: pageHead("budgets"),
    validateSearch: budgetsSearch,
});

function Budgets() {
    const search = Route.useSearch();
    const navigate = useNavigate();
    const setSearch = (patch: BudgetsPatch, options?: { replace?: boolean }) =>
        navigate({ replace: options?.replace, resetScroll: false, search: (prev) => patched(prev, patch), to: "." });
    return <BudgetsScreen search={search} setSearch={setSearch} />;
}
