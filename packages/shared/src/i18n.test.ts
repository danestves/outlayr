import { expect, test } from "vite-plus/test";

import { localizedPath, sitePageUrl } from "./i18n";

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
