import { LEDGER_MCP_ORIGIN } from "@outlayr/shared/urls";
import type { APIRoute } from "astro";

export const prerender = false;

export const GET: APIRoute = () =>
    new Response(null, {
        headers: {
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=3600",
            location: `${LEDGER_MCP_ORIGIN}/.well-known/oauth-authorization-server`,
        },
        status: 302,
    });
