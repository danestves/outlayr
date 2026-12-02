import { isPublished, servedPath } from "@outlayr/shared/i18n";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { defaultLocale, getPathWithoutLocale, isDeclaredLocale } from "intlayer";

export const Route = createFileRoute("/{-$locale}")({
    beforeLoad: ({ location, params }) => {
        const { locale } = params;
        if (locale === undefined) {
            return;
        }
        if (!isDeclaredLocale(locale)) {
            throw notFound();
        }
        const path = getPathWithoutLocale(location.pathname);
        const served = servedPath(path, locale);
        // On a full load the request middleware has already moved /en/... to the bare path.
        if ((locale !== defaultLocale && isPublished(path, locale)) || served === location.pathname) {
            return;
        }
        const hash = location.hash ? `#${location.hash}` : "";
        throw redirect({ href: `${served}${location.searchStr}${hash}`, statusCode: 301 });
    },
});
