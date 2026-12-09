import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { SITE_LOCALES, TRANSLATED, publishedLocales, servedPath } from "@outlayr/shared/i18n";
import { expect, it } from "vite-plus/test";

const CONTENT = join(import.meta.dirname, "../../content");
const EXTENSION = /\.(?:mdx|yaml)$/u;
// Folders under content/ with a file per page and language.
const COLLECTIONS = [
    { hub: "/blog/", in: "posts" },
    { hub: "/compare/", in: "compare" },
    { hub: "/countries/", in: "countries" },
    { hub: "/guides/", in: "guides" },
    { hub: "/help/", in: "help" },
] as const;

it.each(COLLECTIONS)("publishes a page of $in in exactly the languages it is written in", ({ hub, in: folder }) => {
    const written = new Map(
        SITE_LOCALES.map((locale) => {
            const directory = join(CONTENT, folder, locale);
            const files = existsSync(directory) ? readdirSync(directory) : [];
            return [locale, new Set(files.map((file) => `${hub}${file.replace(EXTENSION, "")}`))] as const;
        })
    );
    const listed = Object.values(TRANSLATED).flatMap((paths) => [...paths].filter((path) => path.startsWith(hub)));
    for (const page of new Set([...listed, ...[...written.values()].flatMap((pages) => [...pages])])) {
        const inFiles = SITE_LOCALES.filter((locale) => written.get(locale)?.has(page));
        expect(publishedLocales(page), page).toEqual(inFiles);
    }
});

it.each([
    ["/help", "en", "/help"],
    ["/help", "de", "/de/help"],
    ["/help/how-does-apple-pay-logging-work", "pt", "/pt/help/how-does-apple-pay-logging-work"],
    ["/pricing", "fr", "/fr/pricing"],
    ["/guides/budget-planner", "de", "/guides/budget-planner"],
    ["/tools/dolar-hoy-bolivia", "de", "/es/tools/dolar-hoy-bolivia"],
    ["/blog/haushaltsbuch-app", "en", "/de/blog/haushaltsbuch-app"],
    ["/blog/aguinaldo", "pt", "/es/blog/aguinaldo"],
    ["/blog/52-week-savings-challenge", "es", "/es/blog/52-week-savings-challenge"],
    ["/blog/52-week-savings-challenge", "de", "/blog/52-week-savings-challenge"],
    ["/guides/free-open-source-ynab-alternatives", "es", "/guides/free-open-source-ynab-alternatives"],
] as const)("moves %s asked for in %s to %s", (path, locale, served) => {
    expect(servedPath(path, locale)).toBe(served);
});
