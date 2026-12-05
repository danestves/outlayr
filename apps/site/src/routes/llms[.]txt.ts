import { createFileRoute } from "@tanstack/react-router";

import { llmsTxt } from "@/lib/llms-txt";

export const Route = createFileRoute("/llms.txt")({
    server: {
        handlers: {
            GET: () =>
                new Response(llmsTxt, {
                    headers: {
                        "access-control-allow-origin": "*",
                        "cache-control": "public, max-age=3600",
                        "content-type": "text/plain; charset=utf-8",
                    },
                }),
        },
    },
});
