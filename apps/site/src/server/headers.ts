import path from "node:path";

export const SECURITY_HEADERS = {
    "cross-origin-opener-policy": "same-origin",
    "permissions-policy": "camera=(), geolocation=(), microphone=()",
    "referrer-policy": "strict-origin-when-cross-origin",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "x-content-type-options": "nosniff",
    "x-frame-options": "SAMEORIGIN",
} as const;

const AN_HOUR = "public, max-age=3600";
const A_DAY = "public, max-age=86400";
const A_YEAR = "public, max-age=31536000";

const FILE_CACHE: readonly (readonly [prefix: string, cacheControl: string])[] = [
    // Every file under /assets is content-hashed, so a URL never changes meaning.
    ["/assets/", `${A_YEAR}, immutable`],
    ["/badges/", A_YEAR],
    ["/media/logos/", A_YEAR],
    ["/apple-touch-icon.png", A_DAY],
    ["/brand-kit/", A_DAY],
    ["/favicon", A_DAY],
    ["/og/", A_DAY],
    ["/previews/", A_DAY],
    ["/templates/", A_DAY],
    ["/robots.txt", AN_HOUR],
    ["/screens/", A_DAY],
];

const FEED = /\/blog\/rss\.xml$/u;

const FILE_TYPES = new Map([
    [".css", "text/css; charset=utf-8"],
    [".js", "text/javascript; charset=utf-8"],
    [".json", "application/json"],
    [".svg", "image/svg+xml"],
    [".txt", "text/plain; charset=utf-8"],
    [".xml", "application/xml; charset=utf-8"],
]);

/** The type of a file that has compressed copies, whose own names would say "br" or "gz". */
export function fileType(pathname: string): string | undefined {
    return FEED.test(pathname) ? "application/rss+xml; charset=utf-8" : FILE_TYPES.get(path.extname(pathname));
}

export function fileCacheControl(pathname: string): string | undefined {
    return FEED.test(pathname) ? AN_HOUR : FILE_CACHE.find(([prefix]) => pathname.startsWith(prefix))?.[1];
}

const SCRIPT_SRC = /script-src /u;

// Cloudflare stamps the scripts it injects at the edge with the nonce it finds in this header.
export function withScriptNonce(policy: string): string {
    return policy.replace(SCRIPT_SRC, `script-src 'nonce-${crypto.randomUUID()}' `);
}

const COUNTRY = /^[A-Z]{2}$/u;

// Prerendered pages can't carry the visitor's country, so the browser reads it from the navigation's Server-Timing.
export function countryTiming(country: string | null): string | undefined {
    return country && COUNTRY.test(country) ? `geo;desc="${country}"` : undefined;
}
