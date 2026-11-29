import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { OverviewScreen } from "@/components/dashboard/insights/overview/screen";
import { overviewSearch } from "@/components/dashboard/insights/overview/search";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/insights/")({
    head: pageHead("insights"),
    component: Overview,
    validateSearch: overviewSearch,
});

function Overview() {
    const search = Route.useSearch();
    const navigate = useNavigate();
    const setFinding = (id: string | null) =>
        navigate({
            resetScroll: false,
            search: (prev) => ({ ...prev, finding: id ?? undefined }),
            to: ".",
        });
    return <OverviewScreen finding={search.finding ?? null} setFinding={setFinding} />;
}
