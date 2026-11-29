import { SITE_URL } from "@outlayr/shared/urls";

// Cloudflare's Search for Agents serves this endpoint and adds these as head meta tags, but it
// can't see the markdown we render, so the front matter repeats its exact text.
export const AGENT_SEARCH = {
    instructions:
        "Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.",
    endpoint: `${SITE_URL}/.well-known/search?q={query}`,
    method: "GET",
    documentation: "https://developers.cloudflare.com/ai-search/how-to/search-for-agents/",
} as const;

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
