import { isSiteLocale, localeFromParam } from "@outlayr/shared/i18n";
import { defineMiddleware } from "astro:middleware";

import { inLocale } from "@/lib/copy";

// The URL alone decides the language: no cookie, no Accept-Language.
export const onRequest = defineMiddleware((context, next) => {
    const [, first = ""] = context.url.pathname.replace(/\.html$/u, "").split("/");
    const { locale } = context.params;
    // [...locale] also matches paths that start with something else.
    if (locale !== undefined && !isSiteLocale(locale)) {
        return new Response(null, { status: 404 });
    }
    return inLocale(localeFromParam(first), next);
});
