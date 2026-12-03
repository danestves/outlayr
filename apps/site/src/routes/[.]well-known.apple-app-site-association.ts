import { createFileRoute } from "@tanstack/react-router";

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

export const Route = createFileRoute("/.well-known/apple-app-site-association")({
    server: {
        handlers: {
            GET: () =>
                Response.json(association, {
                    headers: { "cache-control": "public, max-age=3600" },
                }),
        },
    },
});
