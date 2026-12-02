import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vite-plus/test";

const POSTS = join(import.meta.dirname, "../../content/posts");
const ANSWER = /^ {6}answer: (["'])(.*)\1$/gm;
const WORD = /\s+/u;

const LOCALES = ["de", "en", "es", "fr", "pt"] as const;

const KEYWORD = {
    de: "geldfresser im alltag",
    en: "latte factor",
    es: "gastos hormiga",
    fr: "petites dépenses",
    pt: "gastos formiga",
} as const satisfies Record<(typeof LOCALES)[number], string>;

function words(text: string): string[] {
    return text.split(WORD).filter(Boolean);
}

it("keeps the gastos hormiga post's keyword and short FAQ answers", () => {
    for (const locale of LOCALES) {
        const markdown = readFileSync(join(POSTS, locale, "gastos-hormiga.mdx"), "utf-8");
        const title = /^title: (.+)$/m.exec(markdown)?.[1] ?? "";
        const body = markdown.replace(/^---[\s\S]*?---\n/u, "");
        const opening = words(body).slice(0, 100).join(" ").toLocaleLowerCase(locale);
        const answers = [...markdown.matchAll(ANSWER)].map((match) => match[2] ?? "");

        expect(title.toLocaleLowerCase(locale)).toContain(KEYWORD[locale]);
        expect(opening).toContain(KEYWORD[locale]);
        expect(answers).toHaveLength(5);
        expect(markdown.toLocaleLowerCase(locale)).not.toContain("lifetime");
        expect(markdown).not.toContain("79.99");
        expect(markdown).not.toContain("79,99");
        expect(markdown).not.toContain("—");
        expect(markdown).not.toContain("!");
        for (const answer of answers) {
            expect(words(answer).length).toBeLessThan(50);
        }
    }
});
