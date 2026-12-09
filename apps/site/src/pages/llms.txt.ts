import type { APIRoute } from "astro";

import { llmsTxt } from "@/lib/llms-txt";

export const prerender = false;

export const GET: APIRoute = () =>
    new Response(llmsTxt, {
        headers: {
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=3600",
            "content-type": "text/plain; charset=utf-8",
        },
    });
