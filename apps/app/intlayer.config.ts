import { Locales } from "intlayer";
import type { IntlayerConfig } from "intlayer";

const config: IntlayerConfig = {
    dictionary: {
        importMode: "dynamic",
    },
    internationalization: {
        defaultLocale: Locales.ENGLISH,
        locales: [
            Locales.ENGLISH,
            Locales.GERMAN,
            Locales.SPANISH,
            Locales.SPANISH_SPAIN,
            Locales.FRENCH,
            Locales.PORTUGUESE,
            Locales.PORTUGUESE_PORTUGAL,
            Locales.ITALIAN,
            Locales.DUTCH,
            Locales.JAPANESE,
            Locales.KOREAN,
        ],
        requiredLocales: [
            Locales.ENGLISH,
            Locales.GERMAN,
            Locales.SPANISH,
            Locales.FRENCH,
            Locales.PORTUGUESE,
            Locales.ITALIAN,
            Locales.DUTCH,
            Locales.JAPANESE,
            Locales.KOREAN,
        ],
        strictMode: "strict",
    },
    routing: {
        enableProxy: false,
        mode: "no-prefix",
        // Dynamic dictionaries preload the locale read from here, so it must be the cookie the server renders from.
        storage: { maxAge: 60 * 60 * 24 * 365, name: "outlayr-locale", path: "/", sameSite: "lax", type: "cookie" },
    },
};

export default config;
