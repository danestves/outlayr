import { isPublished, localeFromParam, servedPath } from "@outlayr/shared/i18n";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getPathWithoutLocale, validatePrefix } from "intlayer";

export const Route = createFileRoute("/{-$locale}")({
    beforeLoad: ({ location, params }) => {
        const { isValid, localePrefix } = validatePrefix(params.locale);
        if (!isValid) {
            throw notFound();
        }
        const path = getPathWithoutLocale(location.pathname);
        const locale = localeFromParam(params.locale);
        // English has no prefix, so /en/... moves to the bare path too.
        if (localePrefix !== params.locale || !isPublished(path, locale)) {
            throw redirect({ href: `${servedPath(path, locale)}${location.searchStr}`, statusCode: 301 });
        }
    },
});
