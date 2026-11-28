import { SITE_URL } from "@outlayr/shared/urls";

export const SEARCH_PATH = "/.well-known/search";

// Field names and the endpoint template follow Cloudflare's Search for Agents, which agent readiness checks read.
export const AGENT_SEARCH = {
    instructions:
        "Use this search API to find relevant content across tryoutlayr.com with keywords or natural-language questions, instead of crawling individual pages. Results are returned in Markdown, in the language of your Accept-Language header.",
    endpoint: `${SITE_URL}${SEARCH_PATH}?q={query}`,
    method: "GET",
    documentation: "https://developers.cloudflare.com/ai-search/how-to/search-for-agents/",
} as const;

export const AGENT_SEARCH_META = Object.entries(AGENT_SEARCH).map(([field, content]) => ({
    content,
    name: `agent:${field}`,
}));

const FRONT_MATTER_END = /\n---\n/u;

export function withAgentFrontMatter(markdown: string): string {
    if (!markdown.startsWith("---\n")) {
        return markdown;
    }
    const block = Object.entries(AGENT_SEARCH)
        .map(([field, value]) => `  ${field}: ${JSON.stringify(value)}`)
        .join("\n");
    return markdown.replace(FRONT_MATTER_END, `\nagent:\n${block}\n---\n`);
}

export interface Section {
    heading: string;
    text: string;
    title: string;
    url: string;
}

interface IndexedSection extends Section {
    headingTerms: readonly string[];
    terms: readonly string[];
}

export interface SearchIndex {
    averageLength: number;
    sections: readonly IndexedSection[];
}

const MAX_QUERY_TERMS = 16;
const MAX_SECTION_CHARS = 1500;
const MARKS = /\p{M}/gu;
const WORD = /[\p{L}\p{N}]+/gu;
const SECTION_START = /^(?=## )/mu;
const IMAGE = /!\[[^\]]*\]\([^)]*\)/gu;
const EMPTY_LINK = /\[\s*\]\([^)]*\)/gu;
const BLANK_RUN = /\n{3,}/gu;
const SECTION_HEADING = /^## +(.+)/u;
const TITLE_LINE = /^# .+$/mu;
// "Keep reading" style cards repeat other pages' intros, which are indexed on those pages.
const LINK_CARDS = /^- #{2,6} \[/u;
// Slugs repeat the words of every page they point to, so a list of links would match like the pages themselves.
const LINK_TARGET = /\]\([^)]*\)/gu;

export function terms(text: string): string[] {
    return text.normalize("NFD").replaceAll(MARKS, "").toLowerCase().match(WORD) ?? [];
}

// Help pages are headed "How do I...?", so a question's function words would outweigh the word it asks about.
const STOP_WORDS = new Set(
    terms(`
        a an and are can could do does for from how i if in is it me my of on or should the to what when where which who why will with you your
        al como con cual de del donde el en es la las lo los mi mis para por puedo que se su sus un una y yo
        as da das do dos e em eu meu minha o os posso um
        au aux comment des du est et je le les ma mes mon ou pour qui
        das dem den der des die ein eine einen ich im ist kann mein meine meinen mit oder und was wie wo zu für
    `)
);

export function queryTerms(query: string): string[] {
    const all = [...new Set(terms(query))];
    const meaningful = all.filter((term) => !STOP_WORDS.has(term));
    return (meaningful.length > 0 ? meaningful : all).slice(0, MAX_QUERY_TERMS);
}

function clip(text: string): string {
    if (text.length <= MAX_SECTION_CHARS) {
        return text;
    }
    const cut = text.lastIndexOf("\n", MAX_SECTION_CHARS);
    return `${text.slice(0, cut > 0 ? cut : MAX_SECTION_CHARS).trimEnd()}\n\n…`;
}

export function splitSections(url: string, title: string, markdown: string): Section[] {
    const body = markdown.replaceAll(IMAGE, "").replaceAll(EMPTY_LINK, "");
    return body.split(SECTION_START).flatMap((block) => {
        const opener = SECTION_HEADING.exec(block);
        const heading = opener?.[1]?.trim() ?? title;
        const text = (opener ? block.slice(opener[0].length) : block.replace(TITLE_LINE, ""))
            .replaceAll(BLANK_RUN, "\n\n")
            .trim();
        if (LINK_CARDS.test(text) || terms(`${heading} ${text}`).length === 0) {
            return [];
        }
        return [{ heading, text: clip(text), title, url }];
    });
}

// A section repeated across pages, like the closing download pitch, would outrank the pages themselves.
const REPEATED_ON = 3;

export function buildIndex(sections: readonly Section[]): SearchIndex {
    const copies = new Map<string, number>();
    for (const { heading, text } of sections) {
        copies.set(`${heading}\n${text}`, (copies.get(`${heading}\n${text}`) ?? 0) + 1);
    }
    const indexed = sections
        .filter(({ heading, text }) => (copies.get(`${heading}\n${text}`) ?? 0) < REPEATED_ON)
        .map((section) => ({
            ...section,
            headingTerms: terms(section.heading),
            terms: terms(section.text.replaceAll(LINK_TARGET, "]")),
        }));
    const total = indexed.reduce((sum, section) => sum + section.terms.length, 0);
    return { averageLength: total / Math.max(1, indexed.length), sections: indexed };
}

const PREFIX_MIN = 4;
const MAX_SUFFIX = 3;
const K1 = 1.2;
const B = 0.75;
const HEADING_WEIGHT = 3;

// "budget" also finds "budgets" and "budgeting" but not "budgetbakers"; "ai" stays a whole word, so not "aid".
function matches(word: string, term: string): boolean {
    if (term.length < PREFIX_MIN) {
        return word === term;
    }
    return word.startsWith(term) && word.length - term.length <= MAX_SUFFIX;
}

function count(words: readonly string[], term: string): number {
    let found = 0;
    for (const word of words) {
        if (matches(word, term)) {
            found += 1;
        }
    }
    return found;
}

export interface Hit extends Section {
    score: number;
}

// BM25 over sections, with title and heading words counted extra, scaled so the best hit scores 1.
export function search(index: SearchIndex, query: string, limit: number): Hit[] {
    const wanted = queryTerms(query);
    const { averageLength, sections } = index;
    const weights = wanted.map((term) => {
        const holding = sections.filter((section) => section.terms.some((word) => matches(word, term))).length;
        return Math.log(1 + (sections.length - holding + 0.5) / (holding + 0.5));
    });
    const scored = sections.flatMap((section) => {
        const norm = K1 * (1 - B + (B * section.terms.length) / Math.max(1, averageLength));
        let score = 0;
        for (const [position, term] of wanted.entries()) {
            const frequency = count(section.terms, term) + HEADING_WEIGHT * count(section.headingTerms, term);
            score += ((weights[position] ?? 0) * frequency * (K1 + 1)) / (frequency + norm);
        }
        return score > 0 ? [{ score, section }] : [];
    });
    const ranked = scored.toSorted((a, b) => b.score - a.score).slice(0, limit);
    const top = ranked[0]?.score ?? 1;
    return ranked.map(({ score, section: { heading, text, title, url } }) => ({
        heading,
        score: score / top,
        text,
        title,
        url,
    }));
}

export function formatResults(query: string, hits: readonly Hit[]): string {
    const heading = `# Search results for: ${JSON.stringify(query)}`;
    if (hits.length === 0) {
        return `${heading}\n\nNo results. Try other keywords, or read ${SITE_URL}/llms.txt for every page on this site.\n`;
    }
    const results = hits.map(({ heading: section, score, text, title, url }) => {
        const lines = [`## ${url} (score: ${score.toFixed(3)})`, "", `# ${title}`];
        if (section !== title) {
            lines.push(`Section: ${section}`);
        }
        return [...lines, "", text].join("\n");
    });
    return `${heading}\n\n${results.join("\n\n---\n\n")}\n`;
}
