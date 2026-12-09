import { localeFromParam } from "@outlayr/shared/i18n";
import { defineMiddleware } from "astro:middleware";
import { defaultLocale, isDeclaredLocale, locales } from "intlayer";

// astro-intlayer falls back to the cookie and Accept-Language on an unprefixed URL; here the URL alone decides.
export const onRequest = defineMiddleware((context, next) => {
    const [, first = ""] = context.url.pathname.replace(/\.html$/u, "").split("/");
    context.locals.intlayer = { availableLocales: locales, defaultLocale, locale: localeFromParam(first) };
    const { locale } = context.params;
    // [...locale] also matches paths that start with something else.
    if (locale !== undefined && !isDeclaredLocale(locale)) {
        return new Response(null, { status: 404 });
    }
    return next();
});
