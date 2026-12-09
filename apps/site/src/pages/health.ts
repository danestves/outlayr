import type { APIRoute } from "astro";

const HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex" };

const healthy = () => Response.json({ app: "site", status: "ok" }, { headers: HEADERS });

export const prerender = false;

export const GET: APIRoute = healthy;

export const HEAD: APIRoute = () => new Response(null, { headers: HEADERS });
