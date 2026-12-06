import { LANGUAGES, isPublished, publishedLocales } from "@outlayr/shared/i18n";
import { useLocation } from "@tanstack/react-router";
import { getLocalizedUrl, getPathWithoutLocale } from "intlayer";
import { useIntlayer, useLocale } from "react-intlayer";

import { SELECT } from "./select";

export function LanguageSwitch() {
    const { footer } = useIntlayer("site");
    const { locale } = useLocale();
    const path = getPathWithoutLocale(useLocation({ select: (location) => location.pathname }));
    const options = publishedLocales("/");

    return (
        <label className="relative">
            <span className="sr-only">{footer.language}</span>
            <select
                className={SELECT}
                onChange={(event) => {
                    const choice = options.find((option) => option === event.target.value);
                    if (choice) {
                        window.location.assign(getLocalizedUrl(isPublished(path, choice) ? path : "/", choice));
                    }
                }}
                value={locale}
            >
                {options.map((option) => (
                    <option key={option} lang={LANGUAGES[option].lang} value={option}>
                        {LANGUAGES[option].name}
                    </option>
                ))}
            </select>
        </label>
    );
}
