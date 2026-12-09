import { LANGUAGES } from "@outlayr/shared/i18n";

import { useLocale } from "@/lib/intlayer";

export function useNumbers() {
    const { locale } = useLocale();
    const { lang } = LANGUAGES[locale];
    return {
        count: new Intl.NumberFormat(lang),
        delta: new Intl.NumberFormat(lang, { signDisplay: "exceptZero" }),
        lang,
        money: new Intl.NumberFormat(lang, { currency: "USD", maximumFractionDigits: 0, style: "currency" }),
    };
}
