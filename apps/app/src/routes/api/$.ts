import { createFileRoute } from "@tanstack/react-router";

import { apiError } from "@/server/api-error";

// Without this, an unknown /api path falls through to the HTML 404 page.
export const Route = createFileRoute("/api/$")({
    server: { handlers: { ANY: () => apiError("not_found") } },
});
