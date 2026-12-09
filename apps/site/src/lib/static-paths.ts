import { publishedLocales } from "@outlayr/shared/i18n";
import { getPrefix } from "intlayer";

/** The `[...locale]` params of a page in every language that has it. */
export function localeParams(path: string) {
    return publishedLocales(path).map((locale) => ({ locale: getPrefix(locale).localePrefix || undefined }));
}
