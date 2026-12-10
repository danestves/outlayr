import { expect, test } from "vite-plus/test";

import { localizedPath, pathWithoutLocale, sitePageUrl } from "./i18n";

test.each([
    ["/", "en", "https://tryoutlayr.com/"],
    ["/", "es", "https://tryoutlayr.com/es"],
    ["/terms", "es", "https://tryoutlayr.com/es/terms"],
    ["/privacy#ai", "fr", "https://tryoutlayr.com/fr/privacy#ai"],
    ["/guides/budget-planner", "pt", "https://tryoutlayr.com/guides/budget-planner"],
] as const)("links %s in %s to %s", (path, locale, url) => {
    expect(sitePageUrl(path, locale)).toBe(url);
});

test.each([
    ["/", "es", "/es"],
    ["/", "en", "/"],
    ["/es/terms", "fr", "/fr/terms"],
    ["/es", "en", "/"],
    ["/blog/", "de", "/de/blog"],
    ["/pricing?plan=pro#faq", "pt", "/pt/pricing?plan=pro#faq"],
    ["https://tryoutlayr.com/es/terms", "en", "https://tryoutlayr.com/terms"],
] as const)("moves %s under %s as %s", (path, locale, localized) => {
    expect(localizedPath(path, locale)).toBe(localized);
});

// hreflang alternates and canonical redirects are built from this.
test.each([
    ["/es", "/"],
    ["/es/", "/"],
    ["/fr/terms/", "/terms"],
    ["/esperanto", "/esperanto"],
    ["/de/pricing?plan=pro#faq", "/pricing?plan=pro#faq"],
    ["https://tryoutlayr.com/pt/blog", "https://tryoutlayr.com/blog"],
    ["//cdn.example.com/es/x", "//cdn.example.com/es/x"],
    ["mailto:hi@tryoutlayr.com", "mailto:hi@tryoutlayr.com"],
] as const)("strips the locale from %s as %s", (url, stripped) => {
    expect(pathWithoutLocale(url)).toBe(stripped);
});
