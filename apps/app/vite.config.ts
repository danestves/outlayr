import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { redact } from "@tanstack/redact/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { intlayer } from "vite-intlayer";
import { defineConfig } from "vite-plus";

const SECURITY_HEADERS = {
    // A signed-in page carries the visitor's whole ledger in its HTML, so no cache may keep one.
    "cache-control": "private, no-store",
    "content-security-policy": "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
    "permissions-policy": "camera=(), geolocation=(), microphone=(self)",
    "referrer-policy": "strict-origin-when-cross-origin",
    "strict-transport-security": "max-age=31536000",
    "x-content-type-options": "nosniff",
};
const UNFRAMEABLE = {
    headers: {
        ...SECURITY_HEADERS,
        "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    },
};
const A_DAY = { headers: { "cache-control": "public, max-age=86400" } };
const PUBLIC_FILE_RULES = {
    // Every file under /assets is content-hashed by Vite, so a URL never changes meaning.
    "/assets/**": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
    "/apple-touch-icon.png": A_DAY,
    "/favicon-dark.png": A_DAY,
    "/favicon-light.png": A_DAY,
    "/favicon.ico": A_DAY,
    "/favicon.svg": A_DAY,
    "/manifest.webmanifest": A_DAY,
    "/robots.txt": A_DAY,
    "/sitemap.xml": A_DAY,
};

export default defineConfig({
    plugins: [
        varlockVitePlugin({ ssrInjectMode: "resolved-env" }),
        tailwindcss(),
        intlayer(),
        tanstackStart({
            router: {
                codeSplittingOptions: {
                    // routeTree.gen imports every route file, so anything left unsplit lands in the entry chunk.
                    // `_app` keeps pendingComponent in its chunk so the Suspense inside it catches its first load.
                    splitBehavior: ({ routeId }) =>
                        routeId === "/_account/_app"
                            ? [["component"], ["loader"], ["errorComponent"], ["notFoundComponent"]]
                            : [
                                  ["component"],
                                  ["loader"],
                                  ["pendingComponent"],
                                  ["errorComponent"],
                                  ["notFoundComponent"],
                              ],
                },
            },
        }),
        nitro({
            routeRules: {
                "/**": { headers: SECURITY_HEADERS },
                "/connect": UNFRAMEABLE,
                "/login": UNFRAMEABLE,
                // The photo route sets its own cache-control, which the rule above would overwrite. h3 resets
                // any inherited rule set to false, but types that only for cache, redirect and proxy.
                // @ts-expect-error -- see above.
                "/photos/**": { headers: false },
                ...PUBLIC_FILE_RULES,
            },
            // A file requested before its deploy is live would 404 with these cache headers, and Cloudflare keeps it.
            routes: Object.fromEntries(
                Object.keys(PUBLIC_FILE_RULES).map((path) => [path, "./src/server/missing-asset.ts"])
            ),
        }),
        viteReact(),
        // Babel, not the `compiler` option's Rust port, so this is the compiler apps/native runs. Client only:
        // a server render runs each component once, so a memo cache there is pure cost.
        babel({ presets: [reactCompilerPreset()] }),
        redact(),
    ],
    resolve: {
        tsconfigPaths: true,
    },
    server: {
        port: 3002,
    },
    ssr: {
        // Redact can only swap the React imports of server dependencies Vite bundles.
        noExternal: true,
        // CommonJS without React, which the dev SSR module runner cannot evaluate inline.
        external: ["@opentelemetry/semantic-conventions"],
    },
});
