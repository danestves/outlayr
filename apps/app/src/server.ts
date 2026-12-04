import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { serverTimingEntry } from "@/lib/server-timing";

const MODULE_PRELOAD = /rel=modulepreload/gu;
const SERVER_ERROR = 500;
const FALLBACK_HTML = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Outlayr</title><body style="font-family:system-ui;max-width:400px;margin:20vh auto;padding:0 16px"><h1 style="font-size:20px">Something went wrong</h1><p>Reload the page to try again.</p></body></html>`;

// Start answers an SSR crash with a bare JSON 500, which a browser would show as raw text.
const lostDocument = (request: Request, response: Response) =>
    response.status >= SERVER_ERROR &&
    (request.headers.get("accept")?.includes("text/html") ?? false) &&
    !(response.headers.get("content-type")?.startsWith("text/html") ?? false);

export default createServerEntry({
    async fetch(request) {
        const start = performance.now();
        const response = await handler.fetch(request, { responseLinkHeader: true });
        if (lostDocument(request, response)) {
            return new Response(FALLBACK_HTML, {
                headers: { "cache-control": "no-store", "content-type": "text/html; charset=utf-8" },
                status: response.status,
            });
        }
        // A redirect's headers are immutable, so the response is rebuilt on a copy.
        const headers = new Headers(response.headers);
        const link = headers.get("link");
        if (link) {
            // Cloudflare sends these as a 103 Early Hints on the next visit, but only for preload and preconnect.
            headers.set("link", link.replaceAll(MODULE_PRELOAD, "rel=preload; crossorigin"));
        }
        headers.append("server-timing", serverTimingEntry("total", performance.now() - start));
        return new Response(response.body, { headers, status: response.status, statusText: response.statusText });
    },
});
