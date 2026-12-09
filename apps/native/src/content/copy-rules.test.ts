import { describe, expect, it } from "vite-plus/test";

import { CATALOGS, EN } from "../i18n/catalog";
import { SUPPORTED_LANGUAGES } from "../i18n/languages";

// Double braces are Intlayer insertion markers, not `{placeholder}` values.
const PLACEHOLDER = /(?<!\{)\{(\w+)\}(?!\})/gu;
const EXCLAMATION = /[!！]/u;

function placeholders(text: string): string[] {
    return [...text.matchAll(PLACEHOLDER)].map((match) => match[1] as string).sort();
}

describe("copy rules", () => {
    it("uses no exclamation mark in any locale", () => {
        const found = SUPPORTED_LANGUAGES.flatMap((locale) =>
            Object.entries(CATALOGS[locale])
                .filter(([, text]) => EXCLAMATION.test(text))
                .map(([key, text]) => `${locale}:${key} ${text}`)
        );
        expect(found).toStrictEqual([]);
    });

    it("keeps the English placeholders in every locale", () => {
        const found = SUPPORTED_LANGUAGES.flatMap((locale) => {
            const catalog = CATALOGS[locale];
            return Object.entries(EN).flatMap(([key, english]) => {
                const text = catalog[key];
                if (text === undefined || placeholders(text).join(",") === placeholders(english).join(",")) {
                    return [];
                }
                return [
                    `${locale}:${key} expected ${placeholders(english).join(",")} got ${placeholders(text).join(",")}`,
                ];
            });
        });
        expect(found).toStrictEqual([]);
    });
});
