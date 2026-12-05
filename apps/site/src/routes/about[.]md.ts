import { createFileRoute } from "@tanstack/react-router";

import { fillPrices } from "@/lib/price-text";

import aboutTemplate from "../../content/about.md?raw";

const body = fillPrices(aboutTemplate);

export const Route = createFileRoute("/about.md")({
    server: {
        handlers: {
            GET: () =>
                new Response(body, {
                    headers: {
                        "access-control-allow-origin": "*",
                        "cache-control": "public, max-age=3600",
                        "content-type": "text/markdown; charset=utf-8",
                    },
                }),
        },
    },
});
