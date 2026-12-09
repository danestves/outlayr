import type { APIRoute } from "astro";

import { llmsFull } from "@/lib/llms";

export const prerender = false;

export const GET: APIRoute = async () =>
    new Response(await llmsFull(), {
        headers: {
            "cache-control": "public, max-age=3600",
            "content-type": "text/plain; charset=utf-8",
        },
    });
