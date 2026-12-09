import type { APIRoute } from "astro";

import { fillPrices } from "@/lib/price-text";

import pricingTemplate from "../../content/pricing.md?raw";

export const prerender = false;

const body = fillPrices(pricingTemplate);

export const GET: APIRoute = () =>
    new Response(body, {
        headers: {
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=3600",
            "content-type": "text/markdown; charset=utf-8",
        },
    });
