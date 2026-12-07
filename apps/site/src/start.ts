import { servedPath } from "@outlayr/shared/i18n";
import { APP_URL } from "@outlayr/shared/urls";
import { redirect } from "@tanstack/react-router";
import { createMiddleware, createStart } from "@tanstack/react-start";
import { defaultLocale, locales } from "intlayer";

import { downloadResponse } from "@/server/download";

const WWW = /^www\./u;
const TRAILING_SLASH = /(.)\/+$/u;
const SERVER_FN_PREFIX = "/_serverFn/";
const APP_PAGE = /^\/(?:app(?:\/|$)|login$|connect$)/u;
const APP_PREFIX = /^\/app/u;
const DEFAULT_PREFIX = new RegExp(`^/${defaultLocale}(?=/|$)`, "u");
const DOWNLOAD = new RegExp(`^(?:/(?<locale>${locales.join("|")}))?/download$`, "u");
const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);
const ANALYTICS_ORIGIN = "https://relay.tryoutlayr.com";
const MOVED_PATHS = new Map([
    ["/policy", "/privacy"],
    ["/es/guides/expense-tracker-venezuela", "/es/countries/venezuela"],
    ["/guides/expense-tracker-venezuela", "/countries/venezuela"],
]);

function contentSecurityPolicy(nonce: string) {
    return [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' ${ANALYTICS_ORIGIN}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self'",
        `connect-src 'self' ${ANALYTICS_ORIGIN}`,
        "frame-ancestors 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
    ].join("; ");
}

const scriptNonce = createMiddleware().server(async ({ next: render }) => {
    const nonce = crypto.randomUUID();
    const result = await render({ context: { nonce } });
    result.response.headers.set("content-security-policy", contentSecurityPolicy(nonce));
    return result;
});

const canonicalUrl = createMiddleware().server(({ next, request }) => {
    const url = new URL(request.url);
    if (APP_PAGE.test(url.pathname)) {
        throw redirect({
            href: `${APP_URL}${url.pathname.replace(APP_PREFIX, "") || "/"}${url.search}`,
            statusCode: 301,
        });
    }
    const host = request.headers.get("host") ?? url.host;
    const insecure = request.headers.get("cf-visitor")?.includes('"scheme":"http"') ?? false;
    const lower = url.pathname.toLowerCase().replace(TRAILING_SLASH, "$1");
    // English has no prefix, so /en/... moves to where the English page lives, server routes included.
    const unprefixed = DEFAULT_PREFIX.test(lower)
        ? servedPath(lower.replace(DEFAULT_PREFIX, "") || "/", defaultLocale)
        : lower;
    const canonicalPath = MOVED_PATHS.get(unprefixed) ?? unprefixed;
    const path = url.pathname.startsWith(SERVER_FN_PREFIX) ? url.pathname : canonicalPath;
    if (!insecure && !WWW.test(host) && path === url.pathname) {
        return next();
    }
    const origin = insecure || WWW.test(host) ? `https://${host.replace(WWW, "")}` : "";
    const isSafe = SAFE_METHODS.has(request.method);
    // /download only redirects, so moving /download/ there first would cost a second hop.
    const download = isSafe ? DOWNLOAD.exec(path) : null;
    if (download) {
        return downloadResponse(request, download.groups?.locale, origin);
    }
    // A 301 turns a POST (/en/a2a, /en/mcp) into a GET; 308 keeps the method and body.
    const statusCode = isSafe ? 301 : 308;
    throw redirect({ href: `${origin}${path}${url.search}`, statusCode });
});

export const startInstance = createStart(() => ({ requestMiddleware: [scriptNonce, canonicalUrl] }));

declare module "@tanstack/react-router" {
    interface Register {
        config: typeof startInstance;
    }
}
