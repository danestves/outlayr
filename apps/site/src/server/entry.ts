import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

import { createApp } from "astro/app/entrypoint";
import { createRequestFromNodeRequest, writeResponse } from "astro/app/node";

import { canonicalRedirect } from "./canonical";
import { publicFiles } from "./files";
import { SECURITY_HEADERS, countryTiming, fileCacheControl, withScriptNonce } from "./headers";
import { negotiate } from "./markdown";

interface PageHeaders {
    headers: readonly { key: string; value: string }[];
    pathname: string;
}

const CSP = "content-security-policy";
const IMAGE_ENDPOINT = "/_image";

const dist = path.resolve(path.dirname(process.argv[1] ?? "."), "..");
const client = path.join(dist, "client");
const app = createApp();

const pageHeaders: PageHeaders[] = JSON.parse(readFileSync(path.join(dist, "_headers.json"), "utf-8"));
const prerendered = new Map(
    pageHeaders.map(({ headers, pathname }) => [
        pathname,
        headers.find(({ key }) => key.toLowerCase() === CSP)?.value ?? "",
    ])
);

const sendFile = publicFiles(client);

async function renderPage(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    const policy = prerendered.get(pathname);
    const response =
        policy === undefined
            ? await app.render(request, { routeData: app.match(request) })
            : new Response(await readFile(path.join(client, `${pathname}.html`)), {
                  headers: { [CSP]: policy, "content-type": "text/html; charset=utf-8" },
              });
    const pagePolicy = response.headers.get(CSP);
    if (pagePolicy === null) {
        return response;
    }
    const headers = new Headers(response.headers);
    headers.set(CSP, withScriptNonce(pagePolicy));
    return new Response(response.body, { headers, status: response.status, statusText: response.statusText });
}

async function answer(req: IncomingMessage, res: ServerResponse) {
    const request = createRequestFromNodeRequest(req, { allowedDomains: app.getAllowedDomains?.() ?? [] });
    const redirect = canonicalRedirect(request);
    if (redirect) {
        await writeResponse(redirect, res);
        return;
    }
    const { pathname } = new URL(request.url);
    // A file requested before its deploy is live must not be cached as missing. Images are resized at build time only.
    if (fileCacheControl(pathname) || pathname === IMAGE_ENDPOINT) {
        await writeResponse(new Response(null, { headers: { "cache-control": "no-store" }, status: 404 }), res);
        return;
    }
    const response = await negotiate(request, renderPage);
    const timing = countryTiming(request.headers.get("cf-ipcountry"));
    if (timing && response.headers.get("content-type")?.startsWith("text/html")) {
        res.setHeader("server-timing", timing);
    }
    await writeResponse(response, res);
}

async function respond(req: IncomingMessage, res: ServerResponse) {
    try {
        await answer(req, res);
    } catch (error) {
        console.error("Could not answer %s", req.url, error);
        if (!res.headersSent) {
            res.statusCode = 500;
        }
        res.end();
    }
}

const server = createServer((req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
        res.setHeader(name, value);
    }
    const [pathname = "/"] = (req.url ?? "/").split("?");
    if (!sendFile(req, res, pathname)) {
        void respond(req, res);
    }
});

server.listen(Number(process.env.PORT ?? 3000), process.env.HOST);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
        server.close(() => process.exit(0));
        server.closeIdleConnections();
    });
}
