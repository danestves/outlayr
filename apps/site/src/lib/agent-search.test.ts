import { expect, it } from "vite-plus/test";

import { buildIndex, formatResults, queryTerms, search, splitSections } from "./agent-search";

const BASE = "https://tryoutlayr.com";

function page(path: string, title: string, markdown: string) {
    return splitSections(`${BASE}${path}`, title, markdown);
}

it("folds accents and case, so a query typed without them still matches", () => {
    const index = buildIndex(
        page("/es/guides/budget-planner", "Planifica", "## Categorías\n\nUn presupuesto por categoría.")
    );

    expect(queryTerms("CATEGORIAS presupuesto presupuesto")).toEqual(["categorias", "presupuesto"]);
    expect(search(index, "categoria", 10).map((hit) => hit.heading)).toEqual(["Categorías"]);
});

it("matches a word's short endings but not a longer word that starts the same way", () => {
    const index = buildIndex([
        ...page("/a", "A", "## Planning\n\nTwo budgets and budgeting each month."),
        ...page("/b", "B", "## Wallet\n\nWallet by BudgetBakers syncs banks."),
        ...page("/c", "C", "## Aid\n\nFinancial aid."),
    ]);

    expect(search(index, "budget", 10).map((hit) => hit.url)).toEqual([`${BASE}/a`]);
    expect(search(index, "ai", 10)).toEqual([]);
});

it("ranks the section about the query above one that only mentions it, and scales the best to 1", () => {
    const index = buildIndex([
        ...page("/guides/a", "A", "## Pricing\n\nOutlayr is free. Subscriptions are tracked too."),
        ...page(
            "/guides/b",
            "B",
            "## Subscriptions\n\nEvery subscription, its monthly cost, and a reminder before each charge."
        ),
    ]);
    const hits = search(index, "subscription cost", 10);

    expect(hits.map((hit) => hit.url)).toEqual([`${BASE}/guides/b`, `${BASE}/guides/a`]);
    expect(hits[0]?.score).toBe(1);
    expect(hits[1]?.score).toBeLessThan(1);
});

it("leaves out link cards and a section repeated across pages, which would outrank the pages they come from", () => {
    const pitch = "## Track every expense in one sentence\n\nFree to start, with budgets.";
    const index = buildIndex([
        ...page(
            "/guides/a",
            "A",
            `# A\n\nIntro.\n\n${pitch}\n\n## Keep reading\n\n- ### [Budgets](${BASE}/b)\n\n  Budgets.`
        ),
        ...page("/guides/b", "B", `# B\n\nBudgets per category.\n\n${pitch}`),
        ...page("/guides/c", "C", `# C\n\nIntro.\n\n${pitch}`),
    ]);

    expect(search(index, "budgets", 10).map((hit) => [hit.url, hit.heading])).toEqual([[`${BASE}/guides/b`, "B"]]);
});

it("finds a word past the excerpt length but clips the excerpt it returns", () => {
    const filler = "Track every expense.\n".repeat(100);
    const hits = search(
        buildIndex(page("/guides/long", "Long", `## Loans\n\n${filler}Pay the mortgage first.`)),
        "mortgage",
        10
    );

    expect(hits.map((hit) => hit.url)).toEqual([`${BASE}/guides/long`]);
    expect(formatResults("mortgage", hits)).not.toContain("mortgage first");
});

it("ranks a question by what it asks about, not by its question words", () => {
    const index = buildIndex([
        ...page("/help/voice", "Voice", "## How do I add an expense by voice?\n\nHold the mic and say it."),
        ...page("/help/scan", "Scan", "## How do I scan a receipt?\n\nPoint the camera at it."),
        ...page("/delete-account", "Delete", "## Delete your account\n\nIn Settings, tap Delete account."),
        ...page("/privacy", "Privacy", "## Your rights\n\nYou can ask for a copy of your data."),
    ]);

    expect(search(index, "How do I delete my account?", 10)[0]?.url).toBe(`${BASE}/delete-account`);
});
