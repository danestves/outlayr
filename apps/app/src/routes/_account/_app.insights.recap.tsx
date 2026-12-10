import { createFileRoute } from "@tanstack/react-router";

import { RecapScreen } from "@/components/dashboard/insights/recap/screen";
import { offerAsked, recapSearch } from "@/components/dashboard/insights/recap/search";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/insights/recap")({
    head: pageHead("recap"),
    component: Recap,
    validateSearch: recapSearch,
});

function Recap() {
    const search = Route.useSearch();
    return <RecapScreen offer={offerAsked(search)} />;
}
