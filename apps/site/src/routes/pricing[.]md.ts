import { createFileRoute } from "@tanstack/react-router";

import { fillPrices } from "@/lib/price-text";

import pricingTemplate from "../../content/pricing.md?raw";

const body = fillPrices(pricingTemplate);

export const Route = createFileRoute("/pricing.md")({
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
