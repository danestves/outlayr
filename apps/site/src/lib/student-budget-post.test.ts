import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vite-plus/test";

const POSTS = join(import.meta.dirname, "../../content/posts");
const ANSWER = /^ {6}answer: "(.*)"$/gm;
const WORD = /\s+/u;

const LOCALES = ["de", "en", "es", "fr", "pt"] as const;

const KEYWORD = {
    de: "budget-app für studenten",
    en: "student budget app",
    es: "app de presupuesto para estudiantes",
    fr: "application budget étudiant",
    pt: "app de orçamento para estudantes",
} as const satisfies Record<(typeof LOCALES)[number], string>;

const EXAMPLE = {
    de: "Zum Beispiel",
    en: "For example",
    es: "Por ejemplo",
    fr: "Par exemple",
    pt: "Por exemplo",
} as const;

const REFUND = {
    de: "4.800 US-Dollar",
    en: "$4,800",
    es: "US$4,800",
    fr: "4 800 $US",
    pt: "US$ 4.800",
} as const;

function words(text: string): string[] {
    return text.split(WORD).filter(Boolean);
}

it("keeps the student budget post's keyword, example label, and FAQ answers", () => {
    for (const locale of LOCALES) {
        const markdown = readFileSync(join(POSTS, locale, "student-budget-app.mdx"), "utf-8");
        const title = /^title: (.+)$/m.exec(markdown)?.[1] ?? "";
        const body = markdown.replace(/^---[\s\S]*?---\n/u, "");
        const opening = words(body).slice(0, 100).join(" ").toLocaleLowerCase(locale);
        const answers = [...markdown.matchAll(ANSWER)].map((match) => match[1] ?? "");

        expect(title.toLocaleLowerCase(locale)).toContain(KEYWORD[locale]);
        expect(opening).toContain(KEYWORD[locale]);
        expect(answers).toHaveLength(5);
        expect(markdown).toContain(EXAMPLE[locale]);
        expect(markdown).toContain(REFUND[locale]);
        expect(markdown).not.toContain("—");
        expect(markdown).not.toContain("!");
        for (const answer of answers) {
            expect(words(answer).length).toBeLessThan(50);
        }
    }
});

const ENGLISH_FAQ = [
    "The best free budget app is one with a free plan that never expires and works without your bank. Goodbudget and EveryDollar have free versions with no end date, and Outlayr's tracker is free. YNAB is free for one year if you're enrolled, then costs $109 a year.",
    "No. Most student budget apps let you type purchases in yourself. Outlayr works without a bank; linking is optional, only for US and Canadian banks, and goes through Stripe, so Outlayr never sees your bank login.",
    "YNAB's college offer gives one free year, and its FAQ says you can't get a second one. After that it's $14.99 a month or $109 a year. Export your data before the year ends if you plan to switch apps.",
    "Divide it by the months it has to cover, and pay rent and other fixed costs first. For example, a $4,800 refund over four months is $1,200 a month. Keep the rest in savings and move one month's share at a time.",
    "Agree on the split first, then record what each person owes. In Outlayr you can track money lent or borrowed, and with Pro you can share a profile with up to five roommates, who don't need Pro themselves.",
] as const;

it("keeps the approved English FAQ wording", () => {
    const markdown = readFileSync(join(POSTS, "en", "student-budget-app.mdx"), "utf-8");
    const answers = [...markdown.matchAll(ANSWER)].map((match) => match[1] ?? "");
    expect(answers).toEqual([...ENGLISH_FAQ]);
});
