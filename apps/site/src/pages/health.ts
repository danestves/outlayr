import type { APIRoute } from "astro";

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex" };

// The deploy workflow waits for its own commit here before it pings IndexNow.
const healthy = () =>
    Response.json({ app: "site", revision: process.env.SITE_REVISION ?? null, status: "ok" }, { headers: HEADERS });

export const prerender = false;

export const GET: APIRoute = healthy;

export const HEAD: APIRoute = () => new Response(null, { headers: HEADERS });
