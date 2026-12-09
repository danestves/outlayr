import { createFileRoute } from "@tanstack/react-router";

import { asServed, withoutOneTimeToken } from "@/lib/account";
import { authServer } from "@/lib/auth-server";
import { asJsonError } from "@/server/api-error";

export const Route = createFileRoute("/api/auth/$")({
    server: {
        handlers: {
            GET: async ({ request }) =>
                asJsonError(withoutOneTimeToken(await authServer().handler(await asServed(request)))),
            POST: async ({ request }) =>
                asJsonError(withoutOneTimeToken(await authServer().handler(await asServed(request)))),
        },
    },
});
