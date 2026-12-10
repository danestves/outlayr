import { LANGUAGES, isPublished, localizedPath, publishedLocales } from "@outlayr/shared/i18n";

import { useCopy, useLocale } from "@/lib/copy";

import { SELECT } from "./select";

export function LanguageSwitch({ path }: { path: string }) {
    const { footer } = useCopy("site");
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
                        value={localizedPath(isPublished(path, option) ? path : "/", option)}
                    >
                        {LANGUAGES[option].name}
                    </option>
                ))}
            </select>
        </label>
    );
}
