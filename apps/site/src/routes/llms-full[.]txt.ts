import { createFileRoute } from "@tanstack/react-router";

import { llmsFull } from "@/lib/llms";

export const Route = createFileRoute("/llms-full.txt")({
    server: {
        handlers: {
            GET: () =>
                new Response(llmsFull(), {
                    headers: {
                        "cache-control": "public, max-age=3600",
                        "content-type": "text/plain; charset=utf-8",
                    },
                }),
        },
    },
});
