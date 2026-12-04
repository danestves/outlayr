import { useMatch } from "@tanstack/react-router";
import { useMemo } from "react";
import { useIntlayer, useLocale } from "react-intlayer";

const ENGLISH = "en-US";
const SPANISH = "es";
const NO_HINTS: NumberHints = { country: null, languages: [] };
const ASCII_REGION = /^[A-Za-z]{2}$/;
const REGIONAL_FALLBACK = new Map([
    ["es", "es-419"],
    ["fr", "fr-FR"],
    ["de", "de-DE"],
    ["it", "it-IT"],
    ["ja", "ja-JP"],
    ["ko", "ko-KR"],
    ["nl", "nl-NL"],
    ["pt", "pt-BR"],
]);

export interface NumberHints {
    country: string | null;
    languages: readonly string[];
}

const hasData = (tag: string): boolean => {
    try {
        return new Intl.NumberFormat(tag).resolvedOptions().locale === tag;
    } catch {
        return false;
    }
};

const regional = (language: string, region: string | undefined): string | null => {
    if (region === undefined || !ASCII_REGION.test(region)) {
        return null;
    }
    const tag = `${language}-${region.toUpperCase()}`;
    return hasData(tag) ? tag : null;
};

const regionOf = (tag: string, language: string): string | undefined => {
    try {
        const locale = new Intl.Locale(tag);
        return locale.language === language ? locale.region : undefined;
    } catch {
        return undefined;
    }
};

export function numberLocale(language: string, hints: NumberHints): string {
    if (language.includes("-")) {
        return language;
    }
    if (language === "en") {
        return ENGLISH;
    }
    // Only Spanish splits its decimal mark by country; de-CH and fr-CH group marks also differ between runtimes.
    if (language !== SPANISH) {
        return REGIONAL_FALLBACK.get(language) ?? ENGLISH;
    }
    const byCountry = regional(language, hints.country ?? undefined);
    if (byCountry !== null) {
        return byCountry;
    }
    for (const tag of hints.languages) {
        const byLanguage = regional(language, regionOf(tag, language));
        if (byLanguage !== null) {
            return byLanguage;
        }
    }
    return REGIONAL_FALLBACK.get(language) ?? ENGLISH;
}

export function useNumberLocale(): string {
    const { locale: language } = useLocale();
    const { country, languages } =
        useMatch({ from: "__root__", select: (match) => match.loaderData, shouldThrow: false }) ?? NO_HINTS;
    // The hints come from the request, so the server and client render the same marks.
    return useMemo(() => numberLocale(language, { country, languages }), [country, language, languages]);
}

export function useExchangeLocale(): { amountIn: (name: string) => string } {
    const text = useIntlayer("exchange");
    return useMemo(() => ({ amountIn: (name: string) => text.amountIn({ name }).value }), [text]);
}
