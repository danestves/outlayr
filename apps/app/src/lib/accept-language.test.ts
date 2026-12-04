import { describe, expect, it } from "vite-plus/test";

import { acceptedLanguageTags, matchAcceptLanguage } from "./accept-language";

const LOCALES = ["en", "de", "es", "es-ES", "fr", "pt", "pt-PT"] as const;

describe("acceptedLanguageTags", () => {
    it("returns the tags by quality, then header order, skipping what it cannot parse", () => {
        expect(acceptedLanguageTags("es-VE,es;q=0.9,fr-CA;q=0.8")).toStrictEqual(["es-ve", "es", "fr-ca"]);
        expect(acceptedLanguageTags("de;q=0.4, es;q=0.8")).toStrictEqual(["es", "de"]);
        expect(acceptedLanguageTags("*, not a tag")).toStrictEqual([]);
        expect(acceptedLanguageTags(undefined)).toStrictEqual([]);
        expect(acceptedLanguageTags("es-MX;q=0.8,es-VE;q=2,es-CO;q=1oops")).toStrictEqual(["es-mx"]);
    });
});

describe("matchAcceptLanguage", () => {
    it("matches a region tag by its language", () => {
        expect(matchAcceptLanguage("es-VE", LOCALES)).toBe("es");
        expect(matchAcceptLanguage("pt-BR", LOCALES)).toBe("pt");
        expect(matchAcceptLanguage("fr-CA,fr;q=0.9", LOCALES)).toBe("fr");
    });

    it("keeps an exact region the app declares", () => {
        expect(matchAcceptLanguage("es-ES,es;q=0.9", LOCALES)).toBe("es-ES");
        expect(matchAcceptLanguage("pt-PT", LOCALES)).toBe("pt-PT");
        expect(matchAcceptLanguage("PT-pt,pt;q=0.8", LOCALES)).toBe("pt-PT");
    });

    it("takes the highest quality the app declares", () => {
        expect(matchAcceptLanguage("ja, es;q=0.8, en;q=0.6", LOCALES)).toBe("es");
        expect(matchAcceptLanguage("en;q=0.4, de;q=0.9", LOCALES)).toBe("de");
    });

    it("ignores a wildcard and an empty header", () => {
        expect(matchAcceptLanguage("*", LOCALES)).toBeNull();
        expect(matchAcceptLanguage("", LOCALES)).toBeNull();
        expect(matchAcceptLanguage(undefined, LOCALES)).toBeNull();
    });

    it("ignores a language the app does not declare", () => {
        expect(matchAcceptLanguage("it-IT,it;q=0.9", LOCALES)).toBeNull();
    });
});
