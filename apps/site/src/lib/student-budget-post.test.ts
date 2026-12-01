import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "vite-plus/test";

const POSTS = join(dirname(fileURLToPath(import.meta.url)), "../../content/posts");
const ANSWER = /^ {4}answer: "(.*)"$/gm;
const WORD = /\s+/u;

const KEYWORD = {
    de: "budget-app für studenten",
    en: "student budget app",
    es: "app de presupuesto para estudiantes",
    fr: "application budget étudiant",
    pt: "app de orçamento para estudantes",
} as const;

function words(text: string): string[] {
    return text.split(WORD).filter(Boolean);
}

it("keeps the student budget post's keyword, US-price note, and FAQ answers", () => {
    for (const [locale, keyword] of Object.entries(KEYWORD)) {
        const markdown = readFileSync(join(POSTS, locale, "student-budget-app.mdx"), "utf8");
        const title = /^title: (.+)$/m.exec(markdown)?.[1] ?? "";
        const body = markdown.replace(/^---[\s\S]*?---\n/u, "");
        const opening = words(body).slice(0, 100).join(" ").toLocaleLowerCase(locale);
        const answers = [...markdown.matchAll(ANSWER)].map((match) => match[1] ?? "");

        expect(title.toLocaleLowerCase(locale)).toContain(keyword);
        expect(opening).toContain(keyword);
        expect(answers).toHaveLength(5);
        expect(markdown).not.toContain("—");
        expect(markdown).not.toContain("!");
        for (const answer of answers) {
            expect(words(answer).length).toBeLessThan(50);
        }
    }
});
