import type { APIRoute } from "astro";

export const prerender = false;

// Plaid's OAuth banks return on this universal link; the app handles every path under /plaid/oauth.
const association = {
    applinks: {
        details: [
            {
                appIDs: ["8ZB3YXDU7V.com.tryoutlayr.app"],
                components: [{ "/": "/plaid/oauth*" }],
            },
        ],
    },
};

export const GET: APIRoute = () =>
    Response.json(association, {
        headers: { "cache-control": "public, max-age=3600" },
    });
