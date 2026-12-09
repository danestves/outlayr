import { LANGUAGES, isPublished, publishedLocales } from "@outlayr/shared/i18n";
import { getLocalizedUrl } from "intlayer";

import { useIntlayer, useLocale } from "@/lib/intlayer";

import { SELECT } from "./select";

export function LanguageSwitch({ path }: { path: string }) {
    const { footer } = useIntlayer("site");
    const { locale } = useLocale();
    return (
        <label className="relative">
            <span className="sr-only">{footer.language}</span>
            <select autoComplete="off" className={SELECT} data-language-select>
                {publishedLocales("/").map((option) => (
                    <option
                        key={option}
                        lang={LANGUAGES[option].lang}
                        selected={option === locale}
                        value={getLocalizedUrl(isPublished(path, option) ? path : "/", option)}
                    >
                        {LANGUAGES[option].name}
                    </option>
                ))}
            </select>
        </label>
    );
}
