import { localePrefix, publishedLocales } from "@outlayr/shared/i18n";

/** The `[...locale]` params of a page in every language that has it. */
export function localeParams(path: string) {
    return publishedLocales(path).map((locale) => ({ locale: localePrefix(locale) || undefined }));
}
