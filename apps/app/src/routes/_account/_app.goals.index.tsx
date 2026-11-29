import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { GoalsScreen } from "@/components/dashboard/goals/goals-screen";
import { goalsSearch, patched } from "@/components/dashboard/goals/search";
import type { GoalsPatch } from "@/components/dashboard/goals/search";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/goals/")({
    component: Goals,
    head: pageHead("goals"),
    validateSearch: goalsSearch,
});

function Goals() {
    const search = Route.useSearch();
    const navigate = useNavigate();
    const setSearch = (patch: GoalsPatch, options?: { replace?: boolean }) =>
        navigate({ replace: options?.replace, resetScroll: false, search: (prev) => patched(prev, patch), to: "." });
    return <GoalsScreen search={search} setSearch={setSearch} />;
}
