import { createFileRoute } from "@tanstack/react-router";

import { AppImport } from "@/components/dashboard/import/app/app-import";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/import/money-pro")({
    head: pageHead("import"),
    component: MoneyProRoute,
});

function MoneyProRoute() {
    return <AppImport app="moneyPro" />;
}
