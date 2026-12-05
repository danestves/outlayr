import type { Locale } from "@outlayr/shared/i18n";
import { expect, it, vi } from "vite-plus/test";

import aboutTemplate from "../../content/about.md?raw";
import pricingTemplate from "../../content/pricing.md?raw";
import answers from "../content/answers.content";
import countries from "../content/countries.content";
import site from "../content/site.content";
import { llmsTxt } from "./llms-txt";
import { fillPrices } from "./price-text";

const DICTIONARIES = { answers, countries, site };

vi.mock("intlayer", async (importOriginal) => {
    const actual = await importOriginal<typeof import("intlayer")>();
    return {
        ...actual,
        getIntlayer: (key: keyof typeof DICTIONARIES, locale: Locale) =>
            actual.getDictionary(DICTIONARIES[key], locale),
    };
});

// Naive parsers read punctuation glued to a URL as part of it; <...> and [text](url) end it for them.
const LOOSE_URL = /(?<!<|\]\()https?:\/\/[^\s<>]*?[,.;)](?=\s|$)/gu;

it.each([
    ["llms.txt", () => llmsTxt],
    ["llms-full.txt", async () => (await import("./llms")).llmsFull()],
    ["pricing.md", () => fillPrices(pricingTemplate)],
    ["about.md", () => fillPrices(aboutTemplate)],
])("%s has no bare URL followed by punctuation", async (_, text) => {
    expect((await text()).match(LOOSE_URL) ?? []).toEqual([]);
});
