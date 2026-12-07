import { createFileRoute } from "@tanstack/react-router";
import { validatePrefix } from "intlayer";

import { downloadResponse } from "@/server/download";

export const Route = createFileRoute("/{-$locale}/download")({
    server: {
        handlers: {
            GET: ({ params, request }) => {
                const { isValid, localePrefix } = validatePrefix(params.locale);
                if (!isValid || localePrefix !== params.locale) {
                    return new Response(null, { status: 404 });
                }
                return downloadResponse(request, params.locale);
            },
        },
    },
});
