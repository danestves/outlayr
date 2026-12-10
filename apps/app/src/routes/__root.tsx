import type { ConvexQueryClient } from "@convex-dev/react-query";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import { startAffiliateTag } from "@outlayr/shared/affiliate";
import { startAnalytics } from "@outlayr/shared/analytics";
import { LANGUAGES } from "@outlayr/shared/i18n";
import { useLayoutMirror, useMirror, useOnMount } from "@outlayr/shared/lifecycle";
import { THEME_SCRIPT, paintTheme, readTheme } from "@outlayr/shared/theme";
import type { DbClient } from "@tanstack/react-db";
import type { QueryClient } from "@tanstack/react-query";
import {
    HeadContent,
    Scripts,
    createRootRouteWithContext,
    rootRouteId,
    useMatch,
    useRouter,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import * as Effect from "effect/Effect";
import { Suspense, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { IntlayerProvider } from "react-intlayer";

import { AppConsentBanner } from "@/components/consent-banner";
import { LostPage } from "@/components/error-page";
import { ENV } from "@/env";
import { acceptedLanguageTags } from "@/lib/accept-language";
import { convexUrlsScript } from "@/lib/convex";
import {
    migrateDashboardLocale,
    readDashboardLocale,
    requestDashboardLocale,
    subscribeDashboardLocale,
} from "@/lib/dashboard-locale";
import { reportPageLoad } from "@/lib/page-load-timing";
import type { Session } from "@/lib/session";

import appCss from "../index.css?url";

const ANALYTICS_TOKEN = import.meta.env.PROD ? ENV.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN : undefined;

const visitorHints = createServerFn({ method: "GET" }).handler(() => ({
    country: getRequestHeader("cf-ipcountry") ?? null,
    languages: acceptedLanguageTags(getRequestHeader("accept-language")),
}));

export const Route = createRootRouteWithContext<{
    convexQueryClient: ConvexQueryClient | undefined;
    dbClient: DbClient;
    queryClient: QueryClient;
    session: Session;
}>()({
    head: () => ({
        links: [
            { href: appCss, rel: "stylesheet" },
            { as: "font", crossOrigin: "anonymous", href: geist, rel: "preload", type: "font/woff2" },
            { href: "/manifest.webmanifest", rel: "manifest" },
            { href: "/favicon.svg", rel: "icon", type: "image/svg+xml" },
            {
                href: "/favicon-light.png",
                media: "(prefers-color-scheme: light)",
                rel: "icon",
                sizes: "96x96",
                type: "image/png",
            },
            {
                href: "/favicon-dark.png",
                media: "(prefers-color-scheme: dark)",
                rel: "icon",
                sizes: "96x96",
                type: "image/png",
            },
            { href: "/apple-touch-icon.png", rel: "apple-touch-icon" },
        ],
        meta: [
            { charSet: "utf-8" },
            { content: "width=device-width, initial-scale=1", name: "viewport" },
            { title: "Outlayr" },
            { content: "noindex", name: "robots" },
            { content: "#ffffff", name: "theme-color" },
        ],
        scripts: [{ children: THEME_SCRIPT }, { children: convexUrlsScript() }],
    }),
    loader: async () => {
        const { country, languages } = await visitorHints();
        return { country, languages, locale: requestDashboardLocale() };
    },
    notFoundComponent: RootLostPage,
    shellComponent: RootDocument,
    staleTime: Number.POSITIVE_INFINITY,
});

// LostPage's dictionary loads with the entry chunk, which nothing awaits before hydration, so the
// boundary keeps the server markup while it arrives.
function RootLostPage() {
    return (
        <Suspense>
            <LostPage />
        </Suspense>
    );
}

function RootDocument({ children }: { children: ReactNode }) {
    const router = useRouter();
    const loaderData = useMatch({ from: rootRouteId, select: (match) => match.loaderData, shouldThrow: false });
    const country = loaderData?.country ?? null;
    const requestLocale = loaderData?.locale ?? requestDashboardLocale();
    const locale = useSyncExternalStore(
        subscribeDashboardLocale,
        () => readDashboardLocale(requestLocale),
        () => requestLocale
    );
    useOnMount(() => {
        migrateDashboardLocale();
        reportPageLoad(router.state.matches.at(-1)?.fullPath ?? "/");
        return startAffiliateTag();
    });
    useMirror([country], () => {
        Effect.runFork(
            startAnalytics(ANALYTICS_TOKEN, country, { cross_subdomain_cookie: false, persistence_name: "app" }).pipe(
                Effect.ignoreCause
            )
        );
    });
    // A hydration that falls back to a client render strips what THEME_SCRIPT stamped on <html>.
    useLayoutMirror([], () => {
        document.documentElement.classList.add("js");
        paintTheme(readTheme());
    });
    return (
        <html lang={LANGUAGES[locale].lang} suppressHydrationWarning>
            <head>
                {/* THEME_SCRIPT rewrites the first theme-color meta before hydration, so this one stays first. */}
                <meta
                    content="#131209"
                    media="(prefers-color-scheme: dark)"
                    name="theme-color"
                    suppressHydrationWarning
                />
                <HeadContent />
            </head>
            <body className="flex min-h-dvh flex-col">
                <IntlayerProvider locale={locale}>
                    <div className="flex-1">{children}</div>
                    <AppConsentBanner />
                </IntlayerProvider>
                <Scripts />
            </body>
        </html>
    );
}
