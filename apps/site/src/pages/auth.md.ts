import { LEDGER_MCP_ORIGIN } from "@outlayr/shared/urls";
import type { APIRoute } from "astro";

import authMd from "../../content/auth.md?raw";

export const prerender = false;

const body = authMd.replaceAll("{origin}", LEDGER_MCP_ORIGIN);

export const GET: APIRoute = () =>
    new Response(body, {
        headers: {
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=3600",
            "content-type": "text/markdown; charset=utf-8",
        },
    });
