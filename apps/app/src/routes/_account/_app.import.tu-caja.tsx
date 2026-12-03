import { createFileRoute } from "@tanstack/react-router";

import { AppImport } from "@/components/dashboard/import/app/app-import";
import { pageHead } from "@/lib/route-title";

export const Route = createFileRoute("/_account/_app/import/tu-caja")({
    head: pageHead("import"),
    component: TuCajaRoute,
});

function TuCajaRoute() {
    return <AppImport app="tuCaja" />;
}
