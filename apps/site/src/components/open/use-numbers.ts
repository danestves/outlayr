import { LANGUAGES, localeFromParam } from "@outlayr/shared/i18n";
import { useLocale } from "react-intlayer";

export function useNumbers() {
    const { locale } = useLocale();
    const { lang } = LANGUAGES[localeFromParam(locale)];
    return {
        count: new Intl.NumberFormat(lang),
        delta: new Intl.NumberFormat(lang, { signDisplay: "exceptZero" }),
        lang,
        money: new Intl.NumberFormat(lang, { currency: "USD", maximumFractionDigits: 0, style: "currency" }),
    };
}
