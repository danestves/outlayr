import { createFileRoute } from "@tanstack/react-router";

import { asServed, withoutOneTimeToken } from "@/lib/account";
import { authServer } from "@/lib/auth-server";
import { apiError, asJsonError } from "@/server/api-error";

export const Route = createFileRoute("/api/auth/$")({
    server: {
        handlers: {
            // Any other method would fall through to the HTML page renderer.
            ANY: () => apiError("method_not_allowed"),
            GET: async ({ request }) =>
                asJsonError(withoutOneTimeToken(await authServer().handler(await asServed(request)))),
            POST: async ({ request }) =>
                asJsonError(withoutOneTimeToken(await authServer().handler(await asServed(request)))),
        },
    },
});
