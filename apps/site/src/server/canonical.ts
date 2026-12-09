import { isPublished, servedPath } from "@outlayr/shared/i18n";
import { APP_URL } from "@outlayr/shared/urls";
import { defaultLocale, getPathWithoutLocale, isDeclaredLocale, locales } from "intlayer";

import { downloadResponse } from "./download";

const WWW = /^www\./u;
// A path starting with two slashes would redirect to another host.
const REPEATED_SLASHES = /\/{2,}/gu;
const TRAILING_SLASH = /(.)\/+$/u;
// Astro also answers /index.html and /es.html with the page itself, a duplicate under another URL.
const PAGE_FILE = /(?:\/index)?\.html$|\/index$/u;
const APP_PAGE = /^\/(?:app(?:\/|$)|login$|connect$)/u;
const APP_PREFIX = /^\/app/u;
const DEFAULT_PREFIX = new RegExp(`^/${defaultLocale}(?=/|$)`, "u");
const DOWNLOAD = new RegExp(`^(?:/(?<locale>${locales.join("|")}))?/download$`, "u");
const UNLISTED = /^\/(?:blog\/rss\.xml$|fragments\/)/u;
const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);
const MOVED_PATHS = new Map([
    ["/policy", "/privacy"],
    ["/es/guides/expense-tracker-venezuela", "/es/countries/venezuela"],
    ["/guides/expense-tracker-venezuela", "/countries/venezuela"],
]);

function redirect(location: string, status: 301 | 308): Response {
    return new Response(null, { headers: { location }, status });
}

// A page asked for under a language it isn't published in moves to the page that language's readers get.
function publishedPath(path: string): string {
    const [, prefix] = path.split("/");
    if (!isDeclaredLocale(prefix) || prefix === defaultLocale) {
        return path;
    }
    const bare = getPathWithoutLocale(path);
    return isPublished(bare, prefix) || UNLISTED.test(bare) ? path : servedPath(bare, prefix);
}

function canonicalPath(pathname: string): string {
    const lower =
        pathname.toLowerCase().replaceAll(REPEATED_SLASHES, "/").replace(TRAILING_SLASH, "$1").replace(PAGE_FILE, "") ||
        "/";
    // English has no prefix, so /en/... moves to where the English page lives, endpoints included.
    const unprefixed = DEFAULT_PREFIX.test(lower)
        ? servedPath(lower.replace(DEFAULT_PREFIX, "") || "/", defaultLocale)
        : lower;
    const moved = MOVED_PATHS.get(unprefixed) ?? unprefixed;
    return DOWNLOAD.test(moved) ? moved : publishedPath(moved);
}

/** The redirect that moves a request to its canonical URL, or null when it is already there. */
export function canonicalRedirect(request: Request): Response | null {
    const url = new URL(request.url);
    if (APP_PAGE.test(url.pathname)) {
        return redirect(`${APP_URL}${url.pathname.replace(APP_PREFIX, "") || "/"}${url.search}`, 301);
    }
    const host = request.headers.get("host") ?? url.host;
    const insecure = request.headers.get("cf-visitor")?.includes('"scheme":"http"') ?? false;
    const moves = insecure || WWW.test(host);
    const path = canonicalPath(url.pathname);
    if (!moves && path === url.pathname) {
        return null;
    }
    const origin = moves ? `https://${host.replace(WWW, "")}` : "";
    const isSafe = SAFE_METHODS.has(request.method);
    // /download only redirects, so moving /download/ there first would cost a second hop.
    const download = isSafe ? DOWNLOAD.exec(path) : null;
    if (download) {
        return downloadResponse(request, download.groups?.locale, origin);
    }
    // A 301 turns a POST (/en/a2a, /en/mcp) into a GET; 308 keeps the method and body.
    return redirect(`${origin}${path}${url.search}`, isSafe ? 301 : 308);
}
