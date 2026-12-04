import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { DebtsPending } from "@/components/dashboard/debts/debts-pending";
import { DebtsScreen } from "@/components/dashboard/debts/debts-screen";
import { debtsSearch, patched } from "@/components/dashboard/debts/search";
import type { DebtsPatch } from "@/components/dashboard/debts/search";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/debts/")({
    component: Debts,
    head: pageHead("debts"),
    pendingComponent: DebtsPending,
    pendingMinMs: 0,
    pendingMs: 0,
    validateSearch: debtsSearch,
});

function Debts() {
    const search = Route.useSearch();
    const navigate = useNavigate();
    const setSearch = (patch: DebtsPatch, options?: { replace?: boolean }) =>
        navigate({ replace: options?.replace, resetScroll: false, search: (prev) => patched(prev, patch), to: "." });
    return <DebtsScreen search={search} setSearch={setSearch} />;
}
