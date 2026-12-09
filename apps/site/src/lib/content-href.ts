import type { Locale } from "@outlayr/shared/i18n";

import { localizedHref } from "@/components/localized-link";

// A file such as a template download is served as is, so it has no localized path.
const FILE = /\.[a-z\d]+$/iu;

export function contentHref(href: string, locale: Locale): string {
    const leavesSite = !href.startsWith("/") || href.startsWith("//");
    return leavesSite || FILE.test(href) ? href : localizedHref(href, locale);
}
