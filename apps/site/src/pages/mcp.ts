import type { APIRoute } from "astro";

import { server } from "@/lib/mcp";

export const prerender = false;

export const GET: APIRoute = ({ request }) => server.fetch(request);

export const POST: APIRoute = ({ request }) => server.fetch(request);

export const DELETE: APIRoute = ({ request }) => server.fetch(request);
