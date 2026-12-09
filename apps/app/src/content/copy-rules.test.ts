import { describe, expect, it } from "vite-plus/test";

const PLACEHOLDER = /(?<!\{)\{(\w+)\}(?!\})/gu;
// A locale may drop a repeated subject ("Así pasa a Saldadas"), so Intlayer insertions compare as a set.
const INSERTION = /\{\{(\w+)\}\}/gu;
const EXCLAMATION = /[!！]/u;
const SECOND_PERSON = { ja: "あなた", ko: "당신" } as const;

interface ContentModule {
    content: Record<string, unknown>;
}

interface TranslationNode {
    nodeType?: string;
    translation?: Record<string, unknown>;
}

interface Entry {
    file: string;
    key: string;
    translations: Record<string, string>;
}

const MODULES = import.meta.glob<ContentModule>("./*.content.ts", { eager: true, import: "default" });

function collect(): Entry[] {
    const entries: Entry[] = [];
    for (const [file, module] of Object.entries(MODULES)) {
        visit(entries, file.replace(/^\.\//, ""), "", module.content);
    }
    return entries;
}

function visit(entries: Entry[], file: string, prefix: string, value: unknown): void {
    if (value === null || typeof value !== "object") {
        return;
    }
    const node = value as TranslationNode;
    if (node.nodeType === "translation" && node.translation) {
        const translations: Record<string, string> = {};
        for (const [locale, text] of Object.entries(node.translation)) {
            if (typeof text === "string") {
                translations[locale] = text;
            }
        }
        entries.push({ file, key: prefix, translations });
        return;
    }
    for (const [name, child] of Object.entries(value)) {
        visit(entries, file, prefix ? `${prefix}.${name}` : name, child);
    }
}

function placeholders(text: string): string {
    const values = [...text.matchAll(PLACEHOLDER)].map((match) => match[1] as string).sort();
    const insertions = [...new Set([...text.matchAll(INSERTION)].map((match) => match[1] as string))].sort();
    return `${values.join(",")} {{${insertions.join(",")}}}`;
}

const ENTRIES = collect();

describe("copy rules", () => {
    it("uses no exclamation mark in any locale", () => {
        const found = ENTRIES.flatMap(({ file, key, translations }) =>
            Object.entries(translations)
                .filter(([, text]) => EXCLAMATION.test(text))
                .map(([locale, text]) => `${file}:${key} [${locale}] ${text}`)
        );
        expect(found).toStrictEqual([]);
    });

    it.each(Object.entries(SECOND_PERSON))("never uses the second-person pronoun in %s", (locale, pronoun) => {
        const found = ENTRIES.flatMap(({ file, key, translations }) => {
            const text = translations[locale];
            return text?.includes(pronoun) ? [`${file}:${key} [${locale}] ${text}`] : [];
        });
        expect(found).toStrictEqual([]);
    });

    it("keeps the English placeholders in every locale", () => {
        const found = ENTRIES.flatMap(({ file, key, translations }) => {
            const english = translations.en;
            if (english === undefined) {
                return [];
            }
            return Object.entries(translations).flatMap(([locale, text]) =>
                placeholders(text) === placeholders(english)
                    ? []
                    : [`${file}:${key} [${locale}] expected ${placeholders(english)} got ${placeholders(text)}`]
            );
        });
        expect(found).toStrictEqual([]);
    });
});
