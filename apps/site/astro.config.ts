import { createHash } from "node:crypto";

import { satteri } from "@astrojs/markdown-satteri";
import mdx from "@astrojs/mdx";
import node from "@astrojs/node";
import preact from "@astrojs/preact";
import { THEME_SCRIPT } from "@outlayr/shared/theme";
import { SITE_URL } from "@outlayr/shared/urls";
import tailwindcss from "@tailwindcss/vite";
import { varlockVitePlugin } from "@varlock/vite-integration";
import type { AstroIntegration } from "astro";
import { defineConfig } from "astro/config";
import type { Plugin } from "vite";

import { buildOutput } from "./scripts/build-output";
import { PRELOAD_SCREEN } from "./src/lib/preload-screen";

const ANALYTICS_ORIGIN = "https://relay.tryoutlayr.com";
const AFFILIATE_ORIGIN = "https://go.klibon.com";
const NATIVE_PACKAGES = ["@resvg/resvg-js", "sharp"];

function siteServer(): AstroIntegration {
    const adapter = node({ mode: "standalone", staticHeaders: true });
    return {
        ...adapter,
        hooks: {
            ...adapter.hooks,
            "astro:config:done": (options) =>
                adapter.hooks["astro:config:done"]?.({
                    ...options,
                    setAdapter: (settings) =>
                        options.setAdapter({
                            ...settings,
                            serverEntrypoint: new URL("src/server/entry.ts", import.meta.url),
                        }),
                }),
        },
    };
}

// Packages that import React must pass through Vite, or Node loads the real React next to Preact.
const REACT_PACKAGES = ["@hugeicons/react"];

function bundledPackages(): Plugin {
    return {
        name: "outlayr:bundled-packages",
        configEnvironment: (name, _config, { command }) => {
            if (name === "client") {
                return;
            }
            return command === "build" && name === "ssr"
                ? { resolve: { external: NATIVE_PACKAGES, noExternal: true } }
                : { resolve: { noExternal: REACT_PACKAGES } };
        },
    };
}

// The browser reads its copy from the page, so no dictionary ships in a script.
function browserCopy(): Plugin {
    return {
        applyToEnvironment: (environment) => environment.name === "client",
        enforce: "pre",
        name: "outlayr:browser-copy",
        resolveId: {
            filter: { id: /^@\/lib\/copy$/u },
            handler: () => new URL("src/lib/copy.browser.ts", import.meta.url).pathname,
        },
    };
}

// Vite's dev server styles pages inline, which the policy forbids.
function noCspInDev(): AstroIntegration {
    return {
        hooks: {
            "astro:config:setup": ({ command, updateConfig }) => {
                if (command === "dev") {
                    updateConfig({ security: { csp: false } });
                }
            },
        },
        name: "outlayr:no-csp-in-dev",
    };
}

// The app screens the site draws, each alone, on the dev server only.
function replicaViewer(): AstroIntegration {
    return {
        hooks: {
            "astro:config:setup": ({ command, injectRoute }) => {
                if (command === "dev") {
                    injectRoute({
                        entrypoint: new URL("src/dev/replicas.astro", import.meta.url),
                        pattern: "/replicas",
                    });
                }
            },
        },
        name: "outlayr:replica-viewer",
    };
}

export default defineConfig({
    adapter: siteServer(),
    build: { assets: "assets", format: "file", inlineStylesheets: "never" },
    integrations: [preact({ compat: true }), mdx(), buildOutput(), noCspInDev(), replicaViewer()],
    markdown: { processor: satteri({ features: { smartPunctuation: false } }), syntaxHighlight: false },
    prefetch: { defaultStrategy: "hover", prefetchAll: true },
    security: {
        allowedDomains: [{ hostname: "**.tryoutlayr.com" }, { hostname: "tryoutlayr.com" }],
        csp: {
            directives: [
                "default-src 'self'",
                `img-src 'self' data: ${AFFILIATE_ORIGIN}`,
                "font-src 'self'",
                `connect-src 'self' ${ANALYTICS_ORIGIN} ${AFFILIATE_ORIGIN}`,
                "frame-ancestors 'self'",
                "base-uri 'self'",
                "form-action 'self'",
                "object-src 'none'",
            ],
            scriptDirective: {
                hashes: [THEME_SCRIPT, PRELOAD_SCREEN].map(
                    (script) => `sha256-${createHash("sha256").update(script).digest("base64")}` as const
                ),
                resources: ["'self'", ANALYTICS_ORIGIN, AFFILIATE_ORIGIN],
            },
            styleDirective: { resources: ["'self'", { kind: "attribute", resource: "'unsafe-inline'" }] },
        },
    },
    server: { port: 3001 },
    session: false,
    site: SITE_URL,
    trailingSlash: "never",
    vite: {
        plugins: [
            bundledPackages(),
            browserCopy(),
            tailwindcss(),
            varlockVitePlugin({ ssrInjectMode: "resolved-env" }),
        ],
    },
});
